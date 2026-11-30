// 選べない理由の文である。表示専用であり、合法手の判定には使わない。
import { cellName } from './cells';
import { buildingFailure, cardDefOf, cityModel, computeOverlay, roadFailure, tenantDefOf, type PlaceFailure } from './rules';
import { optionIdOf, type Target } from './targets';
import type { GameState } from './types';

const FAILURE_TEXT: Readonly<Record<PlaceFailure, string>> = {
  occupied: 'その区画にはすでに物がある',
  terrain: 'その区画の地形には置けない',
  disconnected: '駅にも、駅までつながった道にも隣接していない',
  placement: 'カードの立地条件を満たさない',
};

/** 対象を選べない理由を返す。選べるなら null。 */
export const explain = (state: GameState, viewer: number, target: Target): string | null => {
  const pending = state.pending;
  if (pending === null) return '対局は終わっている';
  if (pending.player !== viewer) return '自分の手番ではない';
  if (optionIdOf(state, target).length > 0) return null;
  const player = state.players[viewer];
  if (player === undefined) return '席がない';
  const size = state.board.size;

  if (pending.kind === 'design') {
    switch (target.type) {
      case 'cell': {
        if (player.ap < 1) return '行動力が残っていない';
        const { model } = computeOverlay(state, viewer);
        const failure = roadFailure(state, model, target.cell);
        return failure === null ? 'この区画には道を描けない' : `重ね図で、${FAILURE_TEXT[failure]}`;
      }
      case 'card': {
        if (!player.hand.includes(target.cardId)) return 'そのカードは手札にない';
        if (player.ap < 1) return '行動力が残っていない';
        const { model } = computeOverlay(state, viewer);
        const failure = buildingFailure(state, model, target.cardId, target.cell);
        return failure === null ? 'この区画には描けない' : `重ね図で、${FAILURE_TEXT[failure]}`;
      }
      case 'item':
        return player.ap < 1 ? '行動力が残っていない' : 'その項目は選べない';
      case 'button':
        if (target.name === 'declare') return player.declared ? 'このラウンドはもう着工を宣言した' : '行動力が残っていない';
        return '設計フェイズでは選べない';
      default:
        return '設計フェイズでは選べない';
    }
  }

  if (pending.kind === 'conflict' || pending.kind === 'execute') {
    if (target.type === 'cell') {
      if (pending.kind === 'execute') return '実行できる行動は、設計変更できない';
      const item = player.plan[0];
      if (item === undefined) return '処理中の項目がない';
      const model = cityModel(state);
      const failure =
        item.kind === 'road' ? roadFailure(state, model, target.cell) : buildingFailure(state, model, item.cardId, target.cell);
      if (failure !== null) return FAILURE_TEXT[failure];
      return `${cellName(target.cell, size)} では、費用と設計変更の追加費用の合計を払えないか、この衝突では設計変更を選べない`;
    }
    if (target.type === 'button' && target.name === 'evict') {
      return '立ち退きは、区画に相手の建物があることだけが原因で、立ち退き料と費用の合計を払えるときに選べる';
    }
    return 'この場面では選べない';
  }

  // 入居(9.1)。
  if (target.type === 'tenant') {
    if (!state.recruit.includes(target.tenantId)) return 'その入居者は募集にいない';
    const s = state.city[target.cell];
    if (s?.kind !== 'building' || s.owner !== viewer) return 'その区画に自分の建物がない';
    const capacity = cardDefOf(state, s.cardId).capacity;
    if (capacity === null) return '公共の建物は入居者を受け入れない';
    if (capacity.tenantType !== tenantDefOf(state, target.tenantId).tenantType) return '入居者の種類が建物の系統に合わない';
    if (s.tenants.length >= capacity.count) return 'その建物に空きがない';
    return '入居者の好みを満たさない';
  }
  return 'この場面では選べない';
};
