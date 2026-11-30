// 性質テストである。固定データ(第2段階の条件のないデータと、第3段階の全データの写し)で乱択プレイアウトを走らせる。
import { describe, expect, it } from 'vitest';
import type { GameData } from '../../src/data';
import { applyMove, replay } from '../../src/game';
import type { GameState } from '../../src/game';
import { FIXTURE_DATA } from '../fixtures/data';
import { FULL_DATA } from '../fixtures/data/full';
import { playout } from './playout';

const GAMES = 100;


const DATASETS: [name: string, data: GameData][] = [
  ['条件のない固定データ', FIXTURE_DATA],
  ['全データの写し', FULL_DATA],
];

describe('性質テスト', () => {
  for (const [name, data] of DATASETS) for (const players of [3, 4] as const) {
    it(`${name}・${players}人で${GAMES}局の乱択プレイアウト`, () => {
      const config = { players, data };
      for (let seed = 0; seed < GAMES; seed += 1) {
        const { final, moves, snapshots } = playout(config, seed);
        // replay の結果が、対局中に得た最終の state と一致する。
        expect(replay(config, seed, moves)).toEqual(final);
        // 途中の state を JSON にして読み戻しても、その後の進行が変わらない。
        for (const { index, json } of snapshots) {
          const resumed = moves.slice(index).reduce((s, m) => applyMove(s, m), JSON.parse(json) as GameState);
          expect(JSON.stringify(resumed)).toBe(JSON.stringify(final));
        }
      }
    }, 120_000);
  }
});
