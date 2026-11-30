// 対話プレイのコマンドのテスト用の補助である。記録は一時ディレクトリに置き、時計と待ちは偽物にする。
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { GAME_DATA } from '../../src/data';
import { runCommand, type Context, type Result } from '../../tools/play/commands';
import { Store } from '../../tools/play/store';

export type TestContext = Context & { clock: { now: number }; dir: string };

export const makeContext = (): TestContext => {
  const dir = mkdtempSync(join(tmpdir(), 'play-'));
  const clock = { now: 0 };
  return {
    dir,
    clock,
    store: new Store(join(dir, '.play')),
    exportDir: join(dir, 'records'),
    data: GAME_DATA,
    randomSeed: () => 12345,
    now: () => clock.now,
    sleep: async (ms) => {
      clock.now += ms;
    },
    writeFile: (path, text) => {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text);
    },
  };
};

export const run = (ctx: Context, line: string | string[]): Promise<Result> =>
  runCommand(typeof line === 'string' ? line.split(' ').filter((x) => x !== '') : line, ctx);

/** show --full の出力から選択肢の ID を取り出す。 */
export const optionIdsOf = (out: string): string[] => {
  const start = out.indexOf('\n選択肢(');
  if (start < 0) return [];
  return out
    .slice(start)
    .split('\n')
    .slice(1)
    .map((line) => /^ {2}(\S+) — /.exec(line)?.[1])
    .filter((x): x is string => x !== undefined);
};
