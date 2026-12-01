// 早見表・一覧・思考時間の純粋関数のテストである。
import { describe, expect, it } from 'vitest';
import { advanceClock, designRemaining, formatDuration, startClock, thinkingTime } from '../../src/ui/clock';
import { filterCards, filterContracts, filterTenants, quickReference } from '../../src/ui/reference';
import { FULL_DATA } from '../fixtures/data/full';

describe('早見表', () => {
  it('数値はデータから組み立てる(データを変えると文も変わる)', () => {
    const changed = { ...FULL_DATA, constants: { ...FULL_DATA.constants, bridgeCost: 9, contractPoints: 7, moneyPointsMax: 0 } };
    const text = JSON.stringify(quickReference(changed));
    expect(text).toContain('"value":"9(3.4)"');
    expect(text).toContain('1件7点');
    expect(text).toContain('上限なし');
  });
});

describe('一覧', () => {
  it('名前・文で検索し、種類で絞り込める', () => {
    expect(filterCards(FULL_DATA, '', 'all')).toHaveLength(FULL_DATA.cards.length);
    expect(filterCards(FULL_DATA, '', 'house').every((c) => c.category === 'house')).toBe(true);
    expect(filterCards(FULL_DATA, '長屋', 'all').map((c) => c.key)).toContain('nagaya');
    expect(filterCards(FULL_DATA, '長屋', 'factory')).toEqual([]);
    expect(filterTenants(FULL_DATA, '', 'resident').every((t) => t.tenantType === 'resident')).toBe(true);
    expect(filterTenants(FULL_DATA, '学生', 'all').map((t) => t.key)).toContain('student');
    expect(filterContracts(FULL_DATA, '駅').length).toBeGreaterThan(0);
    expect(filterContracts(FULL_DATA, 'どれにも当たらない文')).toEqual([]);
  });
});

describe('思考時間と制限時間', () => {
  const turn = (seat: number | null, round = 1, designing = true) => ({ seat, round, designing });

  it('選んでいた時間を、その席に足す', () => {
    let c = startClock(3, turn(0), 1_000);
    c = advanceClock(c, turn(1), 4_000);
    c = advanceClock(c, turn(0), 9_000);
    expect(thinkingTime(c, 0, 10_000)).toBe(3_000 + 1_000);
    expect(thinkingTime(c, 1, 10_000)).toBe(5_000);
    expect(thinkingTime(c, 2, 10_000)).toBe(0);
  });

  it('設計フェイズの残りはラウンドごとに戻り、設計フェイズの外では出さない', () => {
    let c = startClock(3, turn(0), 0);
    expect(designRemaining(c, 0, 60_000, 300_000)).toBe(240_000);
    c = advanceClock(c, turn(1, 1, false), 100_000);
    expect(designRemaining(c, 0, 100_000, 300_000)).toBeNull();
    c = advanceClock(c, turn(0, 2, true), 120_000);
    expect(designRemaining(c, 0, 120_000, 300_000)).toBe(300_000);
    expect(designRemaining(c, 0, 450_000, 300_000)).toBe(-30_000);
  });

  it('保存した合計から続けられ、人数が違えば0から始める', () => {
    expect(startClock(3, turn(0), 0, [1, 2, 3]).totals).toEqual([1, 2, 3]);
    expect(startClock(3, turn(0), 0, [1, 2]).totals).toEqual([0, 0, 0]);
  });

  it('分:秒で表す', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(65_400)).toBe('1:05');
    expect(formatDuration(-30_000)).toBe('−0:30');
  });
});
