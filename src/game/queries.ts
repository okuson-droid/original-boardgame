// 画面とコマンドが使う派生値である。判定は rules.ts に任せる。
import { contractDefOf, evaluateContractKey } from './contracts';
import { neighbors, parseCell } from './cells';
import { buildingFailure, cardDefOf, cityModel, computeOverlay, intakePairsFor, itemCost, roadFailure, type OverlayEntry } from './rules';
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

/** その入居者を、いまの街で自分の空きのどこに迎えられるか(9.1。予告の入居者の見積もりにも使う)。 */
export const fitCells = (state: GameState, seat: number, tenantId: string): Cell[] =>
  intakePairsFor(state, seat, [tenantId]).map((p) => p.cell);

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
  /** いまの街で条件を満たしている他の席(公開情報から分かる)。 */
  readonly othersSatisfying: number[];
};

/** 公開中の各公募について、誰かが得たか、重ね図で条件を満たすか、満たさない場合は何が足りないか(6.4.2)。 */
export const contractStatus = (state: GameState, seat: number): ContractStatus[] => {
  const { model } = computeOverlay(state, seat);
  const city = cityModel(state);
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
      othersSatisfying: state.players
        .filter((p) => p.seat !== seat && evaluateContractKey(state, city, p.seat, key).ok)
        .map((p) => p.seat),
    };
  });
};

/** 取り返しのつかない損の注意。画面とコマンドが共用する。 */
export type PitfallCode =
  | 'unused_ap'
  | 'skipped_items'
  | 'over_budget'
  | 'final_no_declare'
  | 'undeclared_plan'
  | 'unfinishable_draft'
  | 'station_blocked';

export type Pitfall = { readonly code: PitfallCode; readonly message: string };

const isFinalRound = (state: GameState): boolean => state.round >= state.config.data.constants.rounds;

/** 図面の列の費用の合計(公募は0)。区画は描いたときのものである。 */
export const planCost = (state: GameState, seat: number): number =>
  (state.players[seat]?.plan ?? []).reduce((sum, item) => (item.kind === 'contract' ? sum : sum + itemCost(state, item, item.cell)), 0);

/** 設計フェイズの局面に常にある注意(着工を宣言しているときの衝突と資金不足)。 */
export const standingPitfalls = (state: GameState, seat: number): Pitfall[] => {
  const player = state.players[seat];
  if (player === undefined || state.phase !== 'design' || !player.declared) return [];
  const result: Pitfall[] = [];
  const skipped = computeOverlay(state, seat).entries.filter((e) => e.source === 'plan' && !e.applied);
  if (skipped.length > 0) {
    result.push({
      code: 'skipped_items',
      message: `着工を宣言しているが、重ね図で飛ばされる行動がある(${skipped.map((e) => e.itemId).join('、')})。着工で衝突になる`,
    });
  }
  const cost = planCost(state, seat);
  if (cost > player.money) {
    result.push({ code: 'over_budget', message: `着工を宣言しているが、図面の費用の合計 ${cost} が資金 ${player.money} を超える` });
  }
  return result;
};

/** その選択肢を選ぶ前の注意。 */
export const optionPitfalls = (state: GameState, seat: number, optionId: string): Pitfall[] => {
  const player = state.players[seat];
  if (player === undefined || state.pending?.kind !== 'design' || state.pending.player !== seat) return [];
  const [verb, a, b] = optionId.split(':');
  const result: Pitfall[] = [];
  const declareCost = state.config.data.constants.declareActionCost;
  if (verb === 'done') {
    if (player.ap > 0) result.push({ code: 'unused_ap', message: `行動力が ${player.ap} 残っている。使い残しは失われる(5.1.2)` });
    if (isFinalRound(state) && !player.declared && (player.plan.length > 0 || player.drafts.length > 0)) {
      result.push({ code: 'final_no_declare', message: '最終ラウンドに着工を宣言していない。図面と設計中の建物は得点にならない(11.1)' });
    } else if (!isFinalRound(state) && !player.declared && player.plan.length > 0) {
      result.push({
        code: 'undeclared_plan',
        message: `図面に ${player.plan.length} 件あるが、着工を宣言していない。図面は次のラウンドへ持ち越し、それまで区画は押さえられない`,
      });
    }
  }
  if (verb === 'work' && isFinalRound(state)) {
    const draft = player.drafts.find((d) => d.id === a);
    if (draft !== undefined) {
      const remaining = cardDefOf(state, draft.cardId).actions - draft.progress;
      const usable = player.ap - (player.declared ? 0 : declareCost);
      if (remaining > usable) {
        result.push({
          code: 'unfinishable_draft',
          message: `最終ラウンドで、${draft.id} は払い終えられない(残り ${remaining}、着工の宣言を除いて使える行動力 ${Math.max(0, usable)})`,
        });
      }
    }
  }
  if (verb === 'draw' && b !== undefined) {
    const size = state.board.size;
    const cellIndex = parseCell(b, size);
    const { model } = computeOverlay(state, seat);
    for (const station of state.board.stations) {
      const around = neighbors(station, size);
      if (cellIndex === null || !around.includes(cellIndex)) continue;
      const hasRoad = around.some((n) => model[n]?.kind === 'road' || model[n]?.kind === 'bridge');
      const open = around.filter((n) => roadFailure(state, model, n) === null);
      if (!hasRoad && open.length === 1 && open[0] === cellIndex) {
        result.push({ code: 'station_blocked', message: `駅に隣接する最後の空き区画 ${b} に建物を描こうとしている。その駅から道を伸ばせなくなる` });
      }
    }
  }
  return result;
};

