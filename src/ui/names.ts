// 画面で使う名前と記号である。
import type { Category } from '../data';
import { HUMAN_SEAT } from './useGame';

export const CATEGORY_GLYPH: Readonly<Record<Category, string>> = { house: '住', shop: '店', factory: '工', public: '公' };

export const SEAT_CLASS: readonly string[] = ['seat-0', 'seat-1', 'seat-2', 'seat-3'];

export const PROFILE_NAME: Readonly<Record<string, string>> = {
  balanced: '万能型',
  housing: '住宅好き',
  commerce: '商工好き',
  roads: '道好き',
  patient: '待ち上手',
  evictor: '立ち退き屋',
  saver: '倹約家',
};

/** 席の呼び名。 */
export const playerName = (seat: number, profiles: readonly (string | null)[]): string => {
  if (seat === HUMAN_SEAT) return 'あなた';
  const profile = profiles[seat];
  return `AI ${seat}${profile === null || profile === undefined ? '' : `(${PROFILE_NAME[profile] ?? profile})`}`;
};
