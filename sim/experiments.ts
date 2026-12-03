// 調整案(データの変更)と実験の定義である。
// 使い方: node --import ./tools/play/register.mjs sim/experiments.ts <案>[,<案>...] [局数]
// 各案について、同じ性格どうしの卓(受付順の偏り)と、性格を混ぜた卓(戦略の多様性)を3人・4人で回す。
import { GAME_DATA, type GameData } from '../src/data';
import { runTable, summarize, type Table } from './run';

type Variant = { readonly label: string; readonly apply: (d: GameData) => GameData };

const constants = (over: Partial<GameData['constants']>) => (d: GameData): GameData => ({
  ...d,
  constants: { ...d.constants, ...over },
});

const cards = (over: Record<string, Partial<GameData['cards'][number]>>) => (d: GameData): GameData => ({
  ...d,
  cards: d.cards.map((c) => ({ ...c, ...(over[c.key] ?? {}) })),
});

const RAW_VARIANTS: Readonly<Record<string, Variant>> = {
  base: { label: '基準(いまの src/data)', apply: (d) => d },
  v07: {
    label: 'v0.7 に戻す(T-017・T-018 を外す)',
    apply: (d) => ({
      ...d,
      cards: d.cards.map((c) =>
        c.key === 'mansion'
          ? { ...c, placement: { kind: 'all', conditions: [{ kind: 'adjacentToTrait', trait: 'green' }], text: '緑の特性を持つ建物に隣接' } }
          : c,
      ),
      tenants: d.tenants.map((t) =>
        t.key === 'cafe'
          ? { ...t, preference: { kind: 'all', conditions: [{ kind: 'adjacentToTrait', trait: 'green' }], text: '緑の特性を持つ建物に隣接' } }
          : t,
      ),
    }),
  },
  v06: { label: 'v0.6 に戻す(T-014・T-015 を外す)', apply: constants({ builderIntakeNewOnly: false, extraActionCost: 0 }) },
  v05: { label: 'v0.5 に戻す(T-012・T-013 を外す)', apply: constants({ moneyPointsMax: 0, redesignMaxDistance: 0, builderIntakeNewOnly: false, extraActionCost: 0 }) },
  v04: {
    label: 'v0.4 に戻す(T-010・T-011 を外す)',
    apply: (d) => ({
      ...d,
      constants: { ...d.constants, contractPoints: 4, moneyPointsMax: 0, redesignMaxDistance: 0, builderIntakeNewOnly: false, extraActionCost: 0 },
      tenants: d.tenants.map((t) =>
        t.key === 'student' ? { ...t, copies: 6 } : t.key === 'manufacturer' || t.key === 'warehousing' ? { ...t, copies: 2 } : t,
      ),
    }),
  },
  v03: {
    label: 'v0.3 に戻す(T-007・T-008 を外す)',
    apply: constants({ evictOnlyEmpty: false, roadPointsOwnBuildingsOnly: false }),
  },
  v02: {
    label: 'v0.2 に戻す(T-004〜T-006 を外す)',
    apply: (d) => ({
      ...d,
      constants: {
        ...d.constants,
        evictionPremium: 2,
        roadsConnectThroughBuildings: false,
        evictOnlyForBuildings: false,
        roadPointsMaxPerRoad: 0,
        evictOnlyEmpty: false,
        roadPointsOwnBuildingsOnly: false,
      },
      cards: d.cards.map((c) =>
        c.placement.kind === 'all'
          ? { ...c, placement: { ...c.placement, conditions: c.placement.conditions.map((x) => (x.kind === 'withinStation' ? { ...x, distance: x.distance - 1 } : x)) as unknown as typeof c.placement.conditions } }
          : c,
      ),
      tenants: d.tenants.map((t) =>
        t.preference.kind === 'all'
          ? { ...t, preference: { ...t.preference, conditions: t.preference.conditions.map((x) => (x.kind === 'withinStation' ? { ...x, distance: x.distance - 1 } : x)) as unknown as typeof t.preference.conditions } }
          : t,
      ),
      contracts: d.contracts.map((c) =>
        ['station_shops', 'station_factories'].includes(c.key) && 'distance' in c.condition
          ? { ...c, condition: { ...c.condition, distance: (c.condition as { distance: number }).distance - 1 } as typeof c.condition }
          : c,
      ),
    }),
  },
  v01: {
    label: 'v0.1 に戻す(駅の隣の建物・受付順の入れ替え・公募6件)',
    apply: (d) => ({
      ...d,
      constants: { ...d.constants, noBuildingsNextToStation: false, rotateOrderEachRound: false },
      contracts: d.contracts.map((c) => {
        const old: Record<string, Partial<Record<string, number>>> = {
          residential_district: { count: 5 },
          avenue: { length: 4 },
          green_residential: { count: 3 },
          work_near_home: { count: 3 },
          hilltop_town: { count: 3 },
          temple_town: { count: 2 },
        };
        const over = old[c.key];
        return over === undefined ? c : { ...c, condition: { ...c.condition, ...over } as typeof c.condition };
      }),
    }),
  },
  buffer: { label: '駅に隣接する区画に建物を建てない', apply: constants({ noBuildingsNextToStation: true }) },
  rotate: { label: '毎ラウンド受付順の先頭を最後尾へ', apply: constants({ rotateOrderEachRound: true }) },
  money4: { label: '資金4につき1点', apply: constants({ moneyPerPoint: 4 }) },
  evict4: { label: '立ち退き料の上乗せ 2→4', apply: constants({ evictionPremium: 4 }) },
  through: { label: '道は建物に隣接する区画にも敷ける', apply: constants({ roadsConnectThroughBuildings: true }) },
  evictBuild: { label: '立ち退きは建物の行動でだけ選べる', apply: constants({ evictOnlyForBuildings: true }) },
  wideStation: {
    label: '駅からの距離の立地条件・好み・公募を1ずつ広げる',
    apply: (d) => ({
      ...d,
      cards: d.cards.map((c) =>
        c.placement.kind === 'all'
          ? { ...c, placement: { ...c.placement, conditions: c.placement.conditions.map((x) => (x.kind === 'withinStation' ? { ...x, distance: x.distance + 1 } : x)) as unknown as typeof c.placement.conditions } }
          : c,
      ),
      tenants: d.tenants.map((t) =>
        t.preference.kind === 'all'
          ? { ...t, preference: { ...t.preference, conditions: t.preference.conditions.map((x) => (x.kind === 'withinStation' ? { ...x, distance: x.distance + 1 } : x)) as unknown as typeof t.preference.conditions } }
          : t,
      ),
      contracts: d.contracts.map((c) =>
        ['station_shops', 'station_factories', 'two_gateways'].includes(c.key) && 'distance' in c.condition
          ? { ...c, condition: { ...c.condition, distance: (c.condition as { distance: number }).distance + 1 } as typeof c.condition }
          : c,
      ),
    }),
  },
  roadCap2: { label: '道1つあたりの得点の上限 2', apply: constants({ roadPointsMaxPerRoad: 2 }) },
  roadCap3: { label: '道1つあたりの得点の上限 3', apply: constants({ roadPointsMaxPerRoad: 3 }) },
  evictEmpty: { label: '立ち退かせられるのは入居者のいない建物だけ', apply: constants({ evictOnlyEmpty: true }) },
  roadOwn: { label: '道の得点は自分の建物だけを数える', apply: constants({ roadPointsOwnBuildingsOnly: true }) },
  shopkeepers: {
    label: '雑貨屋 3→5枚、八百屋の好み 住民2人以上→1人以上',
    apply: (d) => ({
      ...d,
      tenants: d.tenants.map((t) => {
        if (t.key === 'general_store') return { ...t, copies: 5 };
        if (t.key === 'greengrocer' && t.preference.kind === 'all') {
          return { ...t, preference: { ...t.preference, conditions: t.preference.conditions.map((c) => (c.kind === 'residentsWithin' ? { ...c, count: 1 } : c)) as unknown as typeof t.preference.conditions } };
        }
        return t;
      }),
    }),
  },
  contract3: { label: '公募の得点 4→3', apply: constants({ contractPoints: 3 }) },
  residents: {
    label: '学生 6→8、製作所 2→1、倉庫業 2→1(入居者の総数は50のまま)',
    apply: (d) => ({
      ...d,
      tenants: d.tenants.map((t) =>
        t.key === 'student' ? { ...t, copies: 8 } : t.key === 'manufacturer' || t.key === 'warehousing' ? { ...t, copies: 1 } : t,
      ),
    }),
  },
  money4b: { label: '資金4につき1点', apply: constants({ moneyPerPoint: 4 }) },
  money5: { label: '資金5につき1点', apply: constants({ moneyPerPoint: 5 }) },
  intakeNew: { label: '着工したプレイヤーの入居は、その着工で建てた建物だけ', apply: constants({ builderIntakeNewOnly: true }) },
  buy4: { label: '資金4で行動力を1増やせる(1ラウンドに1回)', apply: constants({ extraActionCost: 4 }) },
  buy6: { label: '資金6で行動力を1増やせる(1ラウンドに1回)', apply: constants({ extraActionCost: 6 }) },
  moneyCap10: { label: '資金の得点は10点まで', apply: constants({ moneyPointsMax: 10 }) },
  redesign2: { label: '設計変更の行き先は、もとの区画から2区画以内', apply: constants({ redesignMaxDistance: 2 }) },
  redesign3: { label: '設計変更の行き先は、もとの区画から3区画以内', apply: constants({ redesignMaxDistance: 3 }) },
  evict3: { label: '立ち退き料の上乗せ 2→3', apply: constants({ evictionPremium: 3 }) },
  ap4: { label: '1ラウンドの行動力 3→4', apply: constants({ actionPointsPerRound: 4 }) },
  road0: { label: '道の費用 1→0', apply: constants({ roadCost: 0 }) },
  contractsEasier: {
    label: '公募の数の条件を1ずつ下げる(2以上のもの)',
    apply: (d) => ({
      ...d,
      contracts: d.contracts.map((c) => {
        const cond = { ...c.condition } as Record<string, unknown>;
        for (const k of ['count', 'length', 'roads']) {
          const v = cond[k];
          if (typeof v === 'number' && v >= 2) cond[k] = v - 1;
        }
        return { ...c, condition: cond as typeof c.condition };
      }),
    }),
  },
  contractsTuned: {
    label: '成立しにくい公募7件の条件を下げる',
    apply: (d) => ({
      ...d,
      contracts: d.contracts.map((c) => {
        const next: Record<string, Partial<Record<string, number>>> = {
          residential_district: { count: 4 },
          both_banks: { count: 2 },
          avenue: { length: 3 },
          green_residential: { count: 2 },
          work_near_home: { count: 2 },
          hilltop_town: { count: 2 },
          temple_town: { count: 1 },
        };
        const over = next[c.key];
        return over === undefined ? c : { ...c, condition: { ...c.condition, ...over } as typeof c.condition };
      }),
    }),
  },
  contract6: { label: '公募の得点 4→6', apply: constants({ contractPoints: 6 }) },
  mansionNear: {
    label: '邸宅の立地条件: 緑の特性を持つ建物に隣接 → 2区画以内に公共の建物がある',
    apply: cards({
      mansion: {
        placement: { kind: 'all', conditions: [{ kind: 'categoryWithin', category: 'public', distance: 2, count: 1 }], text: '2区画以内に公共の建物がある' },
      },
    }),
  },
  cafeNear: {
    label: '喫茶店の好み: 緑の特性を持つ建物に隣接 → 2区画以内に公共の建物がある',
    apply: (d) => ({
      ...d,
      tenants: d.tenants.map((t) =>
        t.key === 'cafe'
          ? { ...t, preference: { kind: 'all', conditions: [{ kind: 'categoryWithin', category: 'public', distance: 2, count: 1 }], text: '2区画以内に公共の建物がある' } }
          : t,
      ),
    }),
  },
  cheap3: {
    label: '行動数3以上の建物の行動数を1減らす',
    apply: (d) => cards(Object.fromEntries(d.cards.filter((c) => c.actions >= 3).map((c) => [c.key, { actions: c.actions - 1 }])))(d),
  },
};

/** v0.6 以前に戻す案は、先に v0.8 の変更(v07)も戻す。いまのデータから、その版を正しく再現するためである。 */
const OLDER = new Set(['v06', 'v05', 'v04', 'v03', 'v02', 'v01']);
const revertV08 = RAW_VARIANTS.v07?.apply ?? ((d: GameData) => d);

export const VARIANTS: Readonly<Record<string, Variant>> = Object.fromEntries(
  Object.entries(RAW_VARIANTS).map(([name, v]) => [name, OLDER.has(name) ? { label: v.label, apply: (d: GameData) => v.apply(revertV08(d)) } : v]),
);

export const compose = (names: readonly string[]): Variant => ({
  label: names.map((n) => VARIANTS[n]?.label ?? n).join(' + '),
  apply: (d) =>
    names.reduce((acc, n) => {
      const v = VARIANTS[n];
      if (v === undefined) throw new Error(`案がない: ${n}`);
      return v.apply(acc);
    }, d),
});

const TABLES: readonly [string, Table][] = [
  ['3人・全員 balanced', { players: 3, profiles: ['balanced'] }],
  ['4人・全員 balanced', { players: 4, profiles: ['balanced'] }],
  ['3人・性格を混ぜる', { players: 3, profiles: ['housing', 'commerce', 'roads', 'evictor', 'patient', 'saver'] }],
  ['4人・性格を混ぜる', { players: 4, profiles: ['housing', 'commerce', 'roads', 'evictor', 'patient', 'saver', 'balanced'] }],
];

const isMain = process.argv[1]?.endsWith('experiments.ts') ?? false;
if (isMain) {
  const names = (process.argv[2] ?? 'base').split(',');
  const games = Number(process.argv[3] ?? '300');
  const variant = compose(names);
  const data = variant.apply(GAME_DATA);
  const start = Date.now();
  const out: string[] = [`## ${variant.label}(${names.join(',')})`, ''];
  for (const [title, table] of TABLES) {
    out.push(summarize(title, data, runTable(data, table, games)).text, '');
  }
  out.push(`(計算時間 ${((Date.now() - start) / 1000).toFixed(0)} 秒、各卓 ${games} 局、シード 1〜${games})`);
  process.stdout.write(`${out.join('\n')}\n`);
}
