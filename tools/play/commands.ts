// 対話プレイのコマンドである。src/game と src/data だけに依存する。
// 各コマンドは記録を読み、replay した局面に対して働く。出力はその席に見せてよい情報だけにする。
import { dataVersionOf, type GameData } from '../../src/data';
import {
  applyMove,
  createGame,
  createRecord,
  finalScores,
  isCheckpoint,
  isGameOver,
  labelOf,
  optionPitfalls,
  recordMove,
  scoreNow,
  standingPitfalls,
  stateOfRecord,
  viewFor,
  type GameEvent,
  type GameState,
  type ReplayRecord,
} from '../../src/game';
import { refText } from './ref';
import { renderShow } from './render';
import { ConflictError, Store } from './store';
import { displayEvents, eventText, PHASE_NAME, seatName } from './text';

export type Context = {
  readonly store: Store;
  /** export の写し先(docs/playtest/records)。 */
  readonly exportDir: string;
  readonly data: GameData;
  readonly randomSeed: () => number;
  readonly now: () => number;
  readonly sleep: (ms: number) => Promise<void>;
  readonly writeFile: (path: string, text: string) => void;
};

export type Result = { readonly code: number; readonly out: string };

const ok = (out: string): Result => ({ code: 0, out });
const fail = (out: string, code = 1): Result => ({ code, out });

export const HELP = `使い方: npm run play -- <コマンド> [オプション]

すべてのコマンドに --game <名前>(省略時は直前に作るか resume した対局)と --seat <席> を付けられる。

  new --players <3|4> [--seed <数>] [--game <名前>] [--force]   対局を作る
  show --seat <席> [--full|--brief]                            その席から見た局面と選択肢(--brief は短くした形)
  move --seat <席> <選択肢ID>... [--then-wait]                  選択肢を順に打つ
  move --seat <席> --dry-run <ID>... [--or <ID>...]...         打たずに下見する(複数案を並べられる)
  wait --seat <席> [--timeout <秒>] [--full|--brief]            その席の番か終局まで待つ(既定 600 秒)
  ref <カード|入居者|公募|数値|地形> [名前]                     データと早見表
  resume --game <名前>                                         保存した記録から再開する
  undo --seat <席>                                             直前の自分の1手を取り消す(チェックポイントを越えない)
  log [--seat <席>] [--round <ラウンド>]                        出来事の履歴(--seat でその席に見える分も)
  score [--seat <席>]                                          得点(対局中は、いま終わった場合の見込み)
  export [--game <名前>] [--force]                             終局した記録を docs/playtest/records/ に写す

終了コード: 0 成功、1 失敗(理由を出す)、2 wait の時間切れ。`;

// ---------------------------------------------------------------- 引数

type Args = {
  readonly command: string;
  readonly positional: string[];
  readonly values: Map<string, string>;
  readonly bools: Set<string>;
  /** move の選択肢の列。--or ごとに次の案になる。 */
  readonly alternatives: string[][];
};

const VALUE_FLAGS = new Set(['game', 'seat', 'players', 'seed', 'timeout', 'round']);
const BOOL_FLAGS = new Set(['full', 'brief', 'dry-run', 'then-wait', 'help', 'force']);

export const parseArgs = (argv: readonly string[]): Args => {
  const values = new Map<string, string>();
  const bools = new Set<string>();
  const positional: string[] = [];
  const alternatives: string[][] = [[]];
  let command = '';
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] as string;
    if (arg === '--or') {
      alternatives.push([]);
    } else if (arg.startsWith('--')) {
      const name = arg.slice(2);
      if (VALUE_FLAGS.has(name)) {
        const value = argv[i + 1];
        if (value === undefined) throw new Error(`--${name} に値がない`);
        values.set(name, value);
        i += 1;
      } else if (BOOL_FLAGS.has(name)) {
        bools.add(name);
      } else {
        throw new Error(`知らないオプションである: ${arg}`);
      }
    } else if (command === '') {
      command = arg;
    } else {
      positional.push(arg);
      (alternatives[alternatives.length - 1] as string[]).push(arg);
    }
  }
  return { command, positional, values, bools, alternatives };
};

const intValue = (args: Args, name: string): number | undefined => {
  const raw = args.values.get(name);
  if (raw === undefined) return undefined;
  if (!/^-?\d+$/.test(raw)) throw new Error(`--${name} は整数である: ${raw}`);
  return Number(raw);
};

// ---------------------------------------------------------------- 局面の読み込み

type Loaded = { name: string; record: ReplayRecord; state: GameState };

const gameName = (args: Args, ctx: Context): string => Store.checkName(args.values.get('game') ?? ctx.store.currentName());

const load = (args: Args, ctx: Context): Loaded => {
  const name = gameName(args, ctx);
  const record = ctx.store.load(name);
  return { name, record, state: stateOfRecord(record, ctx.data) };
};

const seatOf = (args: Args, state: GameState, required = true): number | null => {
  const seat = intValue(args, 'seat');
  if (seat === undefined) {
    if (required) throw new Error('--seat <席> を指定する');
    return null;
  }
  if (seat < 0 || seat >= state.players.length) throw new Error(`席は 0〜${state.players.length - 1} である: ${seat}`);
  return seat;
};

const show = (loaded: Loaded, seat: number, ctx: Context, args: Args): string =>
  renderShow(loaded.state, seat, ctx.data, {
    full: args.bools.has('full'),
    brief: args.bools.has('brief'),
    gameName: loaded.name,
    moveCount: loaded.record.moves.length,
  });

const visibleEvents = (state: GameState, seat: number): GameEvent[] => displayEvents(viewFor(state, seat).events, seat);

/** 席 seat の直前の手より後に起きた、その席に見える出来事の文(他の席の手と自動で進んだ分)。 */
const eventsSinceOwnMove = (record: ReplayRecord, seat: number, data: GameData, limit = 40): string[] => {
  let state = createGame({ players: record.config.players, data }, record.seed);
  let last = -1;
  record.moves.forEach((m, i) => {
    if (m.seat === seat) last = i;
  });
  const lines: string[] = [];
  if (last < 0) for (const e of visibleEvents(state, seat)) lines.push(eventText(data, state.board.size, e));
  record.moves.forEach((m, i) => {
    state = applyMove(state, m.option);
    if (i > last) for (const e of visibleEvents(state, seat)) lines.push(eventText(data, state.board.size, e));
  });
  return lines.length > limit ? [`(前の ${lines.length - limit} 件は log で見られる)`, ...lines.slice(-limit)] : lines;
};

const scoreTable = (state: GameState, seat: number | null): string => {
  const over = isGameOver(state);
  const rows = over ? finalScores(state) : state.players.map((p) => scoreNow(state, p.seat));
  const lines = [over ? '最終得点:' : 'いま終わった場合の見込み(得点はすべて公開情報から計算できる):'];
  for (const s of rows) {
    lines.push(
      `  ${seatName(s.seat)}${s.seat === seat ? '(あなた)' : ''}: 建物${s.buildings} 住宅の補正${s.houseBonus} 道${s.roads} 公募${s.contracts} 資金${s.money} 合計${s.total}${over ? ` ${s.rank}位` : ''}`,
    );
  }
  return lines.join('\n');
};

// ---------------------------------------------------------------- 下見

const checkpointReason = (before: GameState, after: GameState): string => {
  if (before.rng.s !== after.rng.s || before.cardDeck.length !== after.cardDeck.length || before.tenantDeck.length !== after.tenantDeck.length || before.contractDeck.length !== after.contractDeck.length) {
    return '山札などから引く(非公開情報の公開)';
  }
  if (before.phase !== after.phase || before.round !== after.round) return 'フェイズが変わる(着工の宣言などが公開される)';
  return '選択待ちが他の席に移る';
};

const dryRun = (loaded: Loaded, seat: number, alternatives: string[][], ctx: Context): Result => {
  const size = loaded.state.board.size;
  const out: string[] = ['下見(記録は変えない):'];
  alternatives.forEach((ids, index) => {
    let state = loaded.state;
    const events: GameEvent[] = [];
    const pitfalls: string[] = [];
    let stop: string | null = null;
    for (const id of ids) {
      if (state.pending?.player !== seat) {
        stop = `${id} の手前で止めた: 選択待ちが${state.pending === null ? 'ない(終局)' : `${seatName(state.pending.player)}にある`}`;
        break;
      }
      if (!state.pending.options.includes(id)) {
        stop = `${id} は合法でない`;
        break;
      }
      for (const p of optionPitfalls(state, seat, id)) pitfalls.push(`${id}: ${p.message}`);
      const next = applyMove(state, id);
      if (isCheckpoint(state, next)) {
        stop = `${id} の手前で止めた: この手は下見できない(${checkpointReason(state, next)})`;
        break;
      }
      events.push(...visibleEvents(next, seat));
      state = next;
    }
    const before = loaded.state.players[seat];
    const after = state.players[seat];
    const scoreBefore = scoreNow(loaded.state, seat).total;
    const scoreAfter = scoreNow(state, seat).total;
    const delta = (a: number, b: number) => (b - a >= 0 ? `+${b - a}` : `${b - a}`);
    out.push('', `案${index + 1}: ${ids.join(' ') || '(手なし)'}`);
    for (const e of events) out.push(`  ${eventText(ctx.data, size, e)}`);
    if (before !== undefined && after !== undefined) {
      out.push(
        `  資金 ${before.money}→${after.money}(${delta(before.money, after.money)})・行動力 ${before.ap}→${after.ap}・手札 ${before.hand.length}→${after.hand.length}枚・得点の見込み ${scoreBefore}→${scoreAfter}(${delta(scoreBefore, scoreAfter)})`,
      );
    }
    for (const p of pitfalls) out.push(`  ⚠ ${p}`);
    for (const p of standingPitfalls(state, seat)) out.push(`  ⚠ (この後) ${p.message}`);
    if (stop !== null) out.push(`  ${stop}`);
  });
  return ok(out.join('\n'));
};

// ---------------------------------------------------------------- 各コマンド

const cmdNew = (args: Args, ctx: Context): Result => {
  const players = intValue(args, 'players');
  if (players !== 3 && players !== 4) return fail('--players は 3 か 4 である');
  const seed = intValue(args, 'seed') ?? ctx.randomSeed();
  const name = Store.checkName(args.values.get('game') ?? 'default');
  if (ctx.store.exists(name) && !args.bools.has('force')) {
    return fail(`対局 ${name} はすでにある。続けるなら resume --game ${name}、作り直すなら --force を付ける`);
  }
  const record = createRecord(players, seed, ctx.data);
  const state = createGame({ players, data: ctx.data }, seed);
  ctx.store.save(name, record, null);
  ctx.store.setCurrent(name);
  return ok(
    `対局 ${name} を作った(${players}人、シード ${seed}、データの版 ${record.dataVersion})。\n最初の選択待ち: ${seatName(state.pending?.player ?? -1)}`,
  );
};

const cmdMove = async (args: Args, ctx: Context): Promise<Result> => {
  const first = load(args, ctx);
  const seat = seatOf(args, first.state) as number;
  if (args.bools.has('dry-run')) return dryRun(first, seat, args.alternatives, ctx);
  if (args.alternatives.length > 1) return fail('--or は --dry-run と併せて使う');
  const ids = args.alternatives[0] ?? [];
  if (ids.length === 0) return fail('選択肢ID を1つ以上指定する');

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const loaded = attempt === 0 ? first : load(args, ctx);
    const expected = loaded.record.moves.length;
    let { record, state } = loaded;
    const lines: string[] = [];
    let error: string | null = null;
    let applied = 0;
    for (const id of ids) {
      if (state.pending === null) {
        error = `${id}: 対局は終わっている`;
        break;
      }
      if (state.pending.player !== seat) {
        // 入居の終了やパスが自動で済んでいたなら、続けて打った stop・pass は打たなくてよかっただけである。
        if (applied > 0 && (id === 'stop' || id === 'pass')) {
          lines.push(`${id} は打たなかった: 迎えられる組がなくなり、自動で済んでいた`);
          continue;
        }
        error = `${id}: 選択待ちは${seatName(state.pending.player)}にあり、${seatName(seat)}の番ではない`;
        break;
      }
      try {
        const label = state.pending.options.includes(id) ? labelOf(state, id) : id;
        ({ record, state } = recordMove(record, state, id));
        applied += 1;
        lines.push(`打った: ${id} — ${label}`);
        for (const e of visibleEvents(state, seat)) lines.push(`  ${eventText(ctx.data, state.board.size, e)}`);
      } catch (e) {
        error = `${id}: ${e instanceof Error ? e.message : String(e)}`;
        break;
      }
    }
    if (applied > 0) {
      try {
        ctx.store.save(loaded.name, record, expected);
      } catch (e) {
        if (e instanceof ConflictError) continue; // 他の席が先に書いた。読み直してやり直す。
        throw e;
      }
    }
    const after: Loaded = { name: loaded.name, record, state };
    if (error !== null) {
      lines.push(`止まった: ${applied + 1}手目 ${error}`, `それまでの ${applied} 手は打った(記録は ${record.moves.length} 手)。`);
    }
    if (error === null && args.bools.has('then-wait')) {
      const waited = await cmdWait(args, ctx);
      return { code: waited.code, out: `${lines.join('\n')}\n\n${waited.out}` };
    }
    if (state.pending?.player === seat) lines.push('', show(after, seat, ctx, args));
    else if (state.pending === null) lines.push('', '終局した。', scoreTable(state, seat));
    else lines.push(`選択待ちは${seatName(state.pending.player)}に移った。自分の番を待つなら wait --seat ${seat}。`);
    return { code: error === null ? 0 : 1, out: lines.join('\n') };
  }
  return fail('他の席の書き込みと何度もぶつかった。もう一度打つ');
};

const cmdWait = async (args: Args, ctx: Context): Promise<Result> => {
  const timeoutSec = intValue(args, 'timeout') ?? 600;
  const start = ctx.now();
  for (;;) {
    const loaded = load(args, ctx);
    const seat = seatOf(args, loaded.state) as number;
    if (loaded.state.pending === null) {
      const since = eventsSinceOwnMove(loaded.record, seat, ctx.data);
      const head = since.length === 0 ? '' : `あなたの前の手から後の出来事:\n${since.map((l) => `  ${l}`).join('\n')}\n\n`;
      return ok(`${head}終局した。\n${scoreTable(loaded.state, seat)}`);
    }
    if (loaded.state.pending.player === seat) {
      const since = eventsSinceOwnMove(loaded.record, seat, ctx.data);
      const head = since.length === 0 ? '' : `あなたの前の手から後の出来事:\n${since.map((l) => `  ${l}`).join('\n')}\n\n`;
      return ok(`${head}${show(loaded, seat, ctx, args)}`);
    }
    if (ctx.now() - start >= timeoutSec * 1000) {
      return fail(
        `時間切れ(${timeoutSec}秒)。いまはラウンド${loaded.state.round}・${PHASE_NAME[loaded.state.phase]}で、選択待ちは${seatName(loaded.state.pending.player)}にある。最後の手から約${Math.max(0, Math.round((ctx.now() - ctx.store.modifiedAt(loaded.name)) / 60000))}分たっている。`,
        2,
      );
    }
    await ctx.sleep(300);
  }
};

const cmdUndo = (args: Args, ctx: Context): Result => {
  const loaded = load(args, ctx);
  const seat = seatOf(args, loaded.state) as number;
  const last = loaded.record.moves.at(-1);
  if (last === undefined) return fail('取り消せる手がない');
  if (last.seat !== seat) return fail(`直前の手は${seatName(last.seat)}の手であり、取り消せない`);
  const rest: ReplayRecord = { ...loaded.record, moves: loaded.record.moves.slice(0, -1) };
  const before = stateOfRecord(rest, ctx.data);
  if (isCheckpoint(before, applyMove(before, last.option))) {
    return fail(`直前の手 ${last.option} はチェックポイント(${checkpointReason(before, applyMove(before, last.option))})なので取り消せない`);
  }
  ctx.store.save(loaded.name, rest, loaded.record.moves.length);
  return ok(`取り消した: ${last.option}\n\n${show({ ...loaded, record: rest, state: before }, seat, ctx, args)}`);
};

const cmdLog = (args: Args, ctx: Context): Result => {
  const { record } = load(args, ctx);
  if (record.dataVersion !== dataVersionOf(ctx.data)) return fail('記録のデータの版が違う');
  let state = createGame({ players: record.config.players, data: ctx.data }, record.seed);
  const seat = seatOf(args, state, false);
  const round = intValue(args, 'round');
  const lines: string[] = [];
  let current = 1;
  const take = (s: GameState) => {
    for (const e of s.events) {
      if (e.type === 'phase') current = e.round;
      if (e.visibleTo !== 'all' && e.visibleTo !== seat) continue;
      if (round !== undefined && current !== round) continue;
      lines.push(eventText(ctx.data, s.board.size, e));
    }
  };
  take(state);
  for (const move of record.moves) {
    state = applyMove(state, move.option);
    take(state);
  }
  return ok(lines.join('\n') || '(出来事がない)');
};

const cmdResume = (args: Args, ctx: Context): Result => {
  const name = args.values.get('game');
  if (name === undefined) return fail('resume --game <名前> で対局を指定する');
  const loaded = load(args, ctx);
  ctx.store.setCurrent(loaded.name);
  const p = loaded.state.pending;
  return ok(
    `対局 ${loaded.name} を再開した(${loaded.state.players.length}人、${loaded.record.moves.length}手、ラウンド ${loaded.state.round})。` +
      (p === null ? '終局している。' : `選択待ち: ${seatName(p.player)}`),
  );
};

const cmdExport = (args: Args, ctx: Context): Result => {
  const loaded = load(args, ctx);
  if (!isGameOver(loaded.state) && !args.bools.has('force')) return fail('対局が終わっていない。途中の記録を写すなら --force を付ける');
  const path = `${ctx.exportDir}/${loaded.name}.json`;
  ctx.writeFile(path, `${JSON.stringify(loaded.record, null, 1)}\n`);
  return ok(`記録を ${path} に写した。`);
};

export const runCommand = async (argv: readonly string[], ctx: Context): Promise<Result> => {
  try {
    const args = parseArgs(argv);
    if (args.command === '' || args.command === 'help' || args.bools.has('help')) return ok(HELP);
    switch (args.command) {
      case 'new':
        return cmdNew(args, ctx);
      case 'show': {
        const loaded = load(args, ctx);
        return ok(show(loaded, seatOf(args, loaded.state) as number, ctx, args));
      }
      case 'move':
        return await cmdMove(args, ctx);
      case 'wait':
        return await cmdWait(args, ctx);
      case 'ref':
        return ok(refText(ctx.data, args.positional[0], args.positional[1]));
      case 'resume':
        return cmdResume(args, ctx);
      case 'undo':
        return cmdUndo(args, ctx);
      case 'log':
        return cmdLog(args, ctx);
      case 'score': {
        const loaded = load(args, ctx);
        return ok(scoreTable(loaded.state, seatOf(args, loaded.state, false)));
      }
      case 'export':
        return cmdExport(args, ctx);
      default:
        return fail(`知らないコマンドである: ${args.command}\n\n${HELP}`);
    }
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e));
  }
};
