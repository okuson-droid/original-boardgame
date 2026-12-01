// 条項ごとの判定の部品である。状態を変更しない。
import type { CardDef, TenantDef } from '../data';
import { meetsPlacement, meetsPreference } from './conditions';
import { evaluateContractKey } from './contracts';
import { distance, neighbors } from './cells';
import type { Cell, ConflictCause, DraftItem, GameState, PlanItem, SiteItem, Structure } from './types';

/** 判定に使う区画の占有。街や重ね図を表す。 */
export type Occupancy =
  | { readonly kind: 'road' | 'bridge'; readonly owner: number }
  | { readonly kind: 'building'; readonly owner: number; readonly cardId: string; readonly tenants: readonly string[] }
  | null;

/** 区画に置けない理由。 */
export type PlaceFailure = 'occupied' | 'terrain' | 'near_station' | 'disconnected' | 'placement';

const cardIndex = new WeakMap<object, Map<string, CardDef>>();
const tenantIndex = new WeakMap<object, Map<string, TenantDef>>();

/** 個体ID(例: nagaya#3)から種類のキーを取り出す。 */
export const keyOf = (instanceId: string): string => instanceId.split('#')[0] ?? instanceId;

export const cardDefOf = (state: GameState, cardId: string): CardDef => {
  const cards = state.config.data.cards;
  let index = cardIndex.get(cards);
  if (index === undefined) {
    index = new Map(cards.map((c) => [c.key, c]));
    cardIndex.set(cards, index);
  }
  const def = index.get(keyOf(cardId));
  if (def === undefined) throw new Error(`カードの種類が見つからない: ${cardId}`);
  return def;
};

export const tenantDefOf = (state: GameState, tenantId: string): TenantDef => {
  const tenants = state.config.data.tenants;
  let index = tenantIndex.get(tenants);
  if (index === undefined) {
    index = new Map(tenants.map((t) => [t.key, t]));
    tenantIndex.set(tenants, index);
  }
  const def = index.get(keyOf(tenantId));
  if (def === undefined) throw new Error(`入居者の種類が見つからない: ${tenantId}`);
  return def;
};

export const occupancyOf = (structure: Structure | null): Occupancy => {
  if (structure === null) return null;
  if (structure.kind === 'building') {
    return { kind: 'building', owner: structure.owner, cardId: structure.cardId, tenants: structure.tenants };
  }
  return { kind: structure.kind, owner: structure.owner };
};

/** その時点の街を判定用の占有にする。 */
export const cityModel = (state: GameState): Occupancy[] => state.city.map(occupancyOf);

/** 区画が川なら橋、そうでなければ道。 */
export const roadKindAt = (state: GameState, cell: Cell): 'road' | 'bridge' =>
  state.board.terrain[cell] === 'river' ? 'bridge' : 'road';

const hillSurcharge = (state: GameState, cell: Cell): number =>
  state.board.terrain[cell] === 'hill' ? state.config.data.constants.hillSurcharge : 0;

/** 道・橋の費用(3.4.1、3.4.2、3.2.3、8.3.2)。 */
export const roadCost = (state: GameState, cell: Cell): number => {
  const { constants } = state.config.data;
  const base = roadKindAt(state, cell) === 'bridge' ? constants.bridgeCost : constants.roadCost;
  return base + hillSurcharge(state, cell);
};

/** 建物の費用(3.5.2、3.2.3、8.3.2)。 */
export const buildingCost = (state: GameState, cardId: string, cell: Cell): number =>
  cardDefOf(state, cardId).cost + hillSurcharge(state, cell);

/** 図面の項目を区画 cell で実行するときの費用。 */
export const itemCost = (state: GameState, item: SiteItem, cell: Cell): number =>
  item.kind === 'road' ? roadCost(state, cell) : buildingCost(state, item.cardId, cell);

/**
 * つながりの決まり(7.2、7.3)。駅に隣接するか、駅までつながった道に隣接する。
 * 道と橋は駅までつながっているときにしか置けず、撤去されない(3.4.4、7.4)ので、
 * 街と重ね図にある道と橋はすべて駅までつながっている。
 */
export const isConnectedSite = (state: GameState, model: readonly Occupancy[], cell: Cell): boolean =>
  neighbors(cell, state.board.size).some((n) => {
    if (state.board.terrain[n] === 'station') return true;
    const occ = model[n];
    return occ !== null && occ !== undefined && occ.kind !== 'building';
  });

/** 道を置けるか(6.2.2、7.2)。置けなければ理由を返す。 */
export const roadFailure = (state: GameState, model: readonly Occupancy[], cell: Cell): PlaceFailure | null => {
  const terrain = state.board.terrain[cell];
  if (terrain === 'station' || terrain === 'monument') return 'terrain';
  if (model[cell] !== null) return 'occupied';
  if (!isConnectedSite(state, model, cell)) {
    // roadsConnectThroughBuildings: 道は建物に隣接する区画にも敷ける(建物の先へ道を伸ばせる)。
    const throughBuilding =
      state.config.data.constants.roadsConnectThroughBuildings &&
      neighbors(cell, state.board.size).some((n) => model[n]?.kind === 'building');
    if (!throughBuilding) return 'disconnected';
  }
  return null;
};

/** 建物を置けるか(6.3.2、7.3、3.5.5)。置けなければ理由を返す。 */
export const buildingFailure = (
  state: GameState,
  model: readonly Occupancy[],
  cardId: string,
  cell: Cell,
): PlaceFailure | null => {
  const terrain = state.board.terrain[cell];
  if (terrain === 'station' || terrain === 'monument' || terrain === 'river') return 'terrain';
  if (
    state.config.data.constants.noBuildingsNextToStation &&
    neighbors(cell, state.board.size).some((n) => state.board.terrain[n] === 'station')
  ) {
    return 'near_station';
  }
  if (model[cell] !== null) return 'occupied';
  if (!isConnectedSite(state, model, cell)) return 'disconnected';
  if (!meetsPlacement(cardDefOf(state, cardId).placement, { state, model, cell })) return 'placement';
  return null;
};

export const itemFailure = (
  state: GameState,
  model: readonly Occupancy[],
  item: SiteItem | DraftItem,
  cell: Cell,
): PlaceFailure | null =>
  'kind' in item && item.kind === 'road'
    ? roadFailure(state, model, cell)
    : buildingFailure(state, model, item.cardId, cell);

/** 重ね図の項目ごとの結果(2.4)。 */
export type OverlayEntry = {
  readonly itemId: string;
  /** 図面の列の項目か、設計中の建物か。 */
  readonly source: 'plan' | 'draft';
  /** 指定した区画。公募の項目では null。 */
  readonly cell: Cell | null;
  readonly applied: boolean;
  /** 飛ばした理由。contract は公募を得られないこと(既に得られている、条件を満たさない)。 */
  readonly reason: PlaceFailure | 'contract' | null;
};

/** 公募をその街で得られるか(6.4.2、8.4.1)。まだ誰も得ておらず、条件を満たす。 */
export const canGainContract = (state: GameState, model: readonly Occupancy[], seat: number, key: string): boolean =>
  state.contractOwners[key] === undefined && evaluateContractKey(state, model, seat, key).ok;

/**
 * 重ね図(2.4)。街に図面の列を先頭から重ね、その後ろに設計中の建物を描き始めた順に重ねる。
 * 条件を満たさない項目は飛ばす。費用は考えない。
 */
export const computeOverlay = (state: GameState, seat: number): { model: Occupancy[]; entries: OverlayEntry[] } => {
  const player = state.players[seat];
  if (player === undefined) throw new Error(`席がない: ${seat}`);
  const model = cityModel(state);
  const entries: OverlayEntry[] = [];
  const apply = (item: PlanItem | DraftItem, source: 'plan' | 'draft') => {
    if ('kind' in item && item.kind === 'contract') {
      // 公募の項目は街を変えない。重ねる時点の重ね図で得られるかだけを判定する(2.4)。
      const applied = canGainContract(state, model, seat, item.key);
      entries.push({ itemId: item.id, source, cell: null, applied, reason: applied ? null : 'contract' });
      return;
    }
    const reason = itemFailure(state, model, item, item.cell);
    if (reason === null) {
      model[item.cell] =
        'kind' in item && item.kind === 'road'
          ? { kind: roadKindAt(state, item.cell), owner: seat }
          : { kind: 'building', owner: seat, cardId: item.cardId, tenants: [] };
    }
    entries.push({ itemId: item.id, source, cell: item.cell, applied: reason === null, reason });
  };
  for (const item of player.plan) apply(item, 'plan');
  for (const draft of player.drafts) apply(draft, 'draft');
  return { model, entries };
};

/** 着工で項目を実行しようとしたときの判定(8.3、8.5、8.5.1)。 */
export type ActionAnalysis = {
  readonly causes: ConflictCause[];
  readonly cost: number;
};

export const analyzeAction = (state: GameState, seat: number, item: SiteItem): ActionAnalysis => {
  const player = state.players[seat];
  if (player === undefined) throw new Error(`席がない: ${seat}`);
  const causes: ConflictCause[] = [];
  const occupant = state.city[item.cell] ?? null;
  if (occupant !== null) {
    if (occupant.kind === 'building') causes.push(occupant.owner === seat ? 'own_building' : 'opponent_building');
    else causes.push('road');
  }
  // 8.5.1: 区画に建物や道があるときは、空いているものとして、つながりと立地条件も調べる。
  const model = cityModel(state);
  model[item.cell] = null;
  const failure = itemFailure(state, model, item, item.cell);
  if (failure === 'terrain' || failure === 'near_station') {
    throw new Error(`図面の項目 ${item.id} の区画の地形が不正である`);
  }
  if (failure === 'disconnected') causes.push('disconnected');
  if (failure === 'placement') causes.push('placement');
  const cost = itemCost(state, item, item.cell);
  if (player.money < cost) causes.push('unaffordable');
  return { causes, cost };
};

/** 設計変更で指定できる区画(8.6.2、8.6.3)。 */
export const redesignCells = (state: GameState, seat: number, item: SiteItem): Cell[] => {
  const player = state.players[seat];
  if (player === undefined) throw new Error(`席がない: ${seat}`);
  const model = cityModel(state);
  const surcharge = state.config.data.constants.redesignSurcharge;
  const result: Cell[] = [];
  const maxDistance = state.config.data.constants.redesignMaxDistance;
  for (let cell = 0; cell < model.length; cell += 1) {
    if (maxDistance > 0 && distance(cell, item.cell, state.board.size) > maxDistance) continue;
    if (itemFailure(state, model, item, cell) !== null) continue;
    if (player.money < surcharge + itemCost(state, item, cell)) continue;
    result.push(cell);
  }
  return result;
};

/** 立ち退き料(8.7.2)。丘の割増は含めない。 */
export const evictionFee = (state: GameState, cardId: string): number =>
  cardDefOf(state, cardId).cost + state.config.data.constants.evictionPremium;

/** 衝突で選べる手段(8.5、8.5.1、8.6.3、8.7.4)。 */
export type ConflictMeans = {
  readonly redesign: Cell[];
  readonly evict: boolean;
};

export const conflictMeans = (state: GameState, seat: number, item: SiteItem, analysis: ActionAnalysis): ConflictMeans => {
  const player = state.players[seat];
  if (player === undefined) throw new Error(`席がない: ${seat}`);
  const { causes } = analysis;
  const redesignAllowed = !causes.includes('unaffordable');
  const redesign = redesignAllowed ? redesignCells(state, seat, item) : [];
  let evict = false;
  const roadMayEvict = !state.config.data.constants.evictOnlyForBuildings;
  if (causes.length === 1 && causes[0] === 'opponent_building' && (item.kind === 'building' || roadMayEvict)) {
    const occupant = state.city[item.cell];
    if (occupant?.kind === 'building') {
      const protectedByTenants = state.config.data.constants.evictOnlyEmpty && occupant.tenants.length > 0;
      evict = !protectedByTenants && player.money >= evictionFee(state, occupant.cardId) + analysis.cost;
    }
  }
  return { redesign, evict };
};

/** 入居者と建物の組(9.1)。募集の順、区画の順に並べる。 */
export const intakePairsFor = (
  state: GameState,
  seat: number,
  tenantIds: readonly string[] = state.recruit,
): { tenantId: string; cell: Cell }[] => {
  const model = cityModel(state);
  const result: { tenantId: string; cell: Cell }[] = [];
  const vacancies: Cell[] = [];
  state.city.forEach((s, cell) => {
    if (s?.kind !== 'building' || s.owner !== seat) return;
    const capacity = cardDefOf(state, s.cardId).capacity;
    if (capacity !== null && s.tenants.length < capacity.count) vacancies.push(cell);
  });
  for (const tenantId of tenantIds) {
    const tenant = tenantDefOf(state, tenantId);
    for (const cell of vacancies) {
      const s = state.city[cell];
      if (s?.kind !== 'building') continue;
      const capacity = cardDefOf(state, s.cardId).capacity;
      if (capacity?.tenantType !== tenant.tenantType) continue;
      if (!meetsPreference(tenant.preference, { state, model, cell })) continue;
      result.push({ tenantId, cell });
    }
  }
  return result;
};
