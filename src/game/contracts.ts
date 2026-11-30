// 公募の条件の判定である(3.7)。20件の条件の種類ごとに関数を持つ。
// 「Nつ持つ」は N 以上と読む(decisions.md R-021)。道と橋の持ち主は置いたプレイヤーである(R-022)。
// 「建物」は建物カードで建てたものだけを指し、道・橋・駅を含まない(R-020)。
import type { Category, ContractCondition, ContractDef } from '../data';
import { allCells, distance, neighbors } from './cells';
import { categoryOf, hasTrait, isWithinStation } from './conditions';
import type { Occupancy } from './rules';
import type { Cell, GameState } from './types';

/** 判定の結果。detail は、いまの数と必要な数を示す文である。 */
export type ContractEvaluation = { readonly ok: boolean; readonly detail: string };

type Ctx = { readonly state: GameState; readonly model: readonly Occupancy[]; readonly seat: number };

const cells = (ctx: Ctx): Cell[] => allCells(ctx.state.board.size);

const isOwnBuilding = (ctx: Ctx, cell: Cell, category?: Category): boolean => {
  const occ = ctx.model[cell];
  return (
    occ?.kind === 'building' && occ.owner === ctx.seat && (category === undefined || categoryOf(ctx.state, occ) === category)
  );
};

const isRoad = (ctx: Ctx, cell: Cell): boolean => ctx.model[cell]?.kind === 'road' || ctx.model[cell]?.kind === 'bridge';

const isOwnRoad = (ctx: Ctx, cell: Cell): boolean => isRoad(ctx, cell) && ctx.model[cell]?.owner === ctx.seat;

const isBuilding = (ctx: Ctx, cell: Cell): boolean => ctx.model[cell]?.kind === 'building';

const ownBuildings = (ctx: Ctx, category?: Category): Cell[] => cells(ctx).filter((c) => isOwnBuilding(ctx, c, category));

/** 4方向すべてに隣接区画がある(外周でない)とき、その4区画。外周なら null(R-017)。 */
const fourNeighbors = (ctx: Ctx, cell: Cell): Cell[] | null => {
  const ns = neighbors(cell, ctx.state.board.size);
  return ns.length === 4 ? ns : null;
};

const atLeast = (have: number, need: number, what: string): ContractEvaluation => ({
  ok: have >= need,
  detail: `${what}: ${have}/${need}`,
});

const both = (a: ContractEvaluation, b: ContractEvaluation): ContractEvaluation => ({
  ok: a.ok && b.ok,
  detail: `${a.detail}、${b.detail}`,
});

/** 同じ行または列で連続して pred を満たす区画の、最も長い列の長さ。 */
const longestLine = (ctx: Ctx, pred: (cell: Cell) => boolean): number => {
  const size = ctx.state.board.size;
  let best = 0;
  for (const horizontal of [true, false]) {
    for (let i = 0; i < size; i += 1) {
      let run = 0;
      for (let j = 0; j < size; j += 1) {
        const cell = horizontal ? i * size + j : j * size + i;
        run = pred(cell) ? run + 1 : 0;
        best = Math.max(best, run);
      }
    }
  }
  return best;
};

/** 自分の住宅・店・工場・公共の建物を1つずつ選んで、隣接でひとつながりになる組があるか。 */
const hasMixedBlock = (ctx: Ctx): boolean => {
  const size = ctx.state.board.size;
  const categoryAt = (cell: Cell): Category | null => {
    const occ = ctx.model[cell];
    return occ?.kind === 'building' && occ.owner === ctx.seat ? categoryOf(ctx.state, occ) : null;
  };
  // 4区画のつながった集合を、1区画から隣接で1つずつ広げて探す。系統が重ならないものだけを残す。
  const grow = (set: Cell[], used: Set<Category>): boolean => {
    if (set.length === 4) return true;
    const frontier = new Set<Cell>();
    for (const c of set) for (const n of neighbors(c, size)) if (!set.includes(n)) frontier.add(n);
    for (const n of frontier) {
      const category = categoryAt(n);
      if (category === null || used.has(category)) continue;
      if (grow([...set, n], new Set([...used, category]))) return true;
    }
    return false;
  };
  return cells(ctx).some((c) => {
    const category = categoryAt(c);
    return category !== null && grow([c], new Set([category]));
  });
};

/** 2つの駅が道でつながっているか(3.7.5)。 */
const stationsLinked = (ctx: Ctx): boolean => {
  const { stations, size } = ctx.state.board;
  const [a, b] = stations;
  if (a === undefined || b === undefined) return false;
  const start = neighbors(a, size).filter((n) => isRoad(ctx, n));
  const goal = new Set(neighbors(b, size).filter((n) => isRoad(ctx, n)));
  const seen = new Set(start);
  const stack = [...start];
  while (stack.length > 0) {
    const c = stack.pop() as Cell;
    if (goal.has(c)) return true;
    for (const n of neighbors(c, size)) {
      if (isRoad(ctx, n) && !seen.has(n)) {
        seen.add(n);
        stack.push(n);
      }
    }
  }
  return false;
};

const adjacentToTerrain = (ctx: Ctx, cell: Cell, terrain: 'river' | 'monument'): boolean =>
  neighbors(cell, ctx.state.board.size).some((n) => ctx.state.board.terrain[n] === terrain);

/** 条件の種類ごとの判定。 */
const EVALUATORS: { [K in ContractCondition['kind']]: (ctx: Ctx, c: Extract<ContractCondition, { kind: K }>) => ContractEvaluation } = {
  residential_district: (ctx, c) => atLeast(ownBuildings(ctx, 'house').length, c.count, '自分の住宅'),
  park_city: (ctx, c) => atLeast(ownBuildings(ctx, 'public').length, c.count, '自分の公共の建物'),
  commerce_industry: (ctx, c) =>
    both(atLeast(ownBuildings(ctx, 'shop').length, c.count, '自分の店'), atLeast(ownBuildings(ctx, 'factory').length, c.count, '自分の工場')),
  industrial_park: (ctx, c) => {
    const size = ctx.state.board.size;
    const pairs = ownBuildings(ctx, 'factory').reduce(
      (sum, f) => sum + neighbors(f, size).filter((n) => n > f && isOwnBuilding(ctx, n, 'factory')).length,
      0,
    );
    return atLeast(pairs, c.count, '隣接する自分の工場の組');
  },
  row_houses: (ctx, c) => atLeast(longestLine(ctx, (cell) => isOwnBuilding(ctx, cell, 'house')), c.length, '一列に連続する自分の住宅'),
  avenue: (ctx, c) => atLeast(longestLine(ctx, (cell) => isOwnRoad(ctx, cell)), c.length, '一列に連続する自分の道'),
  crossroads: (ctx, c) =>
    atLeast(
      cells(ctx).filter((cell) => isOwnRoad(ctx, cell) && (fourNeighbors(ctx, cell)?.every((n) => isRoad(ctx, n)) ?? false)).length,
      c.count,
      '四方が道である自分の道',
    ),
  plaza: (ctx, c) =>
    atLeast(
      ownBuildings(ctx, 'public').filter((cell) => fourNeighbors(ctx, cell)?.every((n) => isBuilding(ctx, n)) ?? false).length,
      c.count,
      '四方が建物である自分の公共の建物',
    ),
  green_residential: (ctx, c) =>
    atLeast(
      ownBuildings(ctx, 'house').filter((cell) =>
        neighbors(cell, ctx.state.board.size).some(
          (n) => hasTrait(ctx.state, ctx.model, n, 'green') || ctx.state.board.terrain[n] === 'monument',
        ),
      ).length,
      c.count,
      '緑の建物か史跡に隣接する自分の住宅',
    ),
  work_near_home: (ctx, c) => {
    const size = ctx.state.board.size;
    const houses = ownBuildings(ctx, 'house');
    const best = ownBuildings(ctx, 'factory').reduce(
      (max, f) => Math.max(max, houses.filter((h) => distance(h, f, size) <= c.distance).length),
      0,
    );
    return atLeast(best, c.count, `自分の工場1つから${c.distance}区画以内の自分の住宅`);
  },
  mixed_block: (ctx) => ({
    ok: hasMixedBlock(ctx),
    detail: hasMixedBlock(ctx) ? '住宅・店・工場・公共の建物がひとつながりである' : '住宅・店・工場・公共の建物がひとつながりになっていない',
  }),
  station_shops: (ctx, c) =>
    atLeast(ownBuildings(ctx, 'shop').filter((cell) => isWithinStation(ctx.state, cell, c.distance)).length, c.count, `駅から${c.distance}区画以内の自分の店`),
  station_factories: (ctx, c) =>
    atLeast(
      ownBuildings(ctx, 'factory').filter((cell) => isWithinStation(ctx.state, cell, c.distance)).length,
      c.count,
      `駅から${c.distance}区画以内の自分の工場`,
    ),
  two_gateways: (ctx, c) => {
    const size = ctx.state.board.size;
    const own = ownBuildings(ctx);
    const counts = ctx.state.board.stations.map((s) => own.filter((cell) => distance(cell, s, size) <= c.distance).length);
    return {
      ok: counts.every((n) => n >= c.count),
      detail: `各駅から${c.distance}区画以内の自分の建物: ${counts.map((n) => `${n}/${c.count}`).join('、')}`,
    };
  },
  east_west_link: (ctx, c) => {
    const linked = stationsLinked(ctx);
    const roads = atLeast(cells(ctx).filter((cell) => isOwnRoad(ctx, cell)).length, c.roads, '自分の道');
    return { ok: linked && roads.ok, detail: `${linked ? '駅どうしが道でつながっている' : '駅どうしが道でつながっていない'}、${roads.detail}` };
  },
  bridges: (ctx, c) =>
    atLeast(cells(ctx).filter((cell) => ctx.model[cell]?.kind === 'bridge' && ctx.model[cell]?.owner === ctx.seat).length, c.count, '自分の橋'),
  both_banks: (ctx, c) => {
    const own = ownBuildings(ctx);
    const counts = [0, 1].map((b) => own.filter((cell) => ctx.state.board.bank[cell] === b).length);
    return { ok: counts.every((n) => n >= c.count), detail: `両岸の自分の建物: ${counts.map((n) => `${n}/${c.count}`).join('、')}` };
  },
  riverside_parks: (ctx, c) =>
    atLeast(ownBuildings(ctx, 'public').filter((cell) => adjacentToTerrain(ctx, cell, 'river')).length, c.count, '川に隣接する自分の公共の建物'),
  hilltop_town: (ctx, c) =>
    atLeast(ownBuildings(ctx, 'house').filter((cell) => ctx.state.board.terrain[cell] === 'hill').length, c.count, '丘の上の自分の住宅'),
  temple_town: (ctx, c) =>
    atLeast(ownBuildings(ctx, 'shop').filter((cell) => adjacentToTerrain(ctx, cell, 'monument')).length, c.count, '史跡に隣接する自分の店'),
};

export const contractDefOf = (state: GameState, key: string): ContractDef => {
  const def = state.config.data.contracts.find((c) => c.key === key);
  if (def === undefined) throw new Error(`公募が見つからない: ${key}`);
  return def;
};

/** 公募の条件を、街(または重ね図)model の上で、席 seat について判定する。 */
export const evaluateContract = (
  state: GameState,
  model: readonly Occupancy[],
  seat: number,
  condition: ContractCondition,
): ContractEvaluation => {
  const evaluate = EVALUATORS[condition.kind] as (ctx: Ctx, c: ContractCondition) => ContractEvaluation;
  return evaluate({ state, model, seat }, condition);
};

/** 公募のキーで判定する。 */
export const evaluateContractKey = (
  state: GameState,
  model: readonly Occupancy[],
  seat: number,
  key: string,
): ContractEvaluation => evaluateContract(state, model, seat, contractDefOf(state, key).condition);
