// 人1人と AI 2人の対局の進行である。局面は記録(ReplayRecord)から作り、ブラウザの localStorage に記録だけを保存する。
// AI の手は sim/agents.ts の打ち手が選ぶ。打ち手は自分の席の情報と公開情報だけを使う。
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  applyMove,
  createRecord,
  isCheckpoint,
  stateOfRecord,
  viewFor,
  type GameEvent,
  type GameState,
  type ReplayRecord,
} from '../game';
import { DEFAULT_DATA } from '../game/engine';
import { chooseMove, PROFILES } from '../../sim/agents';
import { displayEvents, eventText } from '../../tools/play/text';

/** 人の席。 */
export const HUMAN_SEAT = 0;

const STORAGE_KEY = 'bunki-gouryu:game:v1';

/** AI の性格の候補。シードから2つ選ぶ。 */
const AI_PROFILE_KEYS = ['balanced', 'housing', 'commerce', 'roads', 'patient', 'evictor'] as const;

export type Saved = {
  readonly record: ReplayRecord;
  /** 席ごとの AI の性格。人の席は null。 */
  readonly profiles: readonly (string | null)[];
};

export type LogLine = { readonly round: number; readonly text: string; readonly mine: boolean };

const load = (): Saved | null => {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null) return null;
    const saved = JSON.parse(raw) as Saved;
    stateOfRecord(saved.record, DEFAULT_DATA);
    return saved;
  } catch {
    // データの版が変わった記録や壊れた記録は使わない。
    return null;
  }
};

const store = (saved: Saved | null): void => {
  try {
    if (saved === null) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch {
    // 保存できない環境(プライベートモードなど)では、保存せずに遊べるようにする。
  }
};

const logOf = (events: readonly GameEvent[], state: GameState): LogLine[] =>
  displayEvents(events, HUMAN_SEAT).map((e) => ({
    round: state.round,
    text: eventText(DEFAULT_DATA, state.board.size, e),
    mine: 'seat' in e && e.seat === HUMAN_SEAT,
  }));

/** 記録を最初から再生し、局面と、人の席から見た出来事の記録を作る。 */
const rebuild = (record: ReplayRecord): { state: GameState; log: LogLine[] } => {
  let state = stateOfRecord({ ...record, moves: [] }, DEFAULT_DATA);
  const log = logOf(viewFor(state, HUMAN_SEAT).events, state);
  for (const move of record.moves) {
    state = applyMove(state, move.option);
    log.push(...logOf(viewFor(state, HUMAN_SEAT).events, state));
  }
  return { state, log };
};

export const newSaved = (seed: number): Saved => {
  const first = AI_PROFILE_KEYS[seed % AI_PROFILE_KEYS.length] ?? 'balanced';
  const rest = AI_PROFILE_KEYS.filter((k) => k !== first);
  const second = rest[Math.floor(seed / AI_PROFILE_KEYS.length) % rest.length] ?? 'balanced';
  return { record: createRecord(3, seed, DEFAULT_DATA), profiles: [null, first, second] };
};

export type GameSession = {
  readonly saved: Saved;
  readonly state: GameState;
  readonly log: readonly LogLine[];
  readonly aiThinking: boolean;
  readonly canUndo: boolean;
  readonly play: (option: string) => void;
  readonly undo: () => void;
};

export const loadSaved = load;
export const clearSaved = (): void => store(null);

type Session = { readonly saved: Saved; readonly state: GameState; readonly log: readonly LogLine[] };

/** 対局を進める。AI の手番では delayMs だけ待って1手打つ。 */
export const useGame = (initial: Saved, delayMs: number, autoExec: boolean): GameSession => {
  const [session, setSession] = useState<Session>(() => ({ saved: initial, ...rebuild(initial.record) }));
  const { saved, state, log } = session;

  useEffect(() => store(saved), [saved]);

  // 更新関数は純粋に保つ(StrictMode で2回呼ばれても同じ結果になる)。
  const commit = useCallback((option: string) => {
    setSession((current) => {
      const pending = current.state.pending;
      if (pending === null || !pending.options.includes(option)) return current;
      const next = applyMove(current.state, option);
      const record = { ...current.saved.record, moves: [...current.saved.record.moves, { seat: pending.player, option }] };
      return {
        saved: { ...current.saved, record },
        state: next,
        log: [...current.log, ...logOf(viewFor(next, HUMAN_SEAT).events, next)],
      };
    });
  }, []);

  const pending = state.pending;
  const aiTurn = pending !== null && pending.player !== HUMAN_SEAT;
  // 人の席の実行の場面(選択肢は「実行する」と「撤回する」)は、利用者が設定を入れたときだけ「実行する」を自動で選ぶ。
  const autoTurn = autoExec && pending !== null && pending.player === HUMAN_SEAT && pending.kind === 'execute';

  useEffect(() => {
    if (!aiTurn && !autoTurn) return undefined;
    const timer = window.setTimeout(
      () => {
        if (autoTurn) {
          commit('exec');
          return;
        }
        const profile = PROFILES[saved.profiles[pending?.player ?? -1] ?? 'balanced'] ?? PROFILES.balanced;
        if (profile === undefined) return;
        // 打ち手の乱数は手数から作る。再読み込みしても同じ局面なら同じ手を選ぶ。
        const rng = { s: (saved.record.seed ^ Math.imul(saved.record.moves.length + 1, 2654435761)) >>> 0 };
        commit(chooseMove(state, profile, rng));
      },
      autoTurn ? Math.min(delayMs, 200) : delayMs,
    );
    return () => window.clearTimeout(timer);
  }, [aiTurn, autoTurn, commit, delayMs, pending?.player, saved, state]);

  // 取り消せるのは、人の席の直前の1手が、チェックポイント(乱数・公開・手番の移動・フェイズの変化)でないときだけ。
  const canUndo = useMemo(() => {
    const moves = saved.record.moves;
    const last = moves[moves.length - 1];
    if (last === undefined || last.seat !== HUMAN_SEAT) return false;
    const before = stateOfRecord({ ...saved.record, moves: moves.slice(0, -1) }, DEFAULT_DATA);
    return !isCheckpoint(before, applyMove(before, last.option));
  }, [saved.record]);

  const undo = useCallback(() => {
    if (!canUndo) return;
    const record = { ...saved.record, moves: saved.record.moves.slice(0, -1) };
    setSession({ saved: { ...saved, record }, ...rebuild(record) });
  }, [canUndo, saved]);

  return { saved, state, log, aiThinking: aiTurn, canUndo, play: commit, undo };
};

export const startSaved = (saved: Saved): Saved => {
  store(saved);
  return saved;
};
