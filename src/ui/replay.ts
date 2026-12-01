// 記録の読み込みと再生の索引である(ui_design.md 4.5)。React から切り離した純粋関数で、引数を変更しない。
// N 手ごとの局面を索引に持ち、手数を変えるたびに最初から再生しない。
import { dataVersionOf, type GameData, type PlayerCount } from '../data';
import {
  applyMove,
  createGame,
  labelOf,
  type GameEvent,
  type GameState,
  type RecordedMove,
  type ReplayRecord,
} from '../game';

/** 索引に局面を持つ間隔(手数)。 */
export const INDEX_EVERY = 20;

export type ReplayIndex = {
  readonly record: ReplayRecord;
  readonly data: GameData;
  /** checkpoints[i] は i * INDEX_EVERY 手の後の局面。 */
  readonly checkpoints: readonly GameState[];
  /** いまのデータで再生できた手数。 */
  readonly playable: number;
  /** 途中で止まった理由。最後まで再生できたら null。 */
  readonly stopReason: string | null;
  /** 記録のデータの版が、いまの版と同じか。 */
  readonly versionMatches: boolean;
  /** rounds[k] は k 手の後のラウンド。 */
  readonly rounds: readonly number[];
  /** events[k] は k 手の後の局面の出来事(k=0 は最初の局面)。 */
  readonly events: readonly (readonly GameEvent[])[];
  /** kinds[k] は k+1 手目を選んだときの選択待ちの種類。 */
  readonly kinds: readonly string[];
};

const isMove = (m: unknown): m is RecordedMove =>
  typeof m === 'object' && m !== null && typeof (m as RecordedMove).seat === 'number' && typeof (m as RecordedMove).option === 'string';

/** 記録のファイルを読む。対話プレイのコマンドの記録(ReplayRecord)と、画面の保存の形(record を持つ)の両方を受ける。 */
export const parseRecord = (text: string): { readonly record: ReplayRecord } | { readonly error: string } => {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { error: 'JSON として読めません。' };
  }
  const candidate = (typeof raw === 'object' && raw !== null && 'record' in raw ? (raw as { record: unknown }).record : raw) as Partial<ReplayRecord> | null;
  if (candidate === null || typeof candidate !== 'object') return { error: '記録の形ではありません。' };
  if (candidate.format !== 1) return { error: '記録の形式(format)が 1 ではありません。' };
  const players = candidate.config?.players;
  if (players !== 3 && players !== 4) return { error: '人数(config.players)が 3 か 4 ではありません。' };
  if (typeof candidate.seed !== 'number' || !Number.isFinite(candidate.seed)) return { error: 'シード(seed)が数ではありません。' };
  if (typeof candidate.dataVersion !== 'string') return { error: 'データの版(dataVersion)がありません。' };
  if (!Array.isArray(candidate.moves) || !candidate.moves.every(isMove)) return { error: '手の列(moves)の形が正しくありません。' };
  return {
    record: { format: 1, dataVersion: candidate.dataVersion, config: { players: players as PlayerCount }, seed: candidate.seed, moves: candidate.moves },
  };
};

/** 記録を、いまのデータで再生できるところまで再生して索引を作る。 */
export const buildIndex = (record: ReplayRecord, data: GameData): ReplayIndex => {
  let state = createGame({ players: record.config.players, data }, record.seed);
  const checkpoints: GameState[] = [state];
  const rounds: number[] = [state.round];
  const events: (readonly GameEvent[])[] = [state.events];
  const kinds: string[] = [];
  let stopReason: string | null = null;
  let playable = 0;
  for (const [i, move] of record.moves.entries()) {
    const pending = state.pending;
    if (pending === null) {
      stopReason = `${i + 1}手目: 対局はすでに終わっています。`;
      break;
    }
    if (pending.player !== move.seat) {
      stopReason = `${i + 1}手目: 記録では席${move.seat}の手ですが、いまのデータでは席${pending.player}が選ぶ番です。`;
      break;
    }
    if (!pending.options.includes(move.option)) {
      stopReason = `${i + 1}手目: 「${move.option}」は、いまのデータでは選べない手です。`;
      break;
    }
    kinds.push(pending.kind);
    state = applyMove(state, move.option);
    playable = i + 1;
    rounds.push(state.round);
    events.push(state.events);
    if (playable % INDEX_EVERY === 0) checkpoints.push(state);
  }
  return {
    record,
    data,
    checkpoints,
    playable,
    stopReason,
    versionMatches: record.dataVersion === dataVersionOf(data),
    rounds,
    events,
    kinds,
  };
};

/** k 手の後の局面(0 ≦ k ≦ playable)。直前の索引の局面から再生する。 */
export const stateAt = (index: ReplayIndex, k: number): GameState => {
  const n = Math.max(0, Math.min(index.playable, Math.floor(k)));
  const base = Math.floor(n / INDEX_EVERY);
  let state = index.checkpoints[base];
  if (state === undefined) throw new Error('索引に局面がない');
  for (let i = base * INDEX_EVERY; i < n; i += 1) {
    const move = index.record.moves[i];
    if (move === undefined) break;
    state = applyMove(state, move.option);
  }
  return state;
};

/** 各ラウンドが始まる手数(ラウンドの番号が変わった直後)。最初の局面は 0。 */
export const roundStarts = (index: ReplayIndex): number[] => {
  const starts = [0];
  for (let k = 1; k <= index.playable; k += 1) if (index.rounds[k] !== index.rounds[k - 1]) starts.push(k);
  return starts;
};

/** 前・次のラウンドの始まりの手数。 */
export const prevRound = (index: ReplayIndex, k: number): number => [...roundStarts(index)].reverse().find((s) => s < k) ?? 0;
export const nextRound = (index: ReplayIndex, k: number): number => roundStarts(index).find((s) => s > k) ?? index.playable;

export type TurnMove = { readonly k: number; readonly seat: number; readonly label: string; readonly hidden: boolean };

/**
 * k 手目を含む「この手番の行動」(同じ席が続けて選んだ手の列)。
 * 設計フェイズの手は非公開なので、viewer の席の手でなければ中身を伏せる(viewer -1 は全員を伏せる)。
 */
export const turnMoves = (index: ReplayIndex, k: number, viewer: number): TurnMove[] => {
  const moves = index.record.moves;
  // k 手目(1始まり)を含む区間。k=0 なら最初の手を含む区間。
  const at = Math.max(1, Math.min(index.playable, k));
  if (index.playable === 0) return [];
  const seat = moves[at - 1]?.seat;
  let start = at;
  while (start > 1 && moves[start - 2]?.seat === seat) start -= 1;
  let end = at;
  while (end < index.playable && moves[end]?.seat === seat) end += 1;
  let state = stateAt(index, start - 1);
  const result: TurnMove[] = [];
  for (let i = start; i <= end; i += 1) {
    const move = moves[i - 1];
    if (move === undefined) break;
    const hidden = index.kinds[i - 1] === 'design' && move.seat !== viewer;
    result.push({ k: i, seat: move.seat, label: hidden ? '設計の手(非公開)' : labelOf(state, move.option), hidden });
    state = applyMove(state, move.option);
  }
  return result;
};
