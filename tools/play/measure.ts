// npm run play:measure: 出力の量を数える道具である。
// 固定のシードの対局を乱択で最後まで進め、選択待ちの席の show の出力の文字数を、選択待ちの種類ごとに平均と最大で出す。
// 出力の形を変えるときは、前後でこの結果を比べる。
import { GAME_DATA } from '../../src/data';
import { applyMove, createGame, isGameOver, type PendingKind } from '../../src/game';
import { createRng, nextInt } from '../../src/game/rng';
import { renderShow } from './render';

type Stat = { count: number; total: number; max: number };

export const measure = (players: 3 | 4, seed: number, mode: 'short' | 'full' | 'brief'): Map<PendingKind, Stat> => {
  const stats = new Map<PendingKind, Stat>();
  const rng = createRng(seed * 7919 + 17);
  let state = createGame({ players, data: GAME_DATA }, seed);
  while (!isGameOver(state) && state.pending !== null) {
    const { player, kind, options } = state.pending;
    const length = renderShow(state, player, GAME_DATA, { full: mode === 'full', brief: mode === 'brief' }).length;
    const stat = stats.get(kind) ?? { count: 0, total: 0, max: 0 };
    stats.set(kind, { count: stat.count + 1, total: stat.total + length, max: Math.max(stat.max, length) });
    const withoutCancel = options.filter((o) => !o.startsWith('cancel:'));
    const pool = nextInt(rng, 10) === 0 || withoutCancel.length === 0 ? options : withoutCancel;
    state = applyMove(state, pool[nextInt(rng, pool.length)] as string);
  }
  return stats;
};

const table = (title: string, stats: Map<PendingKind, Stat>): string => {
  const rows = [...stats.entries()].map(
    ([kind, s]) => `| ${kind} | ${s.count} | ${Math.round(s.total / s.count)} | ${s.max} |`,
  );
  return [`### ${title}`, '', '| 選択待ち | 回数 | 平均(文字) | 最大(文字) |', '| --- | --- | --- | --- |', ...rows].join('\n');
};

const isMain = process.argv[1]?.endsWith('measure.ts') ?? false;
if (isMain) {
  const out: string[] = [];
  for (const [players, seed] of [
    [3, 1],
    [4, 2],
  ] as const) {
    out.push(table(`${players}人・シード ${seed}・短い形`, measure(players, seed, 'short')), '');
    out.push(table(`${players}人・シード ${seed}・--brief`, measure(players, seed, 'brief')), '');
    out.push(table(`${players}人・シード ${seed}・--full`, measure(players, seed, 'full')), '');
  }
  process.stdout.write(`${out.join('\n')}`);
}
