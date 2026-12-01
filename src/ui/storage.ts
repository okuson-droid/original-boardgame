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

/** 保存した対局を読む。ない・壊れている・データの版が違う場合は null。 */
export const loadGame = (storage: Store | null): Session | null => {
  try {
    const raw = storage?.getItem(KEY) ?? null;
    return raw === null ? null : sessionFromSaved(JSON.parse(raw) as SavedGame);
  } catch {
    return null;
  }
};

export const saveGame = (storage: Store | null, session: Session): void => {
  try {
    storage?.setItem(KEY, JSON.stringify(toSaved(session)));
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
