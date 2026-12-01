// 思考時間と、設計フェイズの制限時間の表示である(ui_design.md 4.3・Q2)。画面だけの値で、ゲームの状態には入れない。
// 時刻は呼び出し側が渡す(この関数は時計を読まない)。

export type Clock = {
  /** 選んでいる席(選択待ちがなければ null)。 */
  readonly seat: number | null;
  /** その席が選び始めた時刻(ミリ秒)。 */
  readonly since: number;
  /** 席ごとの、選択を待っていた時間の合計(ミリ秒)。 */
  readonly totals: readonly number[];
  /** 現在のラウンドの設計フェイズで、席ごとに使った時間(ミリ秒)。 */
  readonly design: readonly number[];
  readonly round: number;
  readonly designing: boolean;
};

export type Turn = { readonly seat: number | null; readonly round: number; readonly designing: boolean };

export const startClock = (players: number, turn: Turn, now: number, totals?: readonly number[]): Clock => ({
  seat: turn.seat,
  since: now,
  totals: totals !== undefined && totals.length === players ? totals : Array.from({ length: players }, () => 0),
  design: Array.from({ length: players }, () => 0),
  round: turn.round,
  designing: turn.designing,
});

const add = (list: readonly number[], seat: number | null, ms: number) =>
  seat === null ? list : list.map((v, i) => (i === seat ? v + ms : v));

/** 選ぶ人・ラウンド・フェイズが変わったときに呼ぶ。それまでの時間を前の席に足す。 */
export const advanceClock = (clock: Clock, turn: Turn, now: number): Clock => {
  const spent = Math.max(0, now - clock.since);
  const totals = add(clock.totals, clock.seat, spent);
  const design = clock.designing ? add(clock.design, clock.seat, spent) : clock.design;
  return {
    seat: turn.seat,
    since: now,
    totals,
    design: turn.round === clock.round ? design : design.map(() => 0),
    round: turn.round,
    designing: turn.designing,
  };
};

/** いまの時点の、席の思考時間の合計(ミリ秒)。 */
export const thinkingTime = (clock: Clock, seat: number, now: number): number =>
  (clock.totals[seat] ?? 0) + (clock.seat === seat ? Math.max(0, now - clock.since) : 0);

/** 設計フェイズの制限時間の残り(ミリ秒。負なら過ぎた分)。設計フェイズでなければ null。 */
export const designRemaining = (clock: Clock, seat: number, now: number, limitMs: number): number | null => {
  if (!clock.designing) return null;
  const used = (clock.design[seat] ?? 0) + (clock.seat === seat ? Math.max(0, now - clock.since) : 0);
  return limitMs - used;
};

/** 分:秒の表示。 */
export const formatDuration = (ms: number): string => {
  const total = Math.floor(Math.abs(ms) / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${ms < 0 ? '−' : ''}${m}:${String(s).padStart(2, '0')}`;
};
