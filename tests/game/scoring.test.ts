import { describe, expect, it } from 'vitest';
import { finalScores, scoreNow } from '../../src/game';
import { putBuilding, putRoad, setupGame } from './helpers';

describe('得点(11章)', () => {
  // rules.md v0.1 11.2、11.4、11.6、decisions.md R-020。
  it('建物・道・資金', () => {
    const s = setupGame();
    putRoad(s, 'b1', 0);
    putRoad(s, 'b2', 0);
    putBuilding(s, 'a2', 0, 'nagaya#1', ['student#1']); // 入居者あり: 2点
    putBuilding(s, 'a3', 0, 'nagaya#2'); // 入居者なし: 0点(11.2)
    putBuilding(s, 'b3', 1, 'park#1'); // 公共: 入居者なしでも1点(11.2)
    // b2 の道: 隣接する a2(建物)・b3(建物)で2点。b1 の道(隣接する道)と c2(川)は数えない。
    // b1 の道: 隣接する駅 a1・道 b2・川 c1 は数えない(R-020)。
    expect(scoreNow(s, 0)).toEqual({ seat: 0, buildings: 2, houseBonus: 0, roads: 2, contracts: 0, money: 2, total: 6, rank: 1 });
    expect(scoreNow(s, 1)).toMatchObject({ buildings: 1, roads: 0, money: 2, total: 3 });
  });

  // rules.md v0.1 11.6: 資金3につき1点。端数は切り捨てる。
  it('資金の換算は切り捨て', () => {
    const s = setupGame();
    (s.players[0] as { money: number }).money = 11;
    expect(scoreNow(s, 0).money).toBe(3);
  });

  // rules.md v0.1 11.7: 合計 → 資金 → 終了時の受付順。
  it('同点の順位', () => {
    const s = setupGame();
    s.phase = 'over';
    s.order = [2, 1, 0];
    // 席0: 資金9(3点)。席1: 資金11(3点)。席2: 資金9(3点)。
    (s.players[0] as { money: number }).money = 9;
    (s.players[1] as { money: number }).money = 11;
    (s.players[2] as { money: number }).money = 9;
    const scores = finalScores(s);
    expect(scores.map((x) => x.total)).toEqual([3, 3, 3]);
    // 席1が資金で最上位。席0と席2は資金も同じで、受付順が前の席2が上位。
    expect(scores.map((x) => x.rank)).toEqual([3, 1, 2]);
  });

  it('終局前の finalScores は例外', () => {
    expect(() => finalScores(setupGame())).toThrow();
  });
});
