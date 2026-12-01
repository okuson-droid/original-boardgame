// 対局の記録の保存である。記録は <dir>/<名前>.json に ReplayRecord の形で置く。
// 複数の席を別々のプロセスが打つので、書き込みはロックの中で行い、手数を確かめてから置き換える。
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReplayRecord } from '../../src/game';

/** 書き込みの前に手数が食い違った(他の席が先に打った)。 */
export class ConflictError extends Error {
  constructor(expected: number, actual: number) {
    super(`記録の手数が ${expected} から ${actual} に変わっていた`);
    this.name = 'ConflictError';
  }
}

const NAME_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const LOCK_STALE_MS = 10_000;

const sleepSync = (ms: number): void => {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
};

export class Store {
  readonly dir: string;

  constructor(dir: string) {
    this.dir = dir;
  }

  static checkName(name: string): string {
    if (!NAME_PATTERN.test(name)) throw new Error(`対局の名前は英数字・下線・ハイフンの64文字以内である: ${name}`);
    return name;
  }

  pathOf(name: string): string {
    return join(this.dir, `${Store.checkName(name)}.json`);
  }

  exists(name: string): boolean {
    return existsSync(this.pathOf(name));
  }

  load(name: string): ReplayRecord {
    const path = this.pathOf(name);
    if (!existsSync(path)) throw new Error(`対局 ${name} の記録がない。new で作るか、--game で名前を指定する`);
    return JSON.parse(readFileSync(path, 'utf8')) as ReplayRecord;
  }

  /** 手数が expectedMoves のままであることを確かめてから書き込む。null なら確かめない(新規作成)。 */
  save(name: string, record: ReplayRecord, expectedMoves: number | null): void {
    mkdirSync(this.dir, { recursive: true });
    this.withLock(name, () => {
      const path = this.pathOf(name);
      if (expectedMoves !== null) {
        const actual = existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as ReplayRecord).moves.length : -1;
        if (actual !== expectedMoves) throw new ConflictError(expectedMoves, actual);
      }
      const temp = `${path}.${process.pid}.tmp`;
      writeFileSync(temp, `${JSON.stringify(record, null, 1)}\n`);
      renameSync(temp, path);
    });
  }

  /** 記録を最後に書いた時刻(ミリ秒)。 */
  modifiedAt(name: string): number {
    return statSync(this.pathOf(name)).mtimeMs;
  }

  /** 名前を省いたときに使う対局の名前。 */
  currentName(): string {
    const path = join(this.dir, 'current');
    return existsSync(path) ? readFileSync(path, 'utf8').trim() : 'default';
  }

  setCurrent(name: string): void {
    mkdirSync(this.dir, { recursive: true });
    writeFileSync(join(this.dir, 'current'), `${Store.checkName(name)}\n`);
  }

  private withLock<T>(name: string, body: () => T): T {
    const lock = `${this.pathOf(name)}.lock`;
    for (let attempt = 0; ; attempt += 1) {
      try {
        closeSync(openSync(lock, 'wx'));
        break;
      } catch {
        // 古いロック(落ちたプロセスが残したもの)は消す。
        try {
          if (Date.now() - statSync(lock).mtimeMs > LOCK_STALE_MS) rmSync(lock, { force: true });
        } catch {
          // ロックがすでに消えていれば、次の試行で取れる。
        }
        if (attempt > 200) throw new Error(`記録のロックを取れない: ${lock}`);
        sleepSync(25);
      }
    }
    try {
      return body();
    } finally {
      rmSync(lock, { force: true });
    }
  }
}
