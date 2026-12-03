// 選択肢の名前と内容が分かる日本語の文である。
import { cellName, parseCell } from './cells';
import { contractDefOf } from './contracts';
import { analyzeAction, buildingCost, cardDefOf, evictionFee, itemCost, roadCost, roadKindAt, tenantDefOf } from './rules';
import type { Cell, GameState, Option, SiteItem } from './types';

const idOf = (option: Option | string): string => (typeof option === 'string' ? option : option.id);

const cardText = (state: GameState, cardId: string): string => `${cardDefOf(state, cardId).name}(${cardId})`;

const itemText = (state: GameState, seat: number, itemId: string): string => {
  const player = state.players[seat];
  const size = state.board.size;
  const planItem = player?.plan.find((p) => p.id === itemId);
  if (planItem !== undefined) {
    switch (planItem.kind) {
      case 'road':
        return `${itemId}(${cellName(planItem.cell, size)} の${roadKindAt(state, planItem.cell) === 'bridge' ? '橋' : '道'})`;
      case 'building':
        return `${itemId}(${cardText(state, planItem.cardId)}、${cellName(planItem.cell, size)})`;
      case 'contract':
        return `${itemId}(公募「${contractDefOf(state, planItem.key).name}」)`;
    }
  }
  const draft = player?.drafts.find((d) => d.id === itemId);
  if (draft !== undefined) {
    const actions = cardDefOf(state, draft.cardId).actions;
    return `${itemId}(${cardText(state, draft.cardId)}、${cellName(draft.cell, size)}、進み ${draft.progress}/${actions})`;
  }
  return itemId;
};

/** 着工で処理中の、区画を指定する項目。 */
const currentSiteItem = (state: GameState): SiteItem | undefined => {
  const seat = state.pending?.player;
  const item = seat === undefined ? undefined : state.players[seat]?.plan[0];
  return item?.kind === 'contract' ? undefined : item;
};

const whatAt = (state: GameState, item: SiteItem, cell: Cell): string =>
  item.kind === 'road'
    ? `${cellName(cell, state.board.size)} に${roadKindAt(state, cell) === 'bridge' ? '橋' : '道'}を敷く`
    : `${cardText(state, item.cardId)}を ${cellName(cell, state.board.size)} に建てる`;

export const labelOf = (state: GameState, option: Option | string): string => {
  const id = idOf(option);
  const size = state.board.size;
  const seat = state.pending?.player ?? -1;
  const [verb, a, b] = id.split(':');
  const cellOf = (name: string | undefined): Cell => parseCell(name ?? '', size) ?? -1;
  switch (verb) {
    case 'road': {
      const cell = cellOf(a);
      const kind = roadKindAt(state, cell) === 'bridge' ? '橋' : '道';
      return `${a} に${kind}を描く(行動力1、着工時の費用 ${roadCost(state, cell)})`;
    }
    case 'draw': {
      const cardId = a ?? '';
      const def = cardDefOf(state, cardId);
      return `${cardText(state, cardId)}を ${b} に描き始める(行動力1、行動数 ${def.actions}、着工時の費用 ${buildingCost(state, cardId, cellOf(b))})`;
    }
    case 'work':
      return `${itemText(state, seat, a ?? '')}の設計を進める(行動力1)`;
    case 'contract': {
      const def = contractDefOf(state, a ?? '');
      return `公募「${def.name}」に応じる(行動力1、条件: ${def.text})`;
    }
    case 'swap':
      return `手札の${cardText(state, a ?? '')}を除き、山札から1枚引く(行動力${state.config.data.constants.swapActionCost}。除いたカードは戻らない)`;
    case 'buy':
      return `資金 ${state.config.data.constants.extraActionCost} を払って行動力を1増やす(1ラウンドに1回)`;
    case 'declare':
      return `着工を宣言する(行動力${state.config.data.constants.declareActionCost})`;
    case 'cancel':
      return `${itemText(state, seat, a ?? '')}を取り消す(行動力は戻らない)`;
    case 'done':
      return '設計を終える';
    case 'exec': {
      const item = currentSiteItem(state);
      return item === undefined ? '実行する' : `${item.id} を実行する: ${whatAt(state, item, item.cell)}(費用 ${itemCost(state, item, item.cell)})`;
    }
    case 'withdraw': {
      const item = currentSiteItem(state);
      return item === undefined ? '撤回する' : `${item.id} を撤回する(費用を払わない)`;
    }
    case 'redesign': {
      const item = currentSiteItem(state);
      const cell = cellOf(a);
      if (item === undefined) return `${a} に設計変更する`;
      const surcharge = state.config.data.constants.redesignSurcharge;
      return `設計変更: ${whatAt(state, item, cell)}(費用 ${itemCost(state, item, cell)} + 追加 ${surcharge})`;
    }
    case 'evict': {
      const item = currentSiteItem(state);
      const occupant = item === undefined ? null : state.city[item.cell];
      if (item === undefined || occupant?.kind !== 'building') return '立ち退かせる';
      const cost = analyzeAction(state, seat, item).cost;
      return `立ち退き: ${cardText(state, occupant.cardId)}を撤去して${whatAt(state, item, item.cell)}(立ち退き料 ${evictionFee(state, occupant.cardId)} を席${occupant.owner}へ、費用 ${cost})`;
    }
    case 'take': {
      const tenant = tenantDefOf(state, a ?? '');
      const s = state.city[cellOf(b)];
      const building = s?.kind === 'building' ? cardDefOf(state, s.cardId).name : '建物';
      return `${tenant.name}(${a}、家賃 ${tenant.rent})を ${b} の${building}に迎える`;
    }
    case 'stop':
      return '入居を終える';
    case 'pass':
      return 'パスする';
    default:
      return id;
  }
};
