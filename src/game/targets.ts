// 選択肢が盤面のどの要素に当たるかを返す。画面で、押した要素から選択肢を引くのに使う。
import { parseCell } from './cells';
import type { Cell, GameState, Option } from './types';

export type ButtonName = 'declare' | 'done' | 'exec' | 'withdraw' | 'evict' | 'stop' | 'pass' | 'buy';

export type Target =
  | { readonly type: 'cell'; readonly cell: Cell }
  | { readonly type: 'card'; readonly cardId: string; readonly cell: Cell }
  | { readonly type: 'item'; readonly itemId: string }
  /** 手札のカードそのもの(手札の入れ替え)。 */
  | { readonly type: 'hand'; readonly cardId: string }
  | { readonly type: 'tenant'; readonly tenantId: string; readonly cell: Cell }
  | { readonly type: 'contract'; readonly key: string }
  | { readonly type: 'button'; readonly name: ButtonName };

const BUTTONS: readonly string[] = ['declare', 'done', 'exec', 'withdraw', 'evict', 'stop', 'pass', 'buy'];

const idOf = (option: Option | string): string => (typeof option === 'string' ? option : option.id);

/** 選択肢の対象。書式の分からない ID には null を返す。 */
export const targetOf = (state: GameState, option: Option | string): Target | null => {
  const id = idOf(option);
  const size = state.board.size;
  const [verb, a, b] = id.split(':');
  if (verb !== undefined && BUTTONS.includes(verb) && a === undefined) {
    return { type: 'button', name: verb as ButtonName };
  }
  switch (verb) {
    case 'road':
    case 'redesign': {
      const cell = parseCell(a ?? '', size);
      return cell === null ? null : { type: 'cell', cell };
    }
    case 'draw': {
      const cell = parseCell(b ?? '', size);
      return a === undefined || cell === null ? null : { type: 'card', cardId: a, cell };
    }
    case 'swap':
      return a === undefined ? null : { type: 'hand', cardId: a };
    case 'work':
    case 'cancel':
      return a === undefined ? null : { type: 'item', itemId: a };
    case 'contract':
      return a === undefined ? null : { type: 'contract', key: a };
    case 'take': {
      const cell = parseCell(b ?? '', size);
      return a === undefined || cell === null ? null : { type: 'tenant', tenantId: a, cell };
    }
    default:
      return null;
  }
};

/** 対象から選択肢の ID を作る。targetOf の逆である。 */
export const optionIdOf = (state: GameState, target: Target): string[] => {
  const pending = state.pending;
  if (pending === null) return [];
  return pending.options.filter((id) => {
    const t = targetOf(state, id);
    return t !== null && JSON.stringify(t) === JSON.stringify(target);
  });
};
