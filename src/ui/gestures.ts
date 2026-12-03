// 合法手の種類と所作の対応表である(ui_design.md 3.4)。targetOf の戻り値だけを見て決める。
import { cellName, targetOf, type GameState } from '../game';

/** 持ち上げられる物。 */
export type Lift = { readonly type: 'card'; readonly id: string } | { readonly type: 'tenant'; readonly id: string };

export type Gesture =
  /** 何も持ち上げずに区画を押す(道・設計変更)。 */
  | { readonly kind: 'cell'; readonly option: string; readonly cell: number }
  /** 持ち上げてから区画を押す(建物を描く・入居者を迎える)。 */
  | { readonly kind: 'place'; readonly option: string; readonly lift: Lift; readonly cell: number }
  /** 図面・設計中の項目のボタン(設計を進める・取り消す)。 */
  | { readonly kind: 'item'; readonly option: string; readonly itemId: string }
  /** 手札のカードのボタン(手札の入れ替え)。 */
  | { readonly kind: 'swap'; readonly option: string; readonly cardId: string }
  /** 公募の札。 */
  | { readonly kind: 'contract'; readonly option: string; readonly key: string }
  /** 帯のボタン。 */
  | { readonly kind: 'button'; readonly option: string; readonly name: string };

/** 選択肢の所作。所作のない選択肢は null(安全網の一覧に出す。受け入れ検査では0件であること)。 */
export const gestureOf = (state: GameState, option: string): Gesture | null => {
  const t = targetOf(state, option);
  if (t === null) return null;
  switch (t.type) {
    case 'cell':
      return { kind: 'cell', option, cell: t.cell };
    case 'card':
      return { kind: 'place', option, lift: { type: 'card', id: t.cardId }, cell: t.cell };
    case 'tenant':
      return { kind: 'place', option, lift: { type: 'tenant', id: t.tenantId }, cell: t.cell };
    case 'item':
      return { kind: 'item', option, itemId: t.itemId };
    case 'hand':
      return { kind: 'swap', option, cardId: t.cardId };
    case 'contract':
      return { kind: 'contract', option, key: t.key };
    case 'button':
      return { kind: 'button', option, name: t.name };
  }
};

export const liftKey = (lift: Lift): string => `lift:${lift.type}:${lift.id}`;

export const sameLift = (a: Lift | null, b: Lift | null): boolean => a?.type === b?.type && a?.id === b?.id;

/** いま持ち上げている物(なければ null)で、区画を押したときの手。持ち上げで一意に決まる。 */
export const optionAtCell = (state: GameState, options: readonly string[], lift: Lift | null, cell: number): string | null => {
  for (const option of options) {
    const g = gestureOf(state, option);
    if (g === null) continue;
    if (lift === null && g.kind === 'cell' && g.cell === cell) return option;
    if (lift !== null && g.kind === 'place' && sameLift(g.lift, lift) && g.cell === cell) return option;
  }
  return null;
};

/** 持ち上げに応じて光らせる区画。 */
export const activeCells = (state: GameState, options: readonly string[], lift: Lift | null): Set<number> => {
  const cells = new Set<number>();
  for (const option of options) {
    const g = gestureOf(state, option);
    if (g === null) continue;
    if (lift === null && g.kind === 'cell') cells.add(g.cell);
    if (lift !== null && g.kind === 'place' && sameLift(g.lift, lift)) cells.add(g.cell);
  }
  return cells;
};

/** 持ち上げられる物の一覧(持ち上げると光る区画がある物)。 */
export const liftables = (state: GameState, options: readonly string[]): Lift[] => {
  const seen = new Map<string, Lift>();
  for (const option of options) {
    const g = gestureOf(state, option);
    if (g?.kind === 'place') seen.set(liftKey(g.lift), g.lift);
  }
  return [...seen.values()];
};

export const cellLabel = (state: GameState, cell: number): string => cellName(cell, state.board.size);
