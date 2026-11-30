import { describe, expect, it } from 'vitest';
import type { GameState } from '../../src/game';
import { at, declare, eventsOf, finishDesign, move, optionsOf, putBuilding, putPlan, putRoad, setRecruit, setupGame } from './helpers';

/** 収入フェイズの基本収入(5.3.1)。着工フェイズが終わると自動で入る。 */
const INCOME = 2;

/** 席0の図面を組み、席0だけが着工を宣言して着工フェイズに入った状態を作る。 */
const buildWith = (prepare: (s: GameState) => void): GameState => {
  const s = setupGame();
  setRecruit(s, []);
  prepare(s);
  return finishDesign(declare(s, 0));
};

const redesignCells = (s: GameState) => optionsOf(s).filter((o) => o.startsWith('redesign:')).map((o) => o.slice(9));

describe('着工', () => {
  // rules.md v0.1 8.1、8.2: 列の順に処理し、その着工で実行した結果が後の判定に入る。
  it('列の順に処理し、前の道に続く道が実行できる', () => {
    let s = buildWith((g) => {
      putPlan(g, 0, { kind: 'road', cell: 'a2' });
      putPlan(g, 0, { kind: 'road', cell: 'a3' });
    });
    expect(s.pending).toMatchObject({ player: 0, kind: 'execute', options: ['exec', 'withdraw'] });
    s = move(s, 'exec');
    expect(s.pending).toMatchObject({ player: 0, kind: 'execute' });
    s = move(s, 'exec');
    expect(s.history.map((h) => [h.cell, h.what])).toEqual([
      [at(s, 'a2'), 'road'],
      [at(s, 'a3'), 'road'],
    ]);
  });

  // rules.md v0.1 8.3.3: 建物を置いたら1枚引く。道では引かない。山札が尽きていたら引かない。
  it('建物では1枚引き、道では引かず、山札が尽きていたら引かない', () => {
    let s = buildWith((g) => {
      putPlan(g, 0, { kind: 'road', cell: 'a2' });
      putPlan(g, 0, { kind: 'building', cardId: 'nagaya#1', cell: 'b1' });
      putPlan(g, 0, { kind: 'building', cardId: 'nagaya#2', cell: 'a3' });
    });
    const top = s.cardDeck[0];
    s = move(s, 'exec');
    expect(s.players[0]?.hand).toEqual([]);
    s = move(s, 'exec');
    expect(s.players[0]?.hand).toEqual([top]);
    s.cardDeck = [];
    s = move(s, 'exec');
    expect(s.players[0]?.hand).toEqual([top]);
    expect(eventsOf(s, 'cards_drawn')).toEqual([{ visibleTo: 'all', type: 'cards_drawn', seat: 0, count: 0 }]);
  });

  // rules.md v0.1 8.8: 撤回は費用を払わず、カードは手札に戻る。実行できる行動も撤回できる(8.3.1)。
  it('実行できる行動を撤回する', () => {
    let s = buildWith((g) => putPlan(g, 0, { kind: 'building', cardId: 'nagaya#1', cell: 'a2' }));
    s = move(s, 'withdraw');
    expect(s.city[at(s, 'a2')]).toBeNull();
    expect(s.players[0]?.hand).toEqual(['nagaya#1']);
    expect(s.players[0]?.money).toBe(8 + INCOME);
  });
});

describe('衝突の解決手段(8.5 の表)', () => {
  // rules.md v0.1 8.5: 区画に相手の建物がある → 撤回・設計変更・立ち退き。
  it('相手の建物', () => {
    const s = buildWith((g) => {
      putPlan(g, 0, { kind: 'building', cardId: 'nagaya#1', cell: 'a2' });
      putBuilding(g, 'a2', 1, 'store#1');
    });
    expect(s.pending?.kind).toBe('conflict');
    expect(optionsOf(s)).toEqual(['withdraw', 'redesign:b1', 'redesign:d5', 'redesign:e4', 'evict']);
  });

  // rules.md v0.1 8.5: 区画に自分の建物がある → 撤回・設計変更。
  it('自分の建物', () => {
    const s = buildWith((g) => {
      putPlan(g, 0, { kind: 'building', cardId: 'nagaya#1', cell: 'a2' });
      putBuilding(g, 'a2', 0, 'store#1');
    });
    expect(optionsOf(s)).toEqual(['withdraw', 'redesign:b1', 'redesign:d5', 'redesign:e4']);
  });

  // rules.md v0.1 8.5: 区画に道か橋がある → 撤回・設計変更。
  it('道', () => {
    const s = buildWith((g) => {
      putPlan(g, 0, { kind: 'building', cardId: 'nagaya#1', cell: 'a2' });
      putRoad(g, 'a2', 1);
    });
    expect(optionsOf(s)).toEqual(['withdraw', 'redesign:a3', 'redesign:b1', 'redesign:b2', 'redesign:d5', 'redesign:e4']);
  });

  // rules.md v0.1 8.5: つながりの決まりを満たさない → 撤回・設計変更。
  it('つながりの決まりを満たさない', () => {
    const s = buildWith((g) => putPlan(g, 0, { kind: 'road', cell: 'a3' }));
    expect(optionsOf(s)).toEqual(['withdraw', 'redesign:a2', 'redesign:b1', 'redesign:d5', 'redesign:e4']);
  });

  // rules.md v0.1 8.5: 費用を支払えない → 撤回のみ。選べる手段が1つなので自動で撤回する(decisions.md I-003)。
  it('費用を支払えない', () => {
    const s = buildWith((g) => {
      putPlan(g, 0, { kind: 'building', cardId: 'nagaya#1', cell: 'a2' });
      (g.players[0] as { money: number }).money = 1;
    });
    expect(eventsOf(s, 'withdraw')).toEqual([
      { visibleTo: 'all', type: 'withdraw', seat: 0, itemId: 'a1', auto: true, causes: ['unaffordable'] },
    ]);
    expect(s.players[0]?.hand).toEqual(['nagaya#1']);
    expect(s.phase).toBe('design');
  });

  // rules.md v0.1 8.5.1: 原因が複数あるときは、どの原因でも選べる手段だけ。
  it('相手の建物があり、つながりも満たさない → 立ち退きは選べない', () => {
    const s = buildWith((g) => {
      putPlan(g, 0, { kind: 'building', cardId: 'nagaya#1', cell: 'a3' });
      putBuilding(g, 'a3', 1, 'store#1');
    });
    expect(optionsOf(s)).toEqual(['withdraw', 'redesign:a2', 'redesign:b1', 'redesign:d5', 'redesign:e4']);
  });

  // rules.md v0.1 8.5.1: 相手の建物があり、費用も払えない → 撤回だけ(自動)。
  it('相手の建物があり、費用も払えない → 撤回のみ', () => {
    const s = buildWith((g) => {
      putPlan(g, 0, { kind: 'building', cardId: 'apartment#1', cell: 'a2' });
      putBuilding(g, 'a2', 1, 'store#1');
      (g.players[0] as { money: number }).money = 4;
    });
    expect(eventsOf(s, 'withdraw')[0]).toMatchObject({ auto: true, causes: ['opponent_building', 'unaffordable'] });
  });

  // rules.md v0.1 8.5.1: 区画に建物があるときも、空いているものとしてつながりを調べる。
  it('区画に道があっても、空いているものとしてつながりを調べる', () => {
    const s = buildWith((g) => {
      putPlan(g, 0, { kind: 'road', cell: 'a2' });
      putRoad(g, 'a2', 1);
    });
    expect(s.pending?.kind).toBe('conflict');
    expect(optionsOf(s)).toContain('redesign:a3');
  });
});

describe('設計変更(8.6)', () => {
  // rules.md v0.1 8.6.1、8.6.3: 追加の資金1を払い、新しい区画で費用を計算する。
  it('追加の資金1と、新しい区画の費用(丘の割増)', () => {
    let s = buildWith((g) => {
      putRoad(g, 'b1', 1);
      putRoad(g, 'b2', 1);
      putPlan(g, 0, { kind: 'building', cardId: 'nagaya#1', cell: 'a2' });
      putBuilding(g, 'a2', 1, 'store#1');
      putPlan(g, 0, { kind: 'road', cell: 'a4' });
    });
    expect(redesignCells(s)).toContain('b3');
    s = move(s, 'redesign:b3');
    expect(eventsOf(s, 'redesign')[0]).toMatchObject({ what: 'building', cell: at(s, 'b3'), cost: 2 + 1 + 1 });
    expect(s.players[0]?.money).toBe(8 - 4);
    expect(s.players[0]?.hand).toHaveLength(1); // 8.6.4: 8.3.3 により1枚引く。
  });

  // rules.md v0.1 8.6.3: 橋への設計変更は橋の費用で計算する。
  it('道の行動を川の区画へ設計変更すると橋になる', () => {
    let s = buildWith((g) => {
      putRoad(g, 'b1', 1);
      putPlan(g, 0, { kind: 'road', cell: 'a2' });
      putBuilding(g, 'a2', 1, 'store#1');
      putPlan(g, 0, { kind: 'road', cell: 'a4' });
    });
    s = move(s, 'redesign:c1');
    expect(s.city[at(s, 'c1')]).toMatchObject({ kind: 'bridge', owner: 0 });
    expect(s.players[0]?.money).toBe(8 - 3 - 1);
  });

  // rules.md v0.1 8.6.3: 追加の資金1と費用の合計を支払えない区画は指定できない。
  it('支払えない区画は指定できない', () => {
    const s = buildWith((g) => {
      putRoad(g, 'b1', 1);
      putRoad(g, 'b2', 1);
      putPlan(g, 0, { kind: 'building', cardId: 'nagaya#1', cell: 'a2' });
      putBuilding(g, 'a2', 1, 'store#1');
      (g.players[0] as { money: number }).money = 3;
    });
    const cells = redesignCells(s);
    expect(cells).toEqual(['d5', 'e4']);
    expect(cells).not.toContain('b3'); // 丘: 2 + 1 + 1 = 4 > 3
  });
});

describe('立ち退き(8.7)', () => {
  // rules.md v0.1 8.7.1〜8.7.3: 立ち退き料はカードの費用+2で持ち主に払う。カードは持ち主の手札に、入居者は募集に戻る。
  it('立ち退き料・カード・入居者の行き先', () => {
    let s = buildWith((g) => {
      putPlan(g, 0, { kind: 'building', cardId: 'nagaya#1', cell: 'a2' });
      putBuilding(g, 'a2', 1, 'store#1', ['general_store#1']);
      putPlan(g, 0, { kind: 'road', cell: 'b1' });
    });
    s = move(s, 'evict');
    expect(eventsOf(s, 'evict')[0]).toMatchObject({ seat: 0, victim: 1, fee: 3 + 2, cardId: 'store#1', tenants: ['general_store#1'] });
    expect(s.players[0]?.money).toBe(8 - 5 - 2);
    expect(s.players[1]?.money).toBe(8 + 5);
    expect(s.players[1]?.hand).toEqual(['store#1']);
    expect(s.recruit).toEqual(['general_store#1']);
    expect(s.city[at(s, 'a2')]).toMatchObject({ kind: 'building', owner: 0, cardId: 'nagaya#1', tenants: [] });
    expect(s.players[0]?.hand).toHaveLength(1);
  });

  // rules.md v0.1 8.7.2: 立ち退き料に丘の割増は含めない。
  it('丘の上の建物の立ち退き料に割増を含めない', () => {
    let s = buildWith((g) => {
      putRoad(g, 'a2', 1);
      putRoad(g, 'a3', 1);
      putPlan(g, 0, { kind: 'building', cardId: 'nagaya#1', cell: 'b3' });
      putBuilding(g, 'b3', 1, 'store#1');
      putPlan(g, 0, { kind: 'road', cell: 'b1' });
      (g.players[0] as { money: number }).money = 9;
    });
    s = move(s, 'evict');
    expect(eventsOf(s, 'evict')[0]?.fee).toBe(5);
    expect(s.players[0]?.money).toBe(9 - 5 - 3); // 自分の行動の費用には丘の割増が掛かる
  });

  // rules.md v0.1 8.7.4: 立ち退き料と費用の合計を払えなければ選べない。
  it('合計を払えなければ選べない', () => {
    const s = buildWith((g) => {
      putPlan(g, 0, { kind: 'building', cardId: 'nagaya#1', cell: 'a2' });
      putBuilding(g, 'a2', 1, 'store#1');
      (g.players[0] as { money: number }).money = 6;
    });
    expect(optionsOf(s)).not.toContain('evict');
    expect(optionsOf(s)).toContain('withdraw');
  });
});

describe('連鎖', () => {
  // rules.md v0.1 8.2、8.5: 前の道が撤回されると、その先の道はつながりを失って衝突になる。
  it('前の道の撤回で、後ろの道が衝突する', () => {
    let s = buildWith((g) => {
      putPlan(g, 0, { kind: 'road', cell: 'a2' });
      putPlan(g, 0, { kind: 'road', cell: 'a3' });
      putBuilding(g, 'a2', 1, 'store#1');
    });
    expect(s.pending?.kind).toBe('conflict');
    s = move(s, 'withdraw');
    expect(s.pending?.kind).toBe('conflict');
    expect(s.players[0]?.plan[0]?.id).toBe('a2');
    expect(optionsOf(s)).toEqual(['withdraw', 'redesign:b1', 'redesign:d5', 'redesign:e4']);
  });
});
