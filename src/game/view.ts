// 席ごとに見せてよい情報(rules.md 12章)である。
import type { Board, Cell, DraftItem, GameEvent, PendingKind, Phase, PlanItem, Structure } from './types';
import type { GameState } from './types';

export type PublicPlayer = {
  seat: number;
  money: number;
  handCount: number;
  planCount: number;
  draftCount: number;
  contracts: string[];
  /** 着工の宣言。設計フェイズの間は本人以外には null(12.2)。 */
  declared: boolean | null;
};

export type PrivateInfo = {
  seat: number;
  hand: string[];
  plan: PlanItem[];
  drafts: DraftItem[];
  ap: number;
  declared: boolean;
};

export type PlayerView = {
  /** 見る席。-1 は公開情報だけ。 */
  viewer: number;
  round: number;
  phase: Phase;
  board: Board;
  city: (Structure | null)[];
  history: GameState['history'];
  players: PublicPlayer[];
  order: number[];
  recruit: string[];
  preview: string[];
  openContracts: string[];
  contractOwners: Record<string, number>;
  cardDeckCount: number;
  tenantDeckCount: number;
  hiddenContractCount: number;
  departedCount: number;
  /** 選択待ち。選択肢は本人にだけ見せる。 */
  pending: { player: number; kind: PendingKind; options: string[] | null } | null;
  self: PrivateInfo | null;
  events: GameEvent[];
};

const copy = <T>(value: T): T => structuredClone(value);

export const viewFor = (state: GameState, seat: number): PlayerView => {
  const designing = state.phase === 'design';
  const players = state.players.map((p): PublicPlayer => {
    // decisions.md I-001: 設計フェイズの間、他の席の数はフェイズ開始時の値を見せる。
    const snapshot = state.designSnapshot[p.seat];
    const useSnapshot = designing && p.seat !== seat && snapshot !== undefined;
    return {
      seat: p.seat,
      money: p.money,
      handCount: useSnapshot ? snapshot.handCount : p.hand.length,
      planCount: useSnapshot ? snapshot.planCount : p.plan.length,
      draftCount: useSnapshot ? snapshot.draftCount : p.drafts.length,
      contracts: [...p.contracts],
      declared: designing && p.seat !== seat ? null : p.declared,
    };
  });
  const me = state.players[seat];
  const pending = state.pending;
  return {
    viewer: seat,
    round: state.round,
    phase: state.phase,
    board: copy(state.board),
    city: copy(state.city),
    history: copy(state.history),
    players,
    order: [...state.order],
    recruit: [...state.recruit],
    preview: [...state.preview],
    openContracts: [...state.openContracts],
    contractOwners: { ...state.contractOwners },
    // 手札の入れ替え(6.8): 設計フェイズの間は、フェイズ開始時の山札の枚数を見せる(他の席の入れ替えを明かさない)。
    cardDeckCount: designing && state.designDeckCount !== undefined ? state.designDeckCount : state.cardDeck.length,
    tenantDeckCount: state.tenantDeck.length,
    hiddenContractCount: state.contractDeck.length,
    departedCount: state.departed.length,
    pending:
      pending === null
        ? null
        : { player: pending.player, kind: pending.kind, options: pending.player === seat ? [...pending.options] : null },
    self:
      me === undefined
        ? null
        : {
            seat,
            hand: [...me.hand],
            plan: copy(me.plan),
            drafts: copy(me.drafts),
            ap: me.ap,
            declared: me.declared,
          },
    events: state.events.filter((e) => e.visibleTo === 'all' || e.visibleTo === seat).map(copy),
  };
};

/** 型の再輸出(画面とコマンド用)。 */
export type { Cell };
