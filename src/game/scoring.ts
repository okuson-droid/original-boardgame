// 得点の計算(rules.md 11章)である。
import { neighbors } from './cells';
import { hasTrait } from './conditions';
import { cardDefOf, cityModel } from './rules';
import type { GameState, ScoreBreakdown } from './types';

type Unranked = Omit<ScoreBreakdown, 'rank'>;

const scoreOf = (state: GameState, seat: number): Unranked => {
  const { constants } = state.config.data;
  const player = state.players[seat];
  if (player === undefined) throw new Error(`席がない: ${seat}`);
  const model = cityModel(state);
  let buildings = 0;
  let houseBonus = 0;
  let roads = 0;
  state.city.forEach((s, cell) => {
    if (s === null || s.owner !== seat) return;
    if (s.kind === 'building') {
      // 11.2: 入居者のいる建物と、公共の建物はカードの得点を得る。
      const def = cardDefOf(state, s.cardId);
      if (def.category === 'public' || s.tenants.length > 0) buildings += def.points;
      // 11.3: 入居者のいる住宅の補正。持ち主を問わずに数え、補正後の得点は0を下回らない。
      if (def.category === 'house' && s.tenants.length > 0) {
        const around = neighbors(cell, state.board.size);
        const adjust =
          around.filter((n) => hasTrait(state, model, n, 'green')).length +
          around.filter((n) => state.board.terrain[n] === 'monument').length +
          (state.board.terrain[cell] === 'hill' ? 1 : 0) -
          around.filter((n) => hasTrait(state, model, n, 'pollution')).length;
        houseBonus += Math.max(0, def.points + adjust) - def.points;
      }
      return;
    }
    // 11.4: 自分が敷いた道と橋の1つごとに、隣接する建物1つにつき1点(R-020: 道・橋・駅は数えない)。
    const ownOnly = constants.roadPointsOwnBuildingsOnly;
    const adjacent = neighbors(cell, state.board.size).filter((n) => {
      const b = state.city[n];
      return b?.kind === 'building' && (!ownOnly || b.owner === seat);
    }).length;
    const cap = constants.roadPointsMaxPerRoad;
    roads += cap > 0 ? Math.min(cap, adjacent) : adjacent;
  });
  // 11.5 公募。
  const contracts = player.contracts.length * constants.contractPoints;
  // 11.6 資金。
  const rawMoney = Math.floor(player.money / constants.moneyPerPoint);
  const money = constants.moneyPointsMax > 0 ? Math.min(constants.moneyPointsMax, rawMoney) : rawMoney;
  return { seat, buildings, houseBonus, roads, contracts, money, total: buildings + houseBonus + roads + contracts + money };
};

/** 全席の得点の内訳と順位(11.7: 合計 → 資金 → 受付順)。 */
export const scoreAll = (state: GameState): ScoreBreakdown[] => {
  const scores = state.players.map((p) => scoreOf(state, p.seat));
  const ranked = [...scores].sort((a, b) => {
    if (a.total !== b.total) return b.total - a.total;
    const moneyA = state.players[a.seat]?.money ?? 0;
    const moneyB = state.players[b.seat]?.money ?? 0;
    if (moneyA !== moneyB) return moneyB - moneyA;
    return state.order.indexOf(a.seat) - state.order.indexOf(b.seat);
  });
  return scores.map((s) => ({ ...s, rank: ranked.findIndex((r) => r.seat === s.seat) + 1 }));
};

/** 終了時の得点(11章)。席の順に並べる。 */
export const finalScores = (state: GameState): ScoreBreakdown[] => {
  if (state.phase !== 'over') throw new Error('対局が終わっていない');
  return scoreAll(state);
};
