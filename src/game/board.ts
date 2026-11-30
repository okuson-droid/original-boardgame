// 盤面の生成(rules.md 3.3)である。手順と乱数の消費順は docs/dev/board-generation.md に記録する。
// 手順を変えると対局の記録を再生できなくなるので、理由なく変えない(3.3.3)。
import {
  BOARD_GENERATION_CONSTANTS,
  GAME_CONSTANTS,
  type BoardGenerationConstants,
  type GameConstants,
  type PlayerCount,
} from '../data';
import { allCells, cellAt, colOf, distance, isCorner, isPerimeter, neighbors, rowOf } from './cells';
import { nextInt, pick } from './rng';
import type { Board, Cell, RngState, Terrain } from './types';

/** 生成を諦めるまでの試行回数。通常は数回で成功する。 */
const MAX_ATTEMPTS = 10000;

/** 川でない区画を縦横のつながりで岸に分ける。番号の小さい区画を含む岸が 0。 */
export const computeBanks = (terrain: readonly Terrain[], size: number): { bank: number[]; count: number } => {
  const bank = terrain.map(() => -1);
  let count = 0;
  for (const start of allCells(size)) {
    if (terrain[start] === 'river' || bank[start] !== -1) continue;
    const stack = [start];
    bank[start] = count;
    while (stack.length > 0) {
      const cell = stack.pop() as Cell;
      for (const next of neighbors(cell, size)) {
        if (terrain[next] !== 'river' && bank[next] === -1) {
          bank[next] = count;
          stack.push(next);
        }
      }
    }
    count += 1;
  }
  return { bank, count };
};

/** 3.3.2 の (a)〜(g) のうち満たさないものの記号を返す。空なら条件をすべて満たす。 */
export const validateBoard = (
  board: Board,
  players: PlayerCount,
  constants: GameConstants = GAME_CONSTANTS,
  gen: BoardGenerationConstants = BOARD_GENERATION_CONSTANTS,
): string[] => {
  const { size, terrain, stations } = board;
  const failures: string[] = [];
  const cells = allCells(size);
  const of = (t: Terrain) => cells.filter((c) => terrain[c] === t);
  if (size !== constants.boardSize[players]) failures.push('size');

  // (a) 川は1本で、向かい合う2辺を結ぶ、枝分かれせず折り返さない区画の列である。
  const river = of('river');
  const riverSet = new Set(river);
  const degree = (c: Cell) => neighbors(c, size).filter((n) => riverSet.has(n)).length;
  const ends = river.filter((c) => degree(c) === 1);
  const pathShaped =
    river.length >= 2 && ends.length === 2 && river.every((c) => degree(c) === 1 || degree(c) === 2);
  const riverConnected = (() => {
    const first = river[0];
    if (first === undefined) return false;
    const seen = new Set([first]);
    const stack = [first];
    while (stack.length > 0) {
      const c = stack.pop() as Cell;
      for (const n of neighbors(c, size)) {
        if (riverSet.has(n) && !seen.has(n)) {
          seen.add(n);
          stack.push(n);
        }
      }
    }
    return seen.size === river.length;
  })();
  const [e1, e2] = ends;
  const oppositeEdges =
    e1 !== undefined &&
    e2 !== undefined &&
    ((Math.min(rowOf(e1, size), rowOf(e2, size)) === 0 && Math.max(rowOf(e1, size), rowOf(e2, size)) === size - 1) ||
      (Math.min(colOf(e1, size), colOf(e2, size)) === 0 && Math.max(colOf(e1, size), colOf(e2, size)) === size - 1));
  const lengthOk = river.length >= size && river.length <= size + gen.riverLengthExtra;
  if (!(pathShaped && riverConnected && oppositeEdges && lengthOk)) failures.push('a');

  // (b) 川でない区画が2つの岸に分かれ、どちらも全体の 1/divisor 以上である。
  const banks = computeBanks(terrain, size);
  const bankSizes = [0, 1].map((b) => banks.bank.filter((x) => x === b).length);
  if (banks.count !== 2 || bankSizes.some((n) => n * gen.bankMinShareDivisor < size * size)) {
    failures.push('b');
  }

  // (c) 駅は2つで、外周の角でない区画にあり、両岸に1つずつ、互いに最小距離以上離れる。
  const [s1, s2] = stations;
  const stationCells = of('station');
  const stationsOk =
    stations.length === 2 &&
    s1 !== undefined &&
    s2 !== undefined &&
    stationCells.length === 2 &&
    stations.every((s) => terrain[s] === 'station' && isPerimeter(s, size) && !isCorner(s, size)) &&
    banks.bank[s1] !== banks.bank[s2] &&
    distance(s1, s2, size) >= constants.minStationDistance;
  if (!stationsOk) failures.push('c');

  // (d) 各駅に隣接する区画のうち、平地が規定の数以上ある。
  if (stations.some((s) => neighbors(s, size).filter((n) => terrain[n] === 'plain').length < gen.stationMinPlainNeighbors)) {
    failures.push('d');
  }

  // (e) 丘は規定の区画数の、縦横に連なった1つのかたまりである。
  const hill = of('hill');
  const hillSet = new Set(hill);
  const hillConnected = (() => {
    const first = hill[0];
    if (first === undefined) return false;
    const seen = new Set([first]);
    const stack = [first];
    while (stack.length > 0) {
      const c = stack.pop() as Cell;
      for (const n of neighbors(c, size)) {
        if (hillSet.has(n) && !seen.has(n)) {
          seen.add(n);
          stack.push(n);
        }
      }
    }
    return seen.size === hill.length;
  })();
  if (hill.length < constants.hillCells.min || hill.length > constants.hillCells.max || !hillConnected) {
    failures.push('e');
  }

  // (f) 史跡は人数ごとの数で、互いに隣接せず、駅にも隣接しない。
  const monuments = of('monument');
  const monumentSet = new Set(monuments);
  const monumentsOk =
    monuments.length === constants.monumentCells[players] &&
    monuments.every((m) => neighbors(m, size).every((n) => !monumentSet.has(n) && terrain[n] !== 'station'));
  if (!monumentsOk) failures.push('f');

  // (g) 川・駅・史跡を除くすべての区画に、どちらかの駅から史跡を通らずに届く。川は通れる。
  const reached = new Set<Cell>(stations);
  const stack = [...stations];
  while (stack.length > 0) {
    const c = stack.pop() as Cell;
    for (const n of neighbors(c, size)) {
      if (terrain[n] !== 'monument' && !reached.has(n)) {
        reached.add(n);
        stack.push(n);
      }
    }
  }
  if (cells.some((c) => terrain[c] !== 'river' && terrain[c] !== 'station' && terrain[c] !== 'monument' && !reached.has(c))) {
    failures.push('g');
  }
  return failures;
};

/**
 * 川の区画の列を作る。上の辺から下の辺へ1行ずつ下り、各行で横に1区画だけ寄れる。
 * 直前の行で寄った向きと逆には寄らない(折り返し防止)。
 */
const generateRiverPath = (rng: RngState, size: number, gen: BoardGenerationConstants): Cell[] => {
  let col = nextInt(rng, size);
  let budget = gen.riverLengthExtra;
  let prevDir = 0;
  const path: Cell[] = [];
  for (let row = 0; row < size; row += 1) {
    path.push(cellAt(row, col, size));
    const choice = nextInt(rng, 4);
    const dir = choice === 2 ? -1 : choice === 3 ? 1 : 0;
    const next = col + dir;
    if (dir !== 0 && budget > 0 && next >= 0 && next < size && dir !== -prevDir) {
      col = next;
      path.push(cellAt(row, col, size));
      budget -= 1;
      prevDir = dir;
    } else {
      prevDir = 0;
    }
  }
  return path;
};

const tryGenerate = (
  rng: RngState,
  players: PlayerCount,
  constants: GameConstants,
  gen: BoardGenerationConstants,
): Board | null => {
  const size = constants.boardSize[players];
  const cells = allCells(size);
  const terrain: Terrain[] = cells.map(() => 'plain');

  // 1. 川。向き(0: 上下の辺を結ぶ、1: 左右の辺を結ぶ)を引き、上下の向きで作って必要なら転置する。
  const orientation = nextInt(rng, 2);
  for (const c of generateRiverPath(rng, size, gen)) {
    const cell = orientation === 0 ? c : cellAt(colOf(c, size), rowOf(c, size), size);
    terrain[cell] = 'river';
  }
  const banks = computeBanks(terrain, size);
  if (banks.count !== 2) return null;

  // 2. 駅。岸 0 の候補から1つ、岸 1 の候補のうち距離を満たすものから1つ。
  const stationCandidates = (b: number) =>
    cells.filter((c) => banks.bank[c] === b && isPerimeter(c, size) && !isCorner(c, size));
  const first = stationCandidates(0);
  if (first.length === 0) return null;
  const s1 = pick(rng, first);
  const second = stationCandidates(1).filter((c) => distance(c, s1, size) >= constants.minStationDistance);
  if (second.length === 0) return null;
  const s2 = pick(rng, second);
  terrain[s1] = 'station';
  terrain[s2] = 'station';

  // 3. 丘。区画数を引き、平地の1区画から、隣接する平地を1つずつ足して育てる。
  const hillCount = constants.hillCells.min + nextInt(rng, constants.hillCells.max - constants.hillCells.min + 1);
  const hill = new Set<Cell>([pick(rng, cells.filter((c) => terrain[c] === 'plain'))]);
  while (hill.size < hillCount) {
    const frontier = cells.filter(
      (c) => terrain[c] === 'plain' && !hill.has(c) && neighbors(c, size).some((n) => hill.has(n)),
    );
    if (frontier.length === 0) return null;
    hill.add(pick(rng, frontier));
  }
  for (const c of hill) terrain[c] = 'hill';

  // 4. 史跡。駅にも既存の史跡にも隣接しない平地から1つずつ。
  for (let i = 0; i < constants.monumentCells[players]; i += 1) {
    const candidates = cells.filter(
      (c) =>
        terrain[c] === 'plain' &&
        neighbors(c, size).every((n) => terrain[n] !== 'station' && terrain[n] !== 'monument'),
    );
    if (candidates.length === 0) return null;
    terrain[pick(rng, candidates)] = 'monument';
  }

  const board: Board = { size, terrain, stations: [s1, s2], bank: computeBanks(terrain, size).bank };
  return validateBoard(board, players, constants, gen).length === 0 ? board : null;
};

/** 3.3.2 の条件をすべて満たすまで作り直す(3.3.1〜3.3.3)。乱数の状態 rng を進める。 */
export const generateBoard = (
  players: PlayerCount,
  rng: RngState,
  constants: GameConstants = GAME_CONSTANTS,
  gen: BoardGenerationConstants = BOARD_GENERATION_CONSTANTS,
): Board => {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const board = tryGenerate(rng, players, constants, gen);
    if (board !== null) return board;
  }
  throw new Error(`盤面の生成に ${MAX_ATTEMPTS} 回失敗した`);
};
