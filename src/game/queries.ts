// 画面とコマンドが使う派生値である。判定は rules.ts に任せる。
import { buildingFailure, computeOverlay, intakePairsFor, roadFailure, type OverlayEntry } from './rules';
import { scoreAll } from './scoring';
import type { Cell, GameState, ScoreBreakdown } from './types';

/** 重ね図(2.4)。項目ごとに、重なったか、飛ばされた理由を返す。 */
export const overlay = (state: GameState, seat: number): OverlayEntry[] => computeOverlay(state, seat).entries;

/** 重ね図で道を敷ける区画(6.2.2)。 */
export const roadCells = (state: GameState, seat: number): Cell[] => {
  const { model } = computeOverlay(state, seat);
  return model.flatMap((_, cell) => (roadFailure(state, model, cell) === null ? [cell] : []));
};

/** 重ね図でそのカードを描ける区画(6.3.2)。 */
export const cardCells = (state: GameState, seat: number, cardId: string): Cell[] => {
  const { model } = computeOverlay(state, seat);
  return model.flatMap((_, cell) => (buildingFailure(state, model, cardId, cell) === null ? [cell] : []));
};

/** いま迎えられる入居者と建物の組(9.1)。 */
export const intakePairs = (state: GameState, seat: number): { tenantId: string; cell: Cell }[] =>
  intakePairsFor(state, seat);

/** いま終わった場合の得点の内訳(11章)。 */
export const scoreNow = (state: GameState, seat: number): ScoreBreakdown => {
  const score = scoreAll(state).find((s) => s.seat === seat);
  if (score === undefined) throw new Error(`席がない: ${seat}`);
  return score;
};
