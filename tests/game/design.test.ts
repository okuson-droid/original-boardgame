import { describe, expect, it } from 'vitest';
import { cardCells, labelOf, overlay, roadCells } from '../../src/game';
import { at, eventsOf, finishDesign, giveCard, move, optionsOf, putBuilding, putRoad, refresh, setupGame } from './helpers';

const roadOptions = (opts: string[]) => opts.filter((o) => o.startsWith('road:'));

describe('道を敷く', () => {
  // rules.md v0.1 7.2、6.2.2: 駅に隣接するか、駅までつながった道に隣接する区画だけ。駅・史跡は指定できない。
  it('つながりの決まりを満たす区画だけが選べる', () => {
    let s = setupGame();
    expect(roadOptions(optionsOf(s))).toEqual(['road:a2', 'road:b1', 'road:d5', 'road:e4']);
    s = move(s, 'road:a2');
    expect(roadOptions(optionsOf(s))).toEqual(['road:a3', 'road:b1', 'road:b2', 'road:d5', 'road:e4']);
    expect(optionsOf(s)).not.toContain('road:a4');
  });

  // rules.md v0.1 6.2.2、3.2.1、3.2.4: 駅と史跡には道を敷けない。
  it('駅と史跡は選べない', () => {
    const s = setupGame();
    putRoad(s, 'd1', 1);
    putRoad(s, 'd2', 1);
    putRoad(s, 'd3', 1);
    refresh(s);
    const cells = roadCells(s, 0);
    expect(cells).not.toContain(at(s, 'a1'));
    expect(cells).not.toContain(at(s, 'e5'));
    expect(cells).not.toContain(at(s, 'e2'));
    expect(cells).toContain(at(s, 'e1'));
  });

  // rules.md v0.1 3.4.2、6.2.2、8.3.2: 川の区画の道は橋になり、費用は3。
  it('川の区画は橋になり、着工で資金3を払う', () => {
    let s = setupGame();
    s = move(s, 'road:b1', 'road:c1', 'declare');
    expect(labelOf(s, 'done')).toBe('設計を終える');
    s = finishDesign(s);
    s = move(s, 'exec');
    expect(eventsOf(s, 'exec').map((e) => [e.what, e.cost])).toEqual([['road', 1]]);
    expect(s.players[0]?.money).toBe(8 - 1);
    s = move(s, 'exec');
    expect(eventsOf(s, 'exec').map((e) => [e.what, e.cost])).toEqual([['bridge', 3]]);
    expect(s.city[at(s, 'c1')]).toMatchObject({ kind: 'bridge', owner: 0 });
  });

  // rules.md v0.1 3.2.3、8.3.2: 丘の区画の道は費用が1増える。
  it('丘の区画の道は費用が1増える', () => {
    let s = setupGame();
    putRoad(s, 'a2', 1);
    putRoad(s, 'a3', 1);
    refresh(s);
    s = move(s, 'road:b3', 'declare');
    s = finishDesign(s);
    s = move(s, 'exec');
    expect(eventsOf(s, 'exec').map((e) => [e.what, e.cost])).toEqual([['road', 2]]);
  });

  // rules.md v0.1 5.1.2、6.2.1: 行動力を使い切ったら、行動力を使う行動は選べない。
  it('行動力が尽きたら取り消しと設計の終了だけが残る', () => {
    const s = move(setupGame(), 'road:a2', 'road:a3', 'road:a4');
    expect(s.players[0]?.ap).toBe(0);
    expect(optionsOf(s)).toEqual(['cancel:a1', 'cancel:a2', 'cancel:a3', 'done']);
  });
});

describe('建物を描く', () => {
  // rules.md v0.1 6.3.1〜6.3.4: 描き始めに行動力1、進み具合1。行動数に達したら列の末尾に入る。
  it('描き始めと設計を進める行動', () => {
    let s = setupGame();
    giveCard(s, 0, 'apartment#1');
    giveCard(s, 0, 'nagaya#1');
    refresh(s);
    s = move(s, 'draw:apartment#1:a2');
    const p = s.players[0];
    expect(p?.hand).toEqual(['nagaya#1']);
    expect(p?.drafts).toEqual([{ id: 'a1', cardId: 'apartment#1', cell: at(s, 'a2'), progress: 1 }]);
    expect(p?.plan).toEqual([]);
    expect(p?.ap).toBe(2);
    s = move(s, 'work:a1');
    expect(s.players[0]?.drafts).toEqual([]);
    expect(s.players[0]?.plan).toEqual([{ id: 'a1', kind: 'building', cardId: 'apartment#1', cell: at(s, 'a2') }]);
    // 行動数1のカードは描き始めでそのまま列に入る。
    s = move(s, 'draw:nagaya#1:b1');
    expect(s.players[0]?.plan.map((i) => i.id)).toEqual(['a1', 'a2']);
  });

  // rules.md v0.1 6.3.2: 駅・川・史跡には描けない。つながりの決まりを満たす区画だけ。
  it('描ける区画', () => {
    const s = setupGame();
    giveCard(s, 0, 'nagaya#1');
    refresh(s);
    expect(cardCells(s, 0, 'nagaya#1').map((c) => c)).toEqual(['a2', 'b1', 'd5', 'e4'].map((n) => at(s, n)));
  });

  // rules.md v0.1 6.3.3、6.3.6: 複数のラウンドに分けて払える。設計中の建物は着工しても実行されない。
  it('複数ラウンドに分けた支払いと、設計中の建物が実行されないこと', () => {
    let s = setupGame();
    giveCard(s, 0, 'apartment#1');
    refresh(s);
    s = move(s, 'draw:apartment#1:a2', 'declare');
    s = finishDesign(s);
    // 着工しても設計中のまま残る。
    expect(s.city[at(s, 'a2')]).toBeNull();
    expect(s.round).toBe(2);
    expect(s.players[0]?.drafts).toHaveLength(1);
    // 着工した席0は受付順の最後尾に移っている(10.3)。
    expect(s.order).toEqual([1, 2, 0]);
    s = move(s, 'done', 'done', 'work:a1', 'declare');
    s = finishDesign(s);
    s = move(s, 'exec');
    expect(s.city[at(s, 'a2')]).toMatchObject({ kind: 'building', cardId: 'apartment#1', owner: 0 });
  });
});

describe('取り消し', () => {
  // rules.md v0.1 6.6.2: カードは手札に戻り、行動力は戻らない。
  it('カードが手札に戻り、行動力は戻らない', () => {
    let s = setupGame();
    giveCard(s, 0, 'nagaya#1');
    giveCard(s, 0, 'apartment#1');
    refresh(s);
    s = move(s, 'draw:nagaya#1:a2', 'draw:apartment#1:b1');
    s = move(s, 'cancel:a1', 'cancel:a2');
    expect(s.players[0]?.hand).toEqual(['nagaya#1', 'apartment#1']);
    expect(s.players[0]?.plan).toEqual([]);
    expect(s.players[0]?.drafts).toEqual([]);
    expect(s.players[0]?.ap).toBe(1);
  });

  // rules.md v0.1 6.6.3: 後ろの行動が条件を満たさなくなっても図面に残る。
  it('後ろの行動は残り、重ね図では飛ばされる', () => {
    let s = move(setupGame(), 'road:a2', 'road:a3', 'cancel:a1');
    expect(s.players[0]?.plan.map((i) => i.id)).toEqual(['a2']);
    expect(overlay(s, 0)).toEqual([{ itemId: 'a2', source: 'plan', cell: at(s, 'a3'), applied: false, reason: 'disconnected' }]);
  });
});

describe('重ね図', () => {
  // rules.md v0.1 2.4: 条件を満たさない行動は飛ばし、設計中の建物は列の後ろに重ねる。
  it('飛ばす行動と、設計中の建物の位置', () => {
    let s = setupGame();
    giveCard(s, 0, 'apartment#1');
    giveCard(s, 0, 'nagaya#1');
    refresh(s);
    s = move(s, 'road:a2', 'draw:apartment#1:a3', 'draw:nagaya#1:b2');
    expect(overlay(s, 0).map((e) => [e.itemId, e.source, e.applied])).toEqual([
      ['a1', 'plan', true],
      ['a3', 'plan', true],
      ['a2', 'draft', true],
    ]);
    // 設計中の建物も重ね図に置かれるので、その区画には道を描けない。
    expect(roadCells(s, 0)).not.toContain(at(s, 'a3'));
    // 街が変わって区画が埋まると、その項目は飛ばされ、後ろの項目はつながりを失う。
    putBuilding(s, 'a2', 1, 'store#1');
    refresh(s);
    expect(overlay(s, 0).map((e) => [e.itemId, e.applied, e.reason])).toEqual([
      ['a1', false, 'occupied'],
      ['a3', false, 'disconnected'],
      ['a2', false, 'disconnected'],
    ]);
  });
});
