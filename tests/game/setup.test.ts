import { describe, expect, it } from 'vitest';
import { createGame } from '../../src/game';
import { FIXTURE_DATA } from '../fixtures/data';

const totalCards = FIXTURE_DATA.cards.reduce((a, c) => a + c.copies, 0);
const totalTenants = FIXTURE_DATA.tenants.reduce((a, t) => a + t.copies, 0);

describe('準備', () => {
  for (const players of [3, 4] as const) {
    // rules.md v0.1 4.2〜4.6
    it(`${players}人: 資金・手札・募集・予告・公募の枚数`, () => {
      const s = createGame({ players, data: FIXTURE_DATA }, 7);
      expect(s.players.map((p) => p.money)).toEqual(Array(players).fill(8)); // 4.2
      expect(s.players.map((p) => p.hand.length)).toEqual(Array(players).fill(7)); // 4.6
      expect(s.cardDeck).toHaveLength(totalCards - 7 * players);
      expect(s.recruit).toHaveLength(players); // 4.5
      expect(s.preview).toHaveLength(players);
      expect(s.tenantDeck).toHaveLength(totalTenants - 2 * players);
      expect(s.openContracts).toHaveLength(2); // 4.4
      expect(s.contractDeck).toHaveLength(6);
      expect([...s.order].sort()).toEqual(Array.from({ length: players }, (_, i) => i)); // 4.3
      expect(s.round).toBe(1);
      expect(s.phase).toBe('design');
      expect(s.pending?.kind).toBe('design');
      expect(s.pending?.player).toBe(s.order[0]); // decisions.md I-001
    });
  }

  // rules.md v0.1 3.3.1: 同じ種からは同じ対局が始まる。
  it('同じ種から同じ状態ができる', () => {
    expect(createGame({ players: 4, data: FIXTURE_DATA }, 3)).toEqual(createGame({ players: 4, data: FIXTURE_DATA }, 3));
  });
});
