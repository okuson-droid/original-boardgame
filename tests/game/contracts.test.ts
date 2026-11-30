// 第3段階: 公募の条件(rules.md v0.1 3.7.4)。各公募について、満たす盤面と、あと1つ足りない盤面を確かめる。
// 「Nつ持つ」は N 以上(R-021)、道と橋の持ち主は置いたプレイヤー(R-022)、建物に道・橋・駅は含まない(R-020)。
import { describe, expect, it } from 'vitest';
import { evaluateContractKey } from '../../src/game';
import { cityModel } from '../../src/game/rules';
import type { GameState } from '../../src/game';
import { FULL_DATA } from '../fixtures/data/full';
import { place, putRoad, setupGame, WIDE_ROWS } from './helpers';

const wide = (): GameState => setupGame({ rows: WIDE_ROWS, data: FULL_DATA });
const ok = (s: GameState, key: string, seat = 0): boolean => evaluateContractKey(s, cityModel(s), seat, key).ok;

type Case = { key: string; meets: (s: GameState) => void; short: (s: GameState) => void };

const roads = (s: GameState, owner: number, ...names: string[]) => names.forEach((n) => putRoad(s, n, owner));
const many = (s: GameState, key: string, owner: number, ...names: string[]) => names.forEach((n) => place(s, key, n, owner));

const cases: Case[] = [
  { key: 'residential_district', meets: (s) => many(s, 'nagaya', 0, 'a3', 'a4', 'a5', 'a6', 'b6'), short: (s) => { many(s, 'nagaya', 0, 'a3', 'a4', 'a5', 'a6'); place(s, 'nagaya', 'b6', 1); } },
  { key: 'park_city', meets: (s) => many(s, 'park', 0, 'a3', 'a5', 'b7'), short: (s) => { many(s, 'park', 0, 'a3', 'a5'); place(s, 'library', 'b7', 1); } },
  {
    key: 'commerce_industry',
    meets: (s) => { many(s, 'store', 0, 'a3', 'a4'); many(s, 'workshop', 0, 'f1', 'f2'); },
    short: (s) => { many(s, 'store', 0, 'a3', 'a4', 'a5'); many(s, 'workshop', 0, 'f1'); },
  },
  { key: 'industrial_park', meets: (s) => many(s, 'workshop', 0, 'f1', 'f2'), short: (s) => { many(s, 'workshop', 0, 'f1', 'f3'); place(s, 'workshop', 'f2', 1); } },
  {
    key: 'row_houses',
    meets: (s) => many(s, 'nagaya', 0, 'e5', 'f5', 'g5'),
    short: (s) => { many(s, 'nagaya', 0, 'f1', 'f2', 'f4'); place(s, 'nagaya', 'f3', 1); },
  },
  { key: 'avenue', meets: (s) => roads(s, 0, 'd1', 'd2', 'd3', 'd4'), short: (s) => { roads(s, 0, 'a2', 'a3', 'a4', 'a6'); roads(s, 1, 'a5'); } },
  {
    key: 'crossroads',
    meets: (s) => { roads(s, 0, 'b3'); roads(s, 1, 'a3', 'b2', 'b4', 'c3'); },
    short: (s) => { roads(s, 0, 'b3', 'a2'); roads(s, 1, 'a3', 'b2', 'b4', 'b1'); },
  },
  {
    key: 'plaza',
    meets: (s) => { place(s, 'park', 'b3'); many(s, 'nagaya', 1, 'a3', 'b2', 'b4'); place(s, 'store', 'c3', 2); },
    short: (s) => { place(s, 'park', 'b3'); many(s, 'nagaya', 1, 'a3', 'b2', 'b4'); putRoad(s, 'c3', 1); place(s, 'park', 'a5'); many(s, 'nagaya', 1, 'a4', 'a6', 'b5'); },
  },
  {
    key: 'green_residential',
    meets: (s) => { place(s, 'park', 'b5', 1); many(s, 'nagaya', 0, 'e1', 'e3', 'b4'); },
    short: (s) => { place(s, 'park', 'b5', 1); many(s, 'nagaya', 0, 'e1', 'b4', 'f6'); place(s, 'nagaya', 'c4', 0); },
  },
  {
    key: 'work_near_home',
    meets: (s) => { place(s, 'workshop', 'f4'); many(s, 'nagaya', 0, 'f2', 'f6', 'e3'); },
    short: (s) => { many(s, 'workshop', 0, 'f4', 'g1'); many(s, 'nagaya', 0, 'f2', 'f6', 'g2'); },
  },
  {
    key: 'mixed_block',
    meets: (s) => { place(s, 'nagaya', 'e4'); place(s, 'store', 'e5'); place(s, 'workshop', 'f5'); place(s, 'park', 'f4'); },
    short: (s) => { place(s, 'nagaya', 'e4'); place(s, 'store', 'e5'); place(s, 'workshop', 'f5'); place(s, 'park', 'f4', 1); place(s, 'park', 'g1'); },
  },
  {
    key: 'station_shops',
    meets: (s) => { place(s, 'store', 'b2'); place(s, 'store', 'g6'); },
    short: (s) => { place(s, 'store', 'b2'); place(s, 'store', 'a4'); place(s, 'store', 'g4'); },
  },
  {
    key: 'station_factories',
    meets: (s) => { place(s, 'workshop', 'c1'); place(s, 'workshop', 'a3'); },
    short: (s) => { place(s, 'workshop', 'c1'); place(s, 'warehouse', 'a4'); },
  },
  {
    key: 'two_gateways',
    meets: (s) => { place(s, 'nagaya', 'b2'); place(s, 'park', 'a3'); place(s, 'store', 'g6'); place(s, 'workshop', 'f7'); },
    short: (s) => { place(s, 'nagaya', 'b2'); place(s, 'park', 'a3'); place(s, 'store', 'g6'); putRoad(s, 'f7', 0); },
  },
  {
    key: 'east_west_link',
    meets: (s) => { roads(s, 0, 'a2', 'a3', 'a4', 'a5', 'a6'); roads(s, 2, 'a7', 'b7', 'c7', 'd7', 'e7', 'f7'); },
    short: (s) => { roads(s, 0, 'a2', 'a3', 'a4', 'a5'); roads(s, 2, 'a6', 'a7', 'b7', 'c7', 'd7', 'e7', 'f7'); },
  },
  { key: 'bridges', meets: (s) => roads(s, 0, 'd1', 'd2'), short: (s) => { roads(s, 0, 'd1', 'c2'); roads(s, 1, 'd2'); } },
  {
    key: 'both_banks',
    meets: (s) => { many(s, 'nagaya', 0, 'a3', 'b3', 'c6', 'e4', 'f4', 'g4'); },
    short: (s) => { many(s, 'nagaya', 0, 'a3', 'b3', 'c6', 'e4', 'f4'); putRoad(s, 'g4', 0); },
  },
  { key: 'riverside_parks', meets: (s) => many(s, 'park', 0, 'c1', 'e6'), short: (s) => { many(s, 'park', 0, 'c1', 'b6'); place(s, 'nagaya', 'e6'); } },
  { key: 'hilltop_town', meets: (s) => many(s, 'nagaya', 0, 'c3', 'c4', 'c5'), short: (s) => { many(s, 'nagaya', 0, 'c3', 'c4', 'b5'); place(s, 'park', 'c5'); } },
  { key: 'temple_town', meets: (s) => many(s, 'store', 0, 'e1', 'e3'), short: (s) => { many(s, 'store', 0, 'e1', 'e4'); place(s, 'store', 'e3', 1); } },
];

describe('公募20件(3.7.4)', () => {
  it('20件すべてを確かめる', () => {
    expect(cases.map((c) => c.key).sort()).toEqual(FULL_DATA.contracts.map((c) => c.key).sort());
  });
  for (const { key, meets, short } of cases) {
    it(`${key}: 満たす盤面と、あと1つ足りない盤面`, () => {
      const a = wide();
      meets(a);
      expect(ok(a, key), evaluateContractKey(a, cityModel(a), 0, key).detail).toBe(true);
      expect(ok(a, key, 1)).toBe(false); // 他の席には数えない
      const b = wide();
      short(b);
      expect(ok(b, key), evaluateContractKey(b, cityModel(b), 0, key).detail).toBe(false);
    });
  }
});

describe('公募の細目', () => {
  // decisions.md R-021: 「Nつ持つ」は N 以上。
  it('Nより多く持っていても得られる', () => {
    const s = wide();
    many(s, 'nagaya', 0, 'a3', 'a4', 'a5', 'a6', 'b6', 'b7');
    expect(ok(s, 'residential_district')).toBe(true);
  });

  // decisions.md R-017: 交差点と憩いの広場は盤面の外周では成立しない。
  it('外周の道は交差点にならない', () => {
    const s = wide();
    roads(s, 0, 'a4');
    roads(s, 1, 'a3', 'a5', 'b4');
    expect(ok(s, 'crossroads')).toBe(false);
  });

  // rules.md v0.1 3.7.5: 駅をはさんだ道は「道でつながっている」に当たらない。橋は道として数える(3.4.2)。
  it('東西連絡は道だけをたどる', () => {
    const s = wide();
    roads(s, 0, 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'b7', 'c7', 'd7', 'e7');
    expect(ok(s, 'east_west_link')).toBe(false); // e7 は駅 g7 に隣接しない
    roads(s, 0, 'f7');
    expect(ok(s, 'east_west_link')).toBe(true);
  });

  // rules.md v0.1 3.7.3: 「持つ」は街に建っていることで、入居者の有無を問わない。
  it('入居者がいなくても持っている', () => {
    const s = wide();
    many(s, 'park', 0, 'a3', 'a5', 'b7');
    expect(ok(s, 'park_city')).toBe(true);
  });
});
