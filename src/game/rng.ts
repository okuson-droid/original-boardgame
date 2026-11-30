// シード付きの擬似乱数(mulberry32)である。状態は GameState に持つ。
// 乱数の消費順は対局の記録の互換性に関わるので、関数の中身を変えない。
import type { RngState } from './types';

export const createRng = (seed: number): RngState => ({ s: seed >>> 0 });

/** 32ビットの符号なし整数を1つ引き、状態を進める。 */
export const nextUint32 = (rng: RngState): number => {
  rng.s = (rng.s + 0x6d2b79f5) >>> 0;
  let t = rng.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return (t ^ (t >>> 14)) >>> 0;
};

/** 0 以上 n 未満の整数を偏りなく引く。n は 1 以上 2^32 以下。 */
export const nextInt = (rng: RngState, n: number): number => {
  if (!Number.isInteger(n) || n < 1) {
    throw new Error(`nextInt の範囲が不正である: ${n}`);
  }
  const limit = 2 ** 32 - (2 ** 32 % n);
  for (;;) {
    const x = nextUint32(rng);
    if (x < limit) return x % n;
  }
};

/** 配列の要素を1つ選ぶ。 */
export const pick = <T>(rng: RngState, items: readonly T[]): T => {
  const item = items[nextInt(rng, items.length)];
  if (item === undefined) throw new Error('空の配列からは選べない');
  return item;
};

/** Fisher–Yates で並べ替えた新しい配列を返す。末尾から順に交換する。 */
export const shuffle = <T>(rng: RngState, items: readonly T[]): T[] => {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = nextInt(rng, i + 1);
    const a = result[i] as T;
    result[i] = result[j] as T;
    result[j] = a;
  }
  return result;
};
