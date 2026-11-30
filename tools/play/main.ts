// npm run play -- <コマンド> の入口である。記録は .play/ に置く。
import { randomInt } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { GAME_DATA } from '../../src/data';
import { runCommand } from './commands';
import { Store } from './store';

const result = await runCommand(process.argv.slice(2), {
  store: new Store(resolve('.play')),
  exportDir: resolve('docs/playtest/records'),
  data: GAME_DATA,
  randomSeed: () => randomInt(2 ** 31 - 1),
  now: () => Date.now(),
  sleep: (ms) => new Promise((done) => setTimeout(done, ms)),
  writeFile: (path, text) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  },
});
process.stdout.write(`${result.out}\n`);
process.exitCode = result.code;
