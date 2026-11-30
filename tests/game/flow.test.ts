import { describe, expect, it } from 'vitest';
import { getOptions, intakePairs, isGameOver } from '../../src/game';
import type { GameState } from '../../src/game';
import { at, declare, eventsOf, finishDesign, move, optionsOf, putBuilding, putPlan, refresh, setRecruit, setupGame } from './helpers';

const setPreview = (s: GameState, ids: string[]) => {
  for (const id of ids) s.tenantDeck.splice(s.tenantDeck.indexOf(id), 1);
  s.preview = [...ids];
};

describe('入居(9章)', () => {
  // rules.md v0.1 9.1.1、3.6.2: 種類が系統に合う組だけ。公共の建物は受け入れない。
  it('入居者の種類と建物の系統の対応', () => {
    const s = setupGame();
    putBuilding(s, 'a2', 0, 'nagaya#1');
    putBuilding(s, 'b1', 0, 'store#1');
    putBuilding(s, 'd5', 0, 'park#1');
    setRecruit(s, ['student#1', 'general_store#1', 'workshop_owner#1']);
    refresh(s);
    expect(intakePairs(s, 0)).toEqual([
      { tenantId: 'student#1', cell: at(s, 'a2') },
      { tenantId: 'general_store#1', cell: at(s, 'b1') },
    ]);
  });

  // rules.md v0.1 9.2.1〜9.2.3: 着工したプレイヤーは、空きと入居者があるかぎり何人でも迎えられる。
  it('着工したプレイヤーは何人でも迎えられ、空きがなくなれば自動で終わる', () => {
    let s = setupGame();
    setRecruit(s, ['student#1', 'student#2', 'student#3']);
    putPlan(s, 0, { kind: 'building', cardId: 'apartment#1', cell: 'a2' });
    s = finishDesign(declare(s, 0));
    s = move(s, 'exec');
    expect(s.pending?.kind).toBe('intake');
    expect(optionsOf(s)).toEqual(['take:student#1:a2', 'take:student#2:a2', 'take:student#3:a2', 'stop']);
    s = move(s, 'take:student#2:a2');
    s = move(s, 'take:student#1:a2');
    expect(s.city[at(s, 'a2')]).toMatchObject({ tenants: ['student#2', 'student#1'] });
    expect(eventsOf(s, 'intake_end')).toEqual([{ visibleTo: 'all', type: 'intake_end', seat: 0, auto: true }]);
    // 空きの数(住民2)を超えては迎えない。
    expect(s.recruit).toEqual(['student#3']);
  });

  // rules.md v0.1 9.3: 受付順に1人ずつ。着工していない席も迎えられる。パスした席は戻らない。
  it('空きへの入居は受付順に1人ずつ進み、パスした席は戻らない', () => {
    let s = setupGame();
    putBuilding(s, 'a2', 0, 'nagaya#1');
    putBuilding(s, 'b1', 0, 'nagaya#2');
    putBuilding(s, 'd5', 1, 'nagaya#3');
    putBuilding(s, 'e4', 2, 'nagaya#4');
    setRecruit(s, ['student#1', 'student#2', 'student#3', 'student#4']);
    refresh(s);
    s = finishDesign(s);
    const turns: number[] = [];
    const record = () => turns.push(s.pending?.player ?? -1);
    record();
    s = move(s, 'take:student#1:a2');
    record();
    s = move(s, 'pass');
    record();
    s = move(s, 'take:student#2:e4');
    record();
    s = move(s, 'take:student#3:b1');
    expect(turns).toEqual([0, 1, 2, 0]);
    // 席1は空きがあってもパスしたので戻らず、全員がパスして収入フェイズへ進んだ。
    expect(s.phase).toBe('design');
    expect(s.city[at(s, 'd5')]).toMatchObject({ tenants: [] });
    expect(eventsOf(s, 'pass').map((e) => [e.seat, e.auto])).toEqual([
      [2, true],
      [0, true],
    ]);
  });
});

describe('受付順(10章)', () => {
  // rules.md v0.1 10.5: 列が A・B・C・D で A と C が宣言 → B・C・D・A → B・D・A・C。
  it('10.5 の例', () => {
    let s = setupGame({ players: 4 });
    setRecruit(s, []);
    s = declare(s, 0, 2);
    s = finishDesign(s);
    // 着工フェイズの間の移動は出来事に残る。
    expect(s.order).toEqual([1, 3, 0, 2]);
  });

  // 出来事の「着工の宣言」は、宣言した全員を受付順に並べる(最初に処理される席を含む)。
  it('着工の宣言の出来事に、宣言した全員が入る', () => {
    let s = setupGame({ players: 4 });
    setRecruit(s, []);
    putPlan(s, 2, { kind: 'road', cell: 'a2' });
    s = declare(s, 0, 2);
    while (s.phase === 'design') s = move(s, 'done');
    expect(eventsOf(s, 'declarations')).toEqual([{ visibleTo: 'all', type: 'declarations', seats: [0, 2] }]);
  });

  it('処理の途中の受付順', () => {
    let s = setupGame({ players: 4 });
    setRecruit(s, []);
    putPlan(s, 2, { kind: 'road', cell: 'a2' });
    s = finishDesign(declare(s, 0, 2));
    // 席0の処理を終えて最後尾へ。席2の処理中。
    expect(s.pending).toMatchObject({ player: 2, kind: 'execute' });
    expect(s.order).toEqual([1, 2, 3, 0]);
    s = move(s, 'exec');
    expect(s.order).toEqual([1, 3, 0, 2]);
  });
});

describe('収入フェイズ(5.3)', () => {
  // rules.md v0.1 5.3.1: 基本収入2と家賃の合計。
  it('基本収入と家賃', () => {
    let s = setupGame();
    putBuilding(s, 'a2', 0, 'nagaya#1', ['student#1']);
    putBuilding(s, 'b1', 0, 'workshop#1', ['workshop_owner#1']);
    setRecruit(s, []);
    refresh(s);
    s = finishDesign(s);
    expect(eventsOf(s, 'income')[0]).toMatchObject({ seat: 0, base: 2, rent: 1 + 2 });
    expect(s.players.map((p) => p.money)).toEqual([8 + 5, 8 + 2, 8 + 2]);
  });

  // rules.md v0.1 5.3.2〜5.3.4: 予告を募集へ移し、上限(人数の2倍)を超えた分を古い順に取り除き、新しい予告を引く。
  it('予告の移動と、上限を超えた分が古い順に去ること', () => {
    let s = setupGame();
    setRecruit(s, ['student#1', 'student#2', 'student#3', 'student#4', 'student#5']);
    setPreview(s, ['general_store#1', 'general_store#2', 'general_store#3']);
    const deckTop = s.tenantDeck.slice(0, 3);
    refresh(s);
    s = finishDesign(s);
    expect(s.departed).toEqual(['student#1', 'student#2']);
    expect(s.recruit).toEqual(['student#3', 'student#4', 'student#5', 'general_store#1', 'general_store#2', 'general_store#3']);
    expect(s.preview).toEqual(deckTop);
  });

  // rules.md v0.1 5.3.3、decisions.md R-014・R-019: 立ち退きで戻った入居者は、戻った時点で募集に入ったものとして扱う。
  it('立ち退きで戻った入居者は新しいものとして扱う', () => {
    let s = setupGame();
    setRecruit(s, ['student#1', 'student#2', 'student#3', 'student#4', 'student#5']);
    setPreview(s, ['general_store#1']);
    putBuilding(s, 'a2', 1, 'nagaya#1', ['student#6']);
    putPlan(s, 0, { kind: 'building', cardId: 'store#1', cell: 'a2' });
    s = finishDesign(declare(s, 0));
    // 立ち退きの後、迎えられる組がないので入居・空きへの入居・収入まで自動で進む。
    s = move(s, 'evict');
    expect(eventsOf(s, 'evict')[0]?.tenants).toEqual(['student#6']);
    expect(s.departed).toEqual(['student#1']);
    expect(s.recruit).toEqual(['student#2', 'student#3', 'student#4', 'student#5', 'student#6', 'general_store#1']);
  });

  // rules.md v0.1 5.3.5: 第1〜第6ラウンドの収入フェイズで1件ずつ公開する。
  // rules.md v0.1 5.0: 第8ラウンドは着工フェイズで終わり、収入フェイズを行わない。
  it('公募の公開と終局', () => {
    let s = setupGame();
    const open: number[] = [];
    while (!isGameOver(s)) {
      open.push(s.openContracts.length);
      s = finishDesign(s);
      while (s.phase === 'fill') s = move(s, 'pass');
    }
    expect(open).toEqual([2, 3, 4, 5, 6, 7, 8, 8]);
    expect(s.round).toBe(8);
    expect(s.players.map((p) => p.money)).toEqual([8 + 2 * 7, 8 + 2 * 7, 8 + 2 * 7]);
    expect(s.pending).toBeNull();
    expect(getOptions(s)).toEqual([]);
  });
});
