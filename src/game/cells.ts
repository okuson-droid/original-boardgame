// 区画の番号・名前・隣接・距離である(2.8〜2.10、3.1.1)。
import type { Cell } from './types';

const ROW_LETTERS = 'abcdefghijklmnopqrstuvwxyz';

export const rowOf = (cell: Cell, size: number): number => Math.floor(cell / size);
export const colOf = (cell: Cell, size: number): number => cell % size;
export const cellAt = (row: number, col: number, size: number): Cell => row * size + col;

/** 区画の名前(例: c4)。行は英字、列は1始まりの数字(3.1.1)。 */
export const cellName = (cell: Cell, size: number): string =>
  `${ROW_LETTERS[rowOf(cell, size)] ?? '?'}${colOf(cell, size) + 1}`;

/** 区画の名前を番号にする。盤面の外や書式違いは null。 */
export const parseCell = (name: string, size: number): Cell | null => {
  const match = /^([a-z])([1-9][0-9]*)$/.exec(name);
  if (match === null) return null;
  const row = ROW_LETTERS.indexOf(match[1] ?? '');
  const col = Number(match[2]) - 1;
  if (row < 0 || row >= size || col < 0 || col >= size) return null;
  return cellAt(row, col, size);
};

/** 縦横に隣接する区画(2.8)。上・左・右・下の順。 */
export const neighbors = (cell: Cell, size: number): Cell[] => {
  const row = rowOf(cell, size);
  const col = colOf(cell, size);
  const result: Cell[] = [];
  if (row > 0) result.push(cell - size);
  if (col > 0) result.push(cell - 1);
  if (col < size - 1) result.push(cell + 1);
  if (row < size - 1) result.push(cell + size);
  return result;
};

/** 縦横の歩数(2.9)。 */
export const distance = (a: Cell, b: Cell, size: number): number =>
  Math.abs(rowOf(a, size) - rowOf(b, size)) + Math.abs(colOf(a, size) - colOf(b, size));

export const isPerimeter = (cell: Cell, size: number): boolean => {
  const row = rowOf(cell, size);
  const col = colOf(cell, size);
  return row === 0 || col === 0 || row === size - 1 || col === size - 1;
};

export const isCorner = (cell: Cell, size: number): boolean => {
  const row = rowOf(cell, size);
  const col = colOf(cell, size);
  return (row === 0 || row === size - 1) && (col === 0 || col === size - 1);
};

export const allCells = (size: number): Cell[] => Array.from({ length: size * size }, (_, i) => i);
