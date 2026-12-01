// 対局の進行(手の列と、取り消し・やり直し)である。React から切り離した純粋関数で、引数を変更しない。
// 局面は手の列の再生で決まる。各手の後の局面を states に持ち、取り消しのたびに最初から再生しない。
import type { GameData, PlayerCount } from '../data';
import {
  applyMove,
  createGame,
  createRecord,
  DEFAULT_DATA,
  isCheckpoint,
  type GameState,
  type RecordedMove,
  type ReplayRecord,
} from '../game';

/** 席の設定。 */
export type SeatConfig = {
  readonly kind: 'human' | 'ai';
  readonly name: string;
  /** AI の性格(src/ai/agent.ts の PROFILES のキー)。人の席は null。 */
  readonly profile: string | null;
};

export type GameSetup = {
  readonly players: PlayerCount;
  readonly seed: number;
  readonly seats: readonly SeatConfig[];
};

/** ブラウザに保存する形。記録は対話プレイのコマンドと同じ ReplayRecord である。 */
export type SavedGame = {
  readonly format: 1;
  readonly setup: GameSetup;
  readonly record: ReplayRecord;
  /** 席ごとの思考時間の合計(ミリ秒)。画面だけの値で、局面には関わらない。 */
  readonly thinking?: readonly number[];
};

export type Session = {
  readonly setup: GameSetup;
  readonly record: ReplayRecord;
  /** states[i] は i 手の後の局面。states[0] は最初の局面。 */
  readonly states: readonly GameState[];
  /** 取り消した手(後に取り消したものほど末尾)。別の手を選んだら捨てる。 */
  readonly redo: readonly RecordedMove[];
};

export const currentState = (session: Session): GameState => {
  const state = session.states[session.states.length - 1];
  if (state === undefined) throw new Error('局面がない');
  return state;
};

/** data はテストで固定データを渡すためにある。画面はいまのデータ(DEFAULT_DATA)を使う。 */
export const createSession = (setup: GameSetup, data: GameData = DEFAULT_DATA): Session => ({
  setup,
  record: createRecord(setup.players, setup.seed, data),
  states: [createGame({ players: setup.players, data }, setup.seed)],
  redo: [],
});

/** 保存した対局から作る。記録の手が合法でなければ例外を投げる(データの版の違いも stateOfRecord と同じく例外)。 */
export const sessionFromSaved = (saved: SavedGame, data: GameData = DEFAULT_DATA): Session => {
  if (saved.format !== 1) throw new Error('保存の形式が不明である');
  const base = createSession(saved.setup, data);
  if (saved.record.dataVersion !== base.record.dataVersion) {
    throw new Error(`保存した対局のデータの版 ${saved.record.dataVersion} が、いまの版 ${base.record.dataVersion} と違う`);
  }
  return saved.record.moves.reduce((session, move) => {
    const pending = currentState(session).pending;
    if (pending?.player !== move.seat) throw new Error('保存した手の席が、選択待ちの席と違う');
    return appendMove(session, move.option);
  }, base);
};

export const toSaved = (session: Session, thinking?: readonly number[]): SavedGame => ({
  format: 1,
  setup: session.setup,
  record: session.record,
  ...(thinking === undefined ? {} : { thinking }),
});

const appendMove = (session: Session, option: string): Session => {
  const state = currentState(session);
  const pending = state.pending;
  if (pending === null || !pending.options.includes(option)) throw new Error(`選べない手: ${option}`);
  const next = applyMove(state, option);
  return {
    ...session,
    record: { ...session.record, moves: [...session.record.moves, { seat: pending.player, option }] },
    states: [...session.states, next],
  };
};

/** 1手を打つ。やり直しの列の先頭と同じ手ならそれを消費し、違う手なら列を捨てる。 */
export const play = (session: Session, option: string): Session => {
  const seat = currentState(session).pending?.player;
  const next = appendMove(session, option);
  const top = session.redo[session.redo.length - 1];
  const keep = top !== undefined && top.seat === seat && top.option === option;
  return { ...next, redo: keep ? session.redo.slice(0, -1) : [] };
};

/** 末尾から続けて取り消せる手の数。チェックポイント(乱数・公開・手番の移動・フェイズの変化)を越えない。 */
export const undoableCount = (session: Session): number => {
  let count = 0;
  for (let i = session.states.length - 1; i >= 1; i -= 1) {
    const before = session.states[i - 1];
    const after = session.states[i];
    if (before === undefined || after === undefined || isCheckpoint(before, after)) break;
    count += 1;
  }
  return count;
};

/** 最後の1手を取り消す。取り消せなければそのまま返す。 */
export const undo = (session: Session): Session => {
  if (undoableCount(session) === 0) return session;
  const last = session.record.moves[session.record.moves.length - 1];
  if (last === undefined) return session;
  return {
    ...session,
    record: { ...session.record, moves: session.record.moves.slice(0, -1) },
    states: session.states.slice(0, -1),
    redo: [...session.redo, last],
  };
};

/** 手番の最初(取り消せる範囲の先頭)まで戻る。 */
export const undoToTurnStart = (session: Session): Session => {
  let next = session;
  for (let n = undoableCount(session); n > 0; n -= 1) next = undo(next);
  return next;
};

/** 取り消した手を1つ打ち直す。打ち直せなければそのまま返す。 */
export const redo = (session: Session): Session => {
  const top = session.redo[session.redo.length - 1];
  const pending = currentState(session).pending;
  if (top === undefined || pending === null || pending.player !== top.seat || !pending.options.includes(top.option)) {
    return session;
  }
  return play(session, top.option);
};

/** 席の呼び名。 */
export const seatLabel = (setup: GameSetup, seat: number): string => setup.seats[seat]?.name ?? `席${seat}`;

export const isHuman = (setup: GameSetup, seat: number): boolean => setup.seats[seat]?.kind === 'human';

/**
 * 画面の持ち主を決める(ui_design.md 4.3)。選ぶ人が人の席なら、その席に合わせる。AI の番では変えない。
 * 人の席がなければ -1(公開情報だけ)。
 */
export const nextViewer = (previous: number | null, state: GameState, setup: GameSetup): number => {
  const humans = setup.seats.flatMap((s, i) => (s.kind === 'human' ? [i] : []));
  if (humans.length === 0) return -1;
  const pendingSeat = state.pending?.player;
  if (pendingSeat !== undefined && humans.includes(pendingSeat)) return pendingSeat;
  if (previous !== null && humans.includes(previous)) return previous;
  return humans[0] ?? -1;
};

/** 人の席が替わるときは、交代の幕を挟む(前の人の非公開情報を消してから渡す)。 */
export const needsCurtain = (previous: number | null, next: number, setup: GameSetup): boolean =>
  previous !== null && previous !== next && next >= 0 && setup.seats.filter((s) => s.kind === 'human').length >= 2;
