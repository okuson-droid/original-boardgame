// 第3段階: 立地条件と入居者の好みの判定。
import { describe, expect, it } from 'vitest';
import type { PreferenceCondition } from '../../src/data';
import { cardCells, intakePairs, meetsCondition, meetsPlacement } from '../../src/game';
import { cityModel } from '../../src/game/rules';
import type { GameState } from '../../src/game';
import { FULL_DATA } from '../fixtures/data/full';
import { at, giveKey, move, place, putRoad, recruitOf, refresh, setupGame, WIDE_ROWS } from './helpers';

const wide = (): GameState => setupGame({ rows: WIDE_ROWS, data: FULL_DATA });

const holds = (s: GameState, condition: PreferenceCondition, name: string): boolean =>
  meetsCondition(condition, { state: s, model: cityModel(s), cell: at(s, name) });

describe('条件の種類', () => {
  // rules.md v0.1 2.10: 駅からN区画以内。境目の距離で確かめる。どちらの駅からでもよい。
  it('withinStation', () => {
    const s = wide();
    const c = { kind: 'withinStation', distance: 3 } as const;
    expect(holds(s, c, 'a4')).toBe(true);
    expect(holds(s, c, 'b3')).toBe(true);
    expect(holds(s, c, 'a5')).toBe(false);
    expect(holds(s, c, 'g4')).toBe(true);
    expect(holds(s, c, 'g3')).toBe(false);
  });

  // rules.md v0.1 3.5.3、3.2.3: 指定の特性を持つ建物に隣接。丘の上の住宅は眺望を持つ。
  it('adjacentToTrait', () => {
    const s = wide();
    place(s, 'park', 'b2', 1);
    place(s, 'nagaya', 'c3', 1);
    place(s, 'nagaya', 'a6', 1);
    expect(holds(s, { kind: 'adjacentToTrait', trait: 'green' }, 'b3')).toBe(true);
    expect(holds(s, { kind: 'adjacentToTrait', trait: 'green' }, 'b4')).toBe(false);
    expect(holds(s, { kind: 'adjacentToTrait', trait: 'view' }, 'b3')).toBe(true);
    expect(holds(s, { kind: 'adjacentToTrait', trait: 'view' }, 'a7')).toBe(false);
  });

  // rules.md v0.1 3.2.4: 史跡は緑の特性を持つ建物として数えない。
  it('史跡は緑の建物ではない', () => {
    const s = wide();
    expect(holds(s, { kind: 'adjacentToTrait', trait: 'green' }, 'e3')).toBe(false);
  });

  // rules.md v0.1 3.2: 指定の地形(川・史跡)に隣接。橋の架かった区画も川である。
  it('adjacentToTerrain', () => {
    const s = wide();
    putRoad(s, 'd1', 1);
    expect(holds(s, { kind: 'adjacentToTerrain', terrain: 'river' }, 'c1')).toBe(true);
    expect(holds(s, { kind: 'adjacentToTerrain', terrain: 'river' }, 'b1')).toBe(false);
    expect(holds(s, { kind: 'adjacentToTerrain', terrain: 'monument' }, 'e3')).toBe(true);
    expect(holds(s, { kind: 'adjacentToTerrain', terrain: 'monument' }, 'e4')).toBe(false);
  });

  it('onTerrain', () => {
    const s = wide();
    expect(holds(s, { kind: 'onTerrain', terrain: 'hill' }, 'c3')).toBe(true);
    expect(holds(s, { kind: 'onTerrain', terrain: 'hill' }, 'c2')).toBe(false);
  });

  // rules.md v0.1 3.5.5: 道は橋を含み、駅までつながっているかを問わない。
  it('adjacentRoadsAtLeast', () => {
    const s = wide();
    const c = { kind: 'adjacentRoadsAtLeast', count: 2 } as const;
    putRoad(s, 'a2', 1);
    putRoad(s, 'b1', 1);
    expect(holds(s, c, 'b2')).toBe(true);
    expect(holds(s, c, 'a3')).toBe(false);
    putRoad(s, 'd6', 1); // 橋
    putRoad(s, 'c7', 1); // 駅につながっていない道
    expect(holds(s, c, 'c6')).toBe(true);
  });

  // rules.md v0.1 3.5.5: 隣接する区画に、その系統の建物が1つもない。
  it('notAdjacentToCategory', () => {
    const s = wide();
    place(s, 'nagaya', 'f4', 1);
    const c = { kind: 'notAdjacentToCategory', category: 'house' } as const;
    expect(holds(s, c, 'e4')).toBe(false);
    expect(holds(s, c, 'f6')).toBe(true);
  });

  // rules.md v0.1 2.9: N区画以内は自分の区画を含まない。
  it('categoryWithin', () => {
    const s = wide();
    place(s, 'workshop', 'f1', 1);
    const c = { kind: 'categoryWithin', category: 'factory', distance: 2, count: 1 } as const;
    expect(holds(s, c, 'f3')).toBe(true);
    expect(holds(s, c, 'f4')).toBe(false);
    expect(holds(s, c, 'f1')).toBe(false);
  });

  it('noTraitWithin', () => {
    const s = wide();
    place(s, 'workshop', 'f1', 1);
    const c = { kind: 'noTraitWithin', trait: 'pollution', distance: 2 } as const;
    expect(holds(s, c, 'f3')).toBe(false);
    expect(holds(s, c, 'f4')).toBe(true);
  });

  // rules.md v0.1 3.6.4: 範囲内の住宅にいる住民を、持ち主を問わずに数える。
  it('residentsWithin', () => {
    const s = wide();
    place(s, 'nagaya', 'e4', 1, ['student']);
    place(s, 'apartment', 'e6', 2, ['student', 'student']);
    place(s, 'store', 'f6', 1, ['general_store']);
    expect(holds(s, { kind: 'residentsWithin', distance: 2, count: 3 }, 'f5')).toBe(true);
    expect(holds(s, { kind: 'residentsWithin', distance: 2, count: 4 }, 'f5')).toBe(false);
    expect(holds(s, { kind: 'residentsWithin', distance: 2, count: 2 }, 'g4')).toBe(false); // e4 まで3区画、e6 まで4区画
    expect(holds(s, { kind: 'residentsWithin', distance: 3, count: 1 }, 'g4')).toBe(true);
  });

  // rules.md v0.1 3.2.3: 入る建物の特性。丘の上の住宅は眺望を持つ。
  it('buildingHasTrait・buildingIsCategory', () => {
    const s = wide();
    place(s, 'mansion', 'b6', 1);
    place(s, 'nagaya', 'c3', 1);
    place(s, 'nagaya', 'a6', 1);
    const view = { kind: 'buildingHasTrait', trait: 'view' } as const;
    expect(holds(s, view, 'b6')).toBe(true);
    expect(holds(s, view, 'c3')).toBe(true);
    expect(holds(s, view, 'a6')).toBe(false);
    expect(holds(s, { kind: 'buildingIsCategory', category: 'house' }, 'a6')).toBe(true);
    expect(holds(s, { kind: 'buildingIsCategory', category: 'shop' }, 'a6')).toBe(false);
  });
});

describe('立地条件を持つカード11種(3.5.4)', () => {
  /** 共通の街: 道 a2・b1、公園 b5、丘の上の長屋 c3、町工場 f1、長屋 e4、百貨店ビル a3。 */
  const town = (): GameState => {
    const s = wide();
    putRoad(s, 'a2', 1);
    putRoad(s, 'b1', 1);
    place(s, 'park', 'b5', 1);
    place(s, 'nagaya', 'c3', 1);
    place(s, 'workshop', 'f1', 1);
    place(s, 'nagaya', 'e4', 1);
    place(s, 'department_store', 'a3', 1);
    return s;
  };
  const cases: [key: string, good: string, bad: string][] = [
    ['mansion', 'b6', 'b7'],
    ['tower', 'a4', 'a5'],
    ['market', 'b2', 'c2'],
    ['department_store', 'c1', 'a4'],
    ['temple_teahouse', 'e3', 'e5'],
    ['warehouse', 'g4', 'g3'],
    ['large_factory', 'g1', 'e5'],
    ['riverside_warehouse', 'e7', 'f7'],
    ['watermill', 'c6', 'b6'],
    ['library', 'c2', 'c6'],
    ['observatory', 'c4', 'c6'],
  ];
  it('11種すべてを確かめる', () => {
    expect(cases).toHaveLength(FULL_DATA.cards.filter((c) => c.placement.kind === 'all').length);
  });
  for (const [key, good, bad] of cases) {
    it(`${key}: ${good} には建てられ、${bad} には建てられない`, () => {
      const s = town();
      const def = FULL_DATA.cards.find((c) => c.key === key);
      if (def === undefined) throw new Error(key);
      const model = cityModel(s);
      expect(meetsPlacement(def.placement, { state: s, model, cell: at(s, good) })).toBe(true);
      expect(meetsPlacement(def.placement, { state: s, model, cell: at(s, bad) })).toBe(false);
    });
  }

  // rules.md v0.1 6.3.2: 描くときは重ね図で判定する。図面の公園の隣にも邸宅を描ける。
  it('重ね図で立地条件を判定する', () => {
    let s = wide();
    putRoad(s, 'a2', 1);
    const park = giveKey(s, 0, 'park');
    const mansion = giveKey(s, 0, 'mansion');
    refresh(s);
    expect(cardCells(s, 0, mansion)).toEqual([]);
    s = move(s, `draw:${park}:b2`);
    expect(cardCells(s, 0, mansion)).toEqual([at(s, 'b1')]);
  });
});

describe('好みを持つ入居者14種(3.6.3)', () => {
  type Case = { tenant: string; setup: (s: GameState) => void; good: string[]; bad: string[] };
  const cases: Case[] = [
    { tenant: 'office_worker', setup: (s) => { place(s, 'nagaya', 'a3'); place(s, 'nagaya', 'e4'); }, good: ['a3'], bad: ['e4'] },
    { tenant: 'family', setup: (s) => { place(s, 'park', 'b5', 1); place(s, 'nagaya', 'a5'); place(s, 'nagaya', 'a7'); }, good: ['a5'], bad: ['a7'] },
    { tenant: 'craftsman', setup: (s) => { place(s, 'workshop', 'f1', 1); place(s, 'nagaya', 'f3'); place(s, 'nagaya', 'f4'); }, good: ['f3'], bad: ['f4'] },
    {
      tenant: 'wealthy',
      setup: (s) => {
        place(s, 'mansion', 'b6');
        place(s, 'nagaya', 'c3'); // 丘の上の住宅は眺望を持つ(3.2.3)
        place(s, 'nagaya', 'f6'); // 眺望がない
        place(s, 'workshop', 'f1', 1);
        place(s, 'mansion', 'f3'); // 2区画以内に公害がある
      },
      good: ['b6', 'c3'],
      bad: ['f6', 'f3'],
    },
    { tenant: 'couple', setup: (s) => { place(s, 'nagaya', 'c3'); place(s, 'nagaya', 'c6'); }, good: ['c3'], bad: ['c6'] },
    { tenant: 'angler', setup: (s) => { place(s, 'nagaya', 'c6'); place(s, 'nagaya', 'b6'); }, good: ['c6'], bad: ['b6'] },
    { tenant: 'historian', setup: (s) => { place(s, 'nagaya', 'e3'); place(s, 'nagaya', 'e5'); }, good: ['e3'], bad: ['e5'] },
    {
      tenant: 'greengrocer',
      setup: (s) => { place(s, 'apartment', 'e6', 1, ['student', 'student']); place(s, 'store', 'e5'); place(s, 'store', 'a5'); },
      good: ['e5'],
      bad: ['a5'],
    },
    { tenant: 'cafe', setup: (s) => { place(s, 'park', 'b5', 1); place(s, 'store', 'a5'); place(s, 'store', 'a7'); }, good: ['a5'], bad: ['a7'] },
    {
      tenant: 'department_store_operator',
      setup: (s) => { place(s, 'department_store', 'b2'); place(s, 'market', 'f4'); place(s, 'store', 'a2'); },
      good: ['b2'],
      bad: ['f4', 'a2'],
    },
    { tenant: 'teahouse_keeper', setup: (s) => { place(s, 'store', 'e3'); place(s, 'store', 'e5'); }, good: ['e3'], bad: ['e5'] },
    { tenant: 'wholesaler', setup: (s) => { place(s, 'workshop', 'a4'); place(s, 'workshop', 'e5'); }, good: ['a4'], bad: ['e5'] },
    {
      tenant: 'manufacturer',
      setup: (s) => {
        place(s, 'nagaya', 'e4', 1, ['student']);
        place(s, 'apartment', 'e6', 1, ['student', 'student']);
        place(s, 'large_factory', 'f5');
        place(s, 'watermill', 'c6'); // 大型だが住民がいない
        place(s, 'workshop', 'f7'); // 大型でない
      },
      good: ['f5'],
      bad: ['c6', 'f7'],
    },
    { tenant: 'warehousing', setup: (s) => { place(s, 'workshop', 'c6'); place(s, 'workshop', 'f6'); }, good: ['c6'], bad: ['f6'] },
  ];

  it('14種すべてを確かめる', () => {
    expect(cases).toHaveLength(FULL_DATA.tenants.filter((t) => t.preference.kind === 'all').length);
  });

  for (const { tenant, setup, good, bad } of cases) {
    // rules.md v0.1 3.6.3、3.6.4、9.1.1: 入れる建物と入れない建物。
    it(`${tenant}: ${good.join('・')} に入れ、${bad.join('・')} に入れない`, () => {
      const s = wide();
      setup(s);
      const [id] = recruitOf(s, tenant);
      refresh(s);
      const cells = intakePairs(s, 0).filter((p) => p.tenantId === id).map((p) => p.cell);
      expect(cells).toEqual(good.map((n) => at(s, n)).sort((a, b) => a - b));
      for (const n of bad) expect(cells).not.toContain(at(s, n));
    });
  }
});
