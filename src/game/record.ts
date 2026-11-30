// 対局の記録の形である。対話プレイのコマンドと、後の画面が同じ形を使う。
import { dataVersionOf, type GameData, type PlayerCount } from '../data';
import { applyMove, createGame, DEFAULT_DATA } from './engine';
import type { GameState } from './types';

/** 記録した1手。seat はその手を打った席である。 */
export type RecordedMove = { readonly seat: number; readonly option: string };

export type ReplayRecord = {
  readonly format: 1;
  /** 対局に使ったデータ一式の版(src/data の DATA_VERSION)。 */
  readonly dataVersion: string;
  readonly config: { readonly players: PlayerCount };
  readonly seed: number;
  readonly moves: readonly RecordedMove[];
};

export const createRecord = (players: PlayerCount, seed: number, data: GameData = DEFAULT_DATA): ReplayRecord => ({
  format: 1,
  dataVersion: dataVersionOf(data),
  config: { players },
  seed,
  moves: [],
});

/** 記録を再生した局面。データの版が記録と違えば例外を投げる。 */
export const stateOfRecord = (record: ReplayRecord, data: GameData = DEFAULT_DATA): GameState => {
  const version = dataVersionOf(data);
  if (record.format !== 1) throw new Error(`記録の形式が不明である: ${String(record.format)}`);
  if (record.dataVersion !== version) {
    throw new Error(`記録のデータの版 ${record.dataVersion} が、いまのデータの版 ${version} と違う`);
  }
  let state = createGame({ players: record.config.players, data }, record.seed);
  for (const [index, move] of record.moves.entries()) {
    if (state.pending?.player !== move.seat) {
      throw new Error(`記録の ${index + 1} 手目の席 ${move.seat} が、選択待ちの席 ${String(state.pending?.player)} と違う`);
    }
    state = applyMove(state, move.option);
  }
  return state;
};

/** 1手を打ち、記録と局面を返す。合法でなければ例外を投げ、どちらも変えない。 */
export const recordMove = (
  record: ReplayRecord,
  state: GameState,
  option: string,
): { record: ReplayRecord; state: GameState } => {
  const seat = state.pending?.player;
  if (seat === undefined) throw new Error('選択待ちがない');
  const next = applyMove(state, option);
  return { record: { ...record, moves: [...record.moves, { seat, option }] }, state: next };
};
