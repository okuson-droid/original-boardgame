// 立地条件と入居者の好みの判定である(3.5.4、3.5.5、3.6.3〜3.6.5)。
// 条件の種類ごとに判定の関数を1つ持ち、データの組み合わせを評価する。カードや入居者ごとの個別のコードは書かない。
import type { Category, PlacementRequirement, Preference, PreferenceCondition, Trait } from '../data';
import { allCells, distance, neighbors } from './cells';
import type { Occupancy } from './rules';
import { cardDefOf } from './rules';
import type { Cell, GameState } from './types';

/** 条件を判定する場面。model は判定に使う街(重ね図か、その時点の街)。cell は建てる区画か、入居者が入る建物の区画。 */
export type SiteContext = {
  readonly state: GameState;
  readonly model: readonly Occupancy[];
  readonly cell: Cell;
};

type BuildingOccupancy = Extract<NonNullable<Occupancy>, { kind: 'building' }>;

const buildingAt = (model: readonly Occupancy[], cell: Cell): BuildingOccupancy | null => {
  const occ = model[cell];
  return occ?.kind === 'building' ? occ : null;
};

export const categoryOf = (state: GameState, building: BuildingOccupancy): Category =>
  cardDefOf(state, building.cardId).category;

/** 建物の特性。丘の上の住宅は眺望を持つものとして扱う(3.2.3)。 */
export const traitsOf = (state: GameState, building: BuildingOccupancy, cell: Cell): readonly Trait[] => {
  const def = cardDefOf(state, building.cardId);
  if (def.category === 'house' && state.board.terrain[cell] === 'hill' && !def.traits.includes('view')) {
    return [...def.traits, 'view'];
  }
  return def.traits;
};

export const hasTrait = (state: GameState, model: readonly Occupancy[], cell: Cell, trait: Trait): boolean => {
  const b = buildingAt(model, cell);
  return b !== null && traitsOf(state, b, cell).includes(trait);
};

export const isCategory = (state: GameState, model: readonly Occupancy[], cell: Cell, category: Category): boolean => {
  const b = buildingAt(model, cell);
  return b !== null && categoryOf(state, b) === category;
};

/** N区画以内の区画(2.9: 自分自身の区画は含まない)。 */
export const cellsWithin = (state: GameState, cell: Cell, n: number): Cell[] =>
  allCells(state.board.size).filter((c) => c !== cell && distance(c, cell, state.board.size) <= n);

/** 駅からN区画以内(2.10)。 */
export const isWithinStation = (state: GameState, cell: Cell, n: number): boolean =>
  state.board.stations.some((s) => distance(s, cell, state.board.size) <= n);

/** 範囲内の住宅にいる住民の数(3.6.4: 持ち主を問わない)。 */
const residentsAround = (ctx: SiteContext, n: number): number =>
  cellsWithin(ctx.state, ctx.cell, n).reduce((sum, c) => {
    const b = buildingAt(ctx.model, c);
    return b !== null && categoryOf(ctx.state, b) === 'house' ? sum + b.tenants.length : sum;
  }, 0);

/** 条件の種類ごとの判定。 */
export const meetsCondition = (condition: PreferenceCondition, ctx: SiteContext): boolean => {
  const { state, model, cell } = ctx;
  const around = () => neighbors(cell, state.board.size);
  switch (condition.kind) {
    case 'withinStation':
      return isWithinStation(state, cell, condition.distance);
    case 'adjacentToTrait':
      return around().some((n) => hasTrait(state, model, n, condition.trait));
    case 'adjacentToTerrain':
      return around().some((n) => state.board.terrain[n] === condition.terrain);
    case 'onTerrain':
      return state.board.terrain[cell] === condition.terrain;
    case 'adjacentRoadsAtLeast':
      // 3.5.5: 橋を含み、駅までつながっているかを問わない。
      return around().filter((n) => model[n]?.kind === 'road' || model[n]?.kind === 'bridge').length >= condition.count;
    case 'notAdjacentToCategory':
      return !around().some((n) => isCategory(state, model, n, condition.category));
    case 'categoryWithin':
      return (
        cellsWithin(state, cell, condition.distance).filter((c) => isCategory(state, model, c, condition.category)).length >=
        condition.count
      );
    case 'noTraitWithin':
      return !cellsWithin(state, cell, condition.distance).some((c) => hasTrait(state, model, c, condition.trait));
    case 'residentsWithin':
      return residentsAround(ctx, condition.distance) >= condition.count;
    case 'buildingHasTrait':
      return hasTrait(state, model, cell, condition.trait);
    case 'buildingIsCategory':
      return isCategory(state, model, cell, condition.category);
    default: {
      // データの型が正しければ到達しない。不正なデータを黙って通さないために例外にする。
      const unknown: never = condition;
      throw new Error(`条件の種類が不正である: ${JSON.stringify(unknown)}`);
    }
  }
};

/** 満たさない条件を、理由の文にする。表示専用。 */
export const conditionFailureText = (condition: PreferenceCondition): string => {
  const traitName: Record<Trait, string> = { green: '緑', pollution: '公害', view: '眺望', attraction: '集客', large: '大型' };
  const categoryName: Record<Category, string> = { house: '住宅', shop: '店', factory: '工場', public: '公共の建物' };
  const terrainName = { river: '川', monument: '史跡', hill: '丘' } as const;
  switch (condition.kind) {
    case 'withinStation':
      return `駅から${condition.distance}区画以内にない`;
    case 'adjacentToTrait':
      return `${traitName[condition.trait]}の特性を持つ建物に隣接していない`;
    case 'adjacentToTerrain':
      return `${terrainName[condition.terrain]}に隣接していない`;
    case 'onTerrain':
      return `${terrainName[condition.terrain]}の上でない`;
    case 'adjacentRoadsAtLeast':
      return `隣接する道が${condition.count}つ未満である`;
    case 'notAdjacentToCategory':
      return `${categoryName[condition.category]}に隣接している`;
    case 'categoryWithin':
      return `${condition.distance}区画以内に${categoryName[condition.category]}が${condition.count}つ未満である`;
    case 'noTraitWithin':
      return `${condition.distance}区画以内に${traitName[condition.trait]}の特性を持つ建物がある`;
    case 'residentsWithin':
      return `${condition.distance}区画以内の住民が${condition.count}人未満である`;
    case 'buildingHasTrait':
      return `建物が${traitName[condition.trait]}の特性を持たない`;
    case 'buildingIsCategory':
      return `建物が${categoryName[condition.category]}でない`;
    default:
      return '条件を満たさない';
  }
};

/** 満たさない条件の理由の文の列。満たすなら空。 */
export const failedConditionTexts = (requirement: PlacementRequirement | Preference, ctx: SiteContext): string[] =>
  requirement.kind === 'none'
    ? []
    : requirement.conditions.filter((c) => !meetsCondition(c, ctx)).map((c) => conditionFailureText(c));

/** 立地条件を満たすか(3.5.5)。 */
export const meetsPlacement = (requirement: PlacementRequirement, ctx: SiteContext): boolean =>
  requirement.kind === 'none' || requirement.conditions.every((c) => meetsCondition(c, ctx));

/** 入居者の好みを満たすか(3.6.4)。cell は入居者が入る建物の区画である。 */
export const meetsPreference = (preference: Preference, ctx: SiteContext): boolean =>
  preference.kind === 'none' || preference.conditions.every((c) => meetsCondition(c, ctx));
