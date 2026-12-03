// 打ち手(AI)である。シミュレーションと画面が共用する。src/game の純粋関数だけを使い、状態を変更しない。
// 1手先の得点では設計の手を比べられない(得点は建ってから入る)ので、区画と建物の価値を見積もる簡素な評価で選ぶ。
// 打ち手の乱数はシード付きで、取り消しは選ばない。
import type { Category } from '../data';
import type { GameState } from '../game';
import { neighbors, parseCell } from '../game/cells';
import { hasTrait } from '../game/conditions';
import { cardDefOf, computeOverlay, roadCost, tenantDefOf } from '../game/rules';
import { planCost } from '../game/queries';
import { nextInt } from '../game/rng';

/** 打ち手の性格。数値は選択の重みである。 */
export type Profile = {
  readonly name: string;
  /** 系統ごとの好み。 */
  readonly category: Readonly<Record<Category, number>>;
  /** 道の得点と、つながる区画を増やすことの重み。 */
  readonly road: number;
  /** 公募に応じられるなら必ず応じる。 */
  readonly contract: boolean;
  /** 毎ラウンド着工する。false なら、受付順の後ろにいるときは1回見送って前に出る。 */
  readonly declareEvery: boolean;
  /** 衝突で立ち退きを選べるなら選ぶ。 */
  readonly evict: boolean;
  /** 資金を残す度合い(この額を割り込む支払いを避ける)。 */
  readonly reserve: number;
};

const P = (name: string, over: Partial<Profile>): Profile => ({
  name,
  category: { house: 1, shop: 1, factory: 1, public: 1 },
  road: 0.5,
  contract: true,
  declareEvery: true,
  evict: false,
  reserve: 0,
  ...over,
});

export const PROFILES: Readonly<Record<string, Profile>> = {
  balanced: P('balanced', {}),
  housing: P('housing', { category: { house: 1.6, shop: 0.7, factory: 0.5, public: 1.2 } }),
  commerce: P('commerce', { category: { house: 0.7, shop: 1.5, factory: 1.4, public: 0.5 } }),
  roads: P('roads', { road: 1.8 }),
  evictor: P('evictor', { evict: true }),
  patient: P('patient', { declareEvery: false }),
  saver: P('saver', { reserve: 6 }),
};

const sizeOf = (s: GameState) => s.board.size;

/** 建物を区画に置いたときの見積もり(得点・家賃の見込みと、隣との関係)。 */
const buildValue = (s: GameState, seat: number, cardId: string, cell: number, profile: Profile): number => {
  const def = cardDefOf(s, cardId);
  const { model } = computeOverlay(s, seat);
  const around = neighbors(cell, sizeOf(s));
  let v = def.points;
  if (def.capacity !== null) {
    // 入居者が来る見込み: 募集と予告に、種類の合う入居者が何人いるか。
    const pool = [...s.recruit, ...s.preview].filter((t) => tenantDefOf(s, t).tenantType === def.capacity?.tenantType);
    const rent = pool.length === 0 ? 0 : pool.reduce((a, t) => a + tenantDefOf(s, t).rent, 0) / pool.length;
    v += Math.min(def.capacity.count, Math.max(1, pool.length)) * rent * Math.max(1, s.config.data.constants.rounds - s.round) * 0.35;
    if (pool.length === 0) v -= def.points * 0.5;
  }
  if (def.category === 'house') {
    v += around.filter((n) => hasTrait(s, model, n, 'green') || s.board.terrain[n] === 'monument').length;
    v -= around.filter((n) => hasTrait(s, model, n, 'pollution')).length;
    if (s.board.terrain[cell] === 'hill') v += 1;
  }
  if (def.traits.includes('pollution')) {
    v -= around.filter((n) => model[n]?.kind === 'building' && model[n]?.owner === seat && cardDefOf(s, (model[n] as { cardId: string }).cardId).category === 'house').length;
  }
  if (def.traits.includes('green')) {
    // 緑は隣の住宅の補正(+1)と、緑を好む入居者(家族・喫茶店)、邸宅の立地条件に効く。隣の空き区画も将来の住宅の候補として数える。
    v += 1.2 * around.filter((n) => model[n]?.kind === 'building' && cardDefOf(s, (model[n] as { cardId: string }).cardId).category === 'house').length;
    v += 0.5 * around.filter((n) => model[n] === null && (s.board.terrain[n] === 'plain' || s.board.terrain[n] === 'hill')).length;
  }
  if (def.category === 'public') {
    // 公共の建物は入居者なしで得点になり、公園都市・憩いの広場・川辺の公園などの公募にも数える。
    v += 1;
  }
  v += profile.road * 0.5 * around.filter((n) => (model[n]?.kind === 'road' || model[n]?.kind === 'bridge') && model[n]?.owner === seat).length;
  const cost = def.cost + (s.board.terrain[cell] === 'hill' ? s.config.data.constants.hillSurcharge : 0);
  return v * profile.category[def.category] - cost * 0.45;
};

/** 道を敷いたときの見積もり: 新たにつながる空き区画と、隣接する建物の数。 */
const roadValue = (s: GameState, seat: number, cell: number, profile: Profile): number => {
  const { model } = computeOverlay(s, seat);
  const size = sizeOf(s);
  const connected = (c: number) =>
    neighbors(c, size).some((n) => s.board.terrain[n] === 'station' || model[n]?.kind === 'road' || model[n]?.kind === 'bridge');
  const fresh = neighbors(cell, size).filter(
    (n) => model[n] === null && (s.board.terrain[n] === 'plain' || s.board.terrain[n] === 'hill') && !connected(n),
  ).length;
  const buildings = neighbors(cell, size).filter((n) => model[n]?.kind === 'building').length;
  return fresh * 0.9 + buildings * profile.road - roadCost(s, cell) * 0.4;
};

const isFinalRound = (s: GameState) => s.round >= s.config.data.constants.rounds;

const designMove = (s: GameState, seat: number, profile: Profile, rng: { s: number }): string => {
  const player = s.players[seat];
  const options = s.pending?.options ?? [];
  if (player === undefined) return 'done';
  const spend = player.money + s.config.data.constants.baseIncome - planCost(s, seat) - profile.reserve;

  // 資金で行動力を買う: 使い道のない資金が貯まっていて、行動力を使い切ったが、まだ良い手が残っているとき。
  // 得点にならない資金(資金の得点の上限を超えた分)で買う。
  const c = s.config.data.constants;
  const capMoney = c.moneyPointsMax > 0 ? c.moneyPointsMax * c.moneyPerPoint : Number.POSITIVE_INFINITY;
  if (options.includes('buy') && player.ap === 0 && player.money - planCost(s, seat) - c.extraActionCost >= capMoney - 6) {
    // 行動力0では描く手が選択肢に出ないので、手札か設計中の建物があることで代える。
    if (player.hand.length > 0 || player.drafts.length > 0) return 'buy';
  }
  const contract = options.find((o) => o.startsWith('contract:'));
  if (contract !== undefined && profile.contract) return contract;

  // 手札の入れ替え(6.8): ラウンドの最初の手で、手札のどのカードも描けなければ、1枚を入れ替える。
  const swaps = options.filter((o) => o.startsWith('swap:'));
  if (swaps.length > 0 && player.ap === c.actionPointsPerRound && !options.some((o) => o.startsWith('draw:'))) {
    const pick = swaps[nextInt(rng, swaps.length)];
    if (pick !== undefined) return pick;
  }

  const position = s.order.indexOf(seat);
  const wantDeclare =
    profile.declareEvery || isFinalRound(s) || position < s.order.length - 1 || s.round % 2 === 0;
  const hasWork = player.plan.length > 0 || options.some((o) => o.startsWith('draw:') || o.startsWith('road:'));
  if (options.includes('declare') && wantDeclare && hasWork) return 'declare';

  // 設計中の建物を進める(払い終えられるものから)。
  const usable = player.ap - (player.declared ? 0 : 1);
  const drafts = [...player.drafts].sort(
    (a, b) => cardDefOf(s, a.cardId).actions - a.progress - (cardDefOf(s, b.cardId).actions - b.progress),
  );
  for (const d of drafts) {
    const remaining = cardDefOf(s, d.cardId).actions - d.progress;
    if (options.includes(`work:${d.id}`) && (!isFinalRound(s) || remaining <= usable)) return `work:${d.id}`;
  }

  let best: { id: string; value: number } | null = null;
  for (const id of options) {
    if (id.startsWith('draw:')) {
      const [, cardId = '', cellName = ''] = id.split(':');
      const cell = parseCell(cellName, sizeOf(s));
      const def = cardDefOf(s, cardId);
      if (cell === null || def.cost > spend) continue;
      if (isFinalRound(s) && def.actions - 1 > usable - 1) continue;
      const value = buildValue(s, seat, cardId, cell, profile) - (def.actions - 1) * 0.6;
      if (best === null || value > best.value) best = { id, value };
    } else if (id.startsWith('road:')) {
      const cell = parseCell(id.slice(5), sizeOf(s));
      if (cell === null || roadCost(s, cell) > spend) continue;
      const value = roadValue(s, seat, cell, profile);
      if (best === null || value > best.value) best = { id, value };
    }
  }
  // 行動力は持ち越せないので、ひどく損でないかぎり使い切る。同じ価値の手は乱数で選ぶ。
  if (best !== null && best.value > -1.5 + nextInt(rng, 3) * 0.1) return best.id;
  return 'done';
};

const tenantRent = (s: GameState, id: string): number => {
  const tenantId = id.split(':')[1] ?? '';
  return tenantDefOf(s, tenantId).rent;
};

/** その局面で、選択待ちの席が打つ手を選ぶ。 */
export const chooseMove = (s: GameState, profile: Profile, rng: { s: number }): string => {
  const pending = s.pending;
  if (pending === null) throw new Error('選択待ちがない');
  const { kind, options, player } = pending;
  switch (kind) {
    case 'design':
      return designMove(s, player, profile, rng);
    case 'execute':
      return 'exec';
    case 'conflict': {
      if (profile.evict && options.includes('evict')) return 'evict';
      const redesigns = options.filter((o) => o.startsWith('redesign:'));
      if (redesigns.length > 0) return redesigns[nextInt(rng, redesigns.length)] as string;
      return 'withdraw';
    }
    case 'intake':
    case 'fill': {
      const takes = options.filter((o) => o.startsWith('take:'));
      if (takes.length === 0) return kind === 'intake' ? 'stop' : 'pass';
      return takes.reduce((a, b) => (tenantRent(s, b) > tenantRent(s, a) ? b : a));
    }
  }
};

