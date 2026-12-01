// rules.md v0.2〜v0.7 で足した規則。固定データ(v0.1)の数値に、その規則だけを有効にして確かめる。
import { describe, expect, it } from 'vitest';
import type { GameData } from '../../src/data';
import { cardCells, scoreNow } from '../../src/game';
import { FIXTURE_DATA } from '../fixtures/data';
import { at, eventsOf, finishDesign, giveCard, move, putBuilding, putPlan, putRoad, refresh, setRecruit, setupGame } from './helpers';

const withRules = (over: Partial<GameData['constants']>): GameData => ({ ...FIXTURE_DATA, constants: { ...FIXTURE_DATA.constants, ...over } });

describe('v0.2 の規則', () => {
  // rules.md v0.2 3.2.1・6.3.2: 駅に隣接する区画には建物を建てられない。道は置ける。
  it('駅に隣接する区画には建物を描けない', () => {
    const s = setupGame({ data: withRules({ noBuildingsNextToStation: true }) });
    giveCard(s, 0, 'nagaya#1');
    putRoad(s, 'a2', 1);
    refresh(s);
    const cells = cardCells(s, 0, 'nagaya#1');
    expect(cells).not.toContain(at(s, 'b1')); // 駅 a1 に隣接
    expect(cells).not.toContain(at(s, 'e4')); // 駅 e5 に隣接
    expect(cells).toContain(at(s, 'a3')); // 道 a2 に隣接し、駅には隣接しない
    expect(s.pending?.options).toContain('road:b1');
  });

  // rules.md v0.2 8.6.2: 設計変更の行き先にも、駅に隣接する区画は選べない。
  it('設計変更の行き先にも選べない', () => {
    let s = setupGame({ data: withRules({ noBuildingsNextToStation: true }) });
    setRecruit(s, []);
    putRoad(s, 'a2', 1);
    putRoad(s, 'a3', 1);
    putPlan(s, 0, { kind: 'building', cardId: 'nagaya#1', cell: 'b2' });
    putRoad(s, 'b2', 2);
    const p = s.players[0];
    if (p !== undefined) p.declared = true;
    s = finishDesign(refresh(s));
    expect(s.pending?.options).toEqual(['withdraw', 'redesign:a4', 'redesign:b3']);
  });

  // rules.md v0.2 10.6: 収入フェイズの始めに、受付順の先頭を最後尾へ移す。最終ラウンドは移さない。
  it('収入フェイズの始めに受付順の先頭を最後尾へ移す', () => {
    let s = setupGame({ players: 4, data: withRules({ rotateOrderEachRound: true }) });
    setRecruit(s, []);
    refresh(s);
    s = finishDesign(s);
    expect(s.round).toBe(2);
    expect(s.order).toEqual([1, 2, 3, 0]);
    expect(eventsOf(s, 'moved_to_back').at(-1)).toMatchObject({ seat: 0, order: [1, 2, 3, 0] });
    while (s.round < 8) s = finishDesign(s);
    const before = [...s.order];
    s = finishDesign(s);
    expect(s.phase).toBe('over');
    expect(s.order).toEqual(before);
  });
});

describe('v0.3 の規則', () => {
  // rules.md v0.3 7.2: 道は建物に隣接する区画にも敷ける。
  it('道は建物の先へ伸ばせる', () => {
    const s = setupGame({ data: withRules({ roadsConnectThroughBuildings: true }) });
    putRoad(s, 'a2', 1);
    putBuilding(s, 'a3', 1, 'store#1');
    refresh(s);
    expect(s.pending?.options).toContain('road:a4');
    const off = setupGame();
    putRoad(off, 'a2', 1);
    putBuilding(off, 'a3', 1, 'store#1');
    refresh(off);
    expect(off.pending?.options).not.toContain('road:a4');
  });

  // rules.md v0.3 8.7.0: 立ち退きは建物の行動でだけ選べる。
  it('道の行動では立ち退きを選べない', () => {
    let s = setupGame({ data: withRules({ evictOnlyForBuildings: true }) });
    setRecruit(s, []);
    putPlan(s, 0, { kind: 'road', cell: 'a2' });
    putPlan(s, 0, { kind: 'building', cardId: 'nagaya#1', cell: 'b1' });
    putBuilding(s, 'a2', 1, 'store#1');
    putBuilding(s, 'b1', 1, 'store#2');
    const p = s.players[0];
    if (p !== undefined) p.declared = true;
    s = finishDesign(refresh(s));
    expect(s.pending?.options).not.toContain('evict');
    s = move(s, 'withdraw');
    expect(s.pending?.options).toContain('evict');
  });

  // rules.md v0.3 11.4: 道・橋1つあたりの得点は2点まで。
  it('道1つあたりの得点の上限', () => {
    const s = setupGame({ data: withRules({ roadPointsMaxPerRoad: 2 }) });
    putRoad(s, 'b2', 0);
    putBuilding(s, 'a2', 1, 'store#1');
    putBuilding(s, 'b1', 1, 'store#2');
    putBuilding(s, 'b3', 1, 'store#3');
    expect(scoreNow(s, 0).roads).toBe(2);
    const off = setupGame();
    putRoad(off, 'b2', 0);
    putBuilding(off, 'a2', 1, 'store#1');
    putBuilding(off, 'b1', 1, 'store#2');
    putBuilding(off, 'b3', 1, 'store#3');
    expect(scoreNow(off, 0).roads).toBe(3);
  });
});

describe('v0.4 の規則', () => {
  // rules.md v0.4 8.7.0: 入居者のいる建物は立ち退かせられない。
  it('入居者のいる建物は立ち退かせられない', () => {
    const build = (tenants: string[]) => {
      let s = setupGame({ data: withRules({ evictOnlyEmpty: true }) });
      setRecruit(s, []);
      putRoad(s, 'a2', 1);
      putPlan(s, 0, { kind: 'building', cardId: 'nagaya#1', cell: 'a3' });
      putBuilding(s, 'a3', 1, 'store#1', tenants);
      const p = s.players[0];
      if (p !== undefined) p.declared = true;
      s = finishDesign(refresh(s));
      return s.pending?.options ?? [];
    };
    expect(build([])).toContain('evict');
    expect(build(['general_store#1'])).not.toContain('evict');
  });

  // rules.md v0.4 11.4: 道の得点は自分の建物だけを数える。
  it('道の得点は自分の建物だけを数える', () => {
    const s = setupGame({ data: withRules({ roadPointsOwnBuildingsOnly: true }) });
    putRoad(s, 'b2', 0);
    putBuilding(s, 'a2', 0, 'store#1');
    putBuilding(s, 'b1', 1, 'store#2');
    putBuilding(s, 'b3', 1, 'store#3');
    expect(scoreNow(s, 0).roads).toBe(1);
  });
});

describe('v0.6 の規則', () => {
  // rules.md v0.6 11.6: 資金の得点は10点まで。
  it('資金の得点の上限', () => {
    const s = setupGame({ data: withRules({ moneyPointsMax: 10 }) });
    (s.players[0] as { money: number }).money = 60;
    (s.players[1] as { money: number }).money = 29;
    expect(scoreNow(s, 0).money).toBe(10);
    expect(scoreNow(s, 1).money).toBe(9);
  });

  // rules.md v0.6 8.6.2: 設計変更の行き先は、もとの区画から3区画以内。
  it('設計変更の行き先の範囲', () => {
    const run = (maxDistance: number) => {
      let s = setupGame({ data: withRules({ redesignMaxDistance: maxDistance }) });
      setRecruit(s, []);
      putPlan(s, 0, { kind: 'building', cardId: 'nagaya#1', cell: 'a2' });
      putBuilding(s, 'a2', 1, 'store#1');
      const p = s.players[0];
      if (p !== undefined) p.declared = true;
      s = finishDesign(refresh(s));
      return (s.pending?.options ?? []).filter((o) => o.startsWith('redesign:'));
    };
    // a2 から b1 は2区画、d5・e4 は6区画。
    expect(run(0)).toEqual(['redesign:b1', 'redesign:d5', 'redesign:e4']);
    expect(run(3)).toEqual(['redesign:b1']);
  });
});

describe('v0.7 の規則', () => {
  // rules.md v0.7 9.2.1: 着工したプレイヤーの入居で迎えられるのは、今回の着工で建てた建物だけ。
  it('着工の直後の入居は、今回建てた建物だけ', () => {
    let s = setupGame({ data: withRules({ builderIntakeNewOnly: true }) });
    putRoad(s, 'a2', 0);
    putBuilding(s, 'a3', 0, 'nagaya#1'); // 前から空いている長屋
    setRecruit(s, ['student#1', 'student#2']);
    putPlan(s, 0, { kind: 'building', cardId: 'nagaya#2', cell: 'b2' });
    const p = s.players[0];
    if (p !== undefined) p.declared = true;
    s = finishDesign(refresh(s));
    s = move(s, 'exec');
    expect(s.pending?.kind).toBe('intake');
    expect(s.pending?.options).toEqual(['take:student#1:b2', 'take:student#2:b2', 'stop']);
  });

  // rules.md v0.7 6.7: 資金6を払って行動力を1増やす。1ラウンドに1回。
  it('資金で行動力を増やす', () => {
    let s = setupGame({ data: withRules({ extraActionCost: 6 }) });
    expect(s.pending?.options).toContain('buy');
    s = move(s, 'buy');
    expect(s.players[0]).toMatchObject({ money: 8 - 6, ap: 4 });
    expect(s.pending?.options).not.toContain('buy');
    const off = setupGame();
    expect(off.pending?.options).not.toContain('buy');
  });
});
