// いまの src/data/ での検査(npm run test:live)である。データを調整すると結果が変わりうるので、
// npm test とは分け、CI では走らせるが公開を止める条件にしない(指示書 03)。
import { describe, it } from 'vitest';
import { GAME_DATA } from '../../src/data';
import { playout } from '../game/playout';

const GAMES = 50;

describe('いまのデータでの乱択プレイアウト', () => {
  for (const players of [3, 4] as const) {
    it(`${players}人で${GAMES}局`, () => {
      for (let seed = 0; seed < GAMES; seed += 1) playout({ players, data: GAME_DATA }, seed);
    }, 120_000);
  }
});
