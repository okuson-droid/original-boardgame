// 画面とコマンドが使う派生値である。判定は rules.ts に任せる。
import { contractDefOf, evaluateContractKey } from './contracts';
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

/** 公開中の公募の状況。 */
export type ContractStatus = {
  readonly key: string;
  readonly name: string;
  readonly text: string;
  /** 得た席。まだ誰も得ていなければ null。 */
  readonly owner: number | null;
  /** 重ね図で条件を満たすか。 */
  readonly satisfied: boolean;
  /** いまの数と必要な数。 */
  readonly detail: string;
  /** 満たさない場合に足りないものの文。満たすなら null。 */
  readonly missing: string | null;
};

/** 公開中の各公募について、誰かが得たか、重ね図で条件を満たすか、満たさない場合は何が足りないか(6.4.2)。 */
export const contractStatus = (state: GameState, seat: number): ContractStatus[] => {
  const { model } = computeOverlay(state, seat);
  return state.openContracts.map((key) => {
    const def = contractDefOf(state, key);
    const evaluation = evaluateContractKey(state, model, seat, key);
    return {
      key,
      name: def.name,
      text: def.text,
      owner: state.contractOwners[key] ?? null,
      satisfied: evaluation.ok,
      detail: evaluation.detail,
      missing: evaluation.ok ? null : `足りない: ${evaluation.detail}`,
    };
  });
};
