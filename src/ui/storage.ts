// 進行中の対局の保存である(ブラウザの localStorage)。読み書きに失敗しても遊べるようにする。
import { sessionFromSaved, toSaved, type SavedGame, type Session } from './session';

const KEY = 'bunki-gouryu:game:v2';

type Store = { getItem: (key: string) => string | null; setItem: (key: string, value: string) => void; removeItem: (key: string) => void };

export const browserStorage = (): Store | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

export type Loaded = { readonly session: Session; readonly thinking: readonly number[] | undefined };

/** 保存した対局を読む。ない・壊れている・データの版が違う場合は null。 */
export const loadGame = (storage: Store | null): Loaded | null => {
  try {
    const raw = storage?.getItem(KEY) ?? null;
    if (raw === null) return null;
    const saved = JSON.parse(raw) as SavedGame;
    return { session: sessionFromSaved(saved), thinking: saved.thinking };
  } catch {
    return null;
  }
};

export const saveGame = (storage: Store | null, session: Session, thinking?: readonly number[]): void => {
  try {
    storage?.setItem(KEY, JSON.stringify(toSaved(session, thinking)));
  } catch {
    // 書けないときは保存しない。
  }
};

export const clearGame = (storage: Store | null): void => {
  try {
    storage?.removeItem(KEY);
  } catch {
    // 消せないときは何もしない。
  }
};
