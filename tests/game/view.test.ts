import { describe, expect, it } from 'vitest';
import { applyMove, createGame, viewFor } from '../../src/game';
import type { GameState } from '../../src/game';
import { FIXTURE_DATA } from '../fixtures/data';

/** 先頭の席に、手札のカードで建物を2つ描かせる。 */
const midDesign = (): GameState => {
  let s = createGame({ players: 4, data: FIXTURE_DATA }, 11);
  const first = s.pending?.player as number;
  for (let i = 0; i < 2; i += 1) {
    const draw = s.pending?.options.find((o) => o.startsWith('draw:'));
    if (draw === undefined) throw new Error('描ける建物がない');
    s = applyMove(s, draw);
  }
  expect(s.pending?.player).toBe(first);
  return s;
};

const hiddenIdsOf = (s: GameState, seat: number): string[] => {
  const p = s.players[seat];
  if (p === undefined) return [];
  return [...p.hand, ...p.plan.map((i) => (i.kind === 'building' ? i.cardId : '')), ...p.drafts.map((d) => d.cardId)].filter(
    (x) => x !== '',
  );
};

describe('公開情報と非公開情報(12章)', () => {
  // rules.md v0.1 12.2: 他の席の手札・図面・設計中の建物の中身を含まない。
  it('他の席のカードの個体IDと図面の中身を含まない', () => {
    const s = midDesign();
    const designer = s.pending?.player as number;
    for (const viewer of [-1, ...s.players.map((p) => p.seat)]) {
      const json = JSON.stringify(viewFor(s, viewer));
      for (const seat of s.players.map((p) => p.seat)) {
        if (seat === viewer) continue;
        for (const id of hiddenIdsOf(s, seat)) expect(json, `viewer ${viewer} sees ${id}`).not.toContain(`"${id}"`);
        for (const item of s.players[seat]?.plan ?? []) expect(json).not.toContain(`"${item.id}"`);
      }
    }
    // 本人には見える。
    const own = JSON.stringify(viewFor(s, designer));
    for (const id of hiddenIdsOf(s, designer)) expect(own).toContain(`"${id}"`);
  });

  // rules.md v0.1 12.3: 山札と入居者の山の並び、伏せてある公募を含まない。
  it('山の並びと伏せてある公募を含まない', () => {
    const s = midDesign();
    for (const viewer of [-1, 0, 1, 2, 3]) {
      const json = JSON.stringify(viewFor(s, viewer));
      for (const id of [...s.cardDeck, ...s.tenantDeck, ...s.contractDeck]) expect(json).not.toContain(`"${id}"`);
    }
  });

  // decisions.md I-001: 設計フェイズの間、他の席の数はフェイズ開始時の値を見せる。宣言は公開まで見せない(12.2)。
  it('設計フェイズの間の数と宣言', () => {
    let s = midDesign();
    const designer = s.pending?.player as number;
    s = applyMove(s, 'declare');
    const other = (designer + 1) % 4;
    const seen = viewFor(s, other).players[designer];
    expect(seen).toMatchObject({ handCount: 7, planCount: 0, draftCount: 0, declared: null });
    const self = viewFor(s, designer).players[designer];
    expect(self?.handCount).toBe(5);
    expect(self?.declared).toBe(true);
    // 選択肢は本人にだけ見せる。
    expect(viewFor(s, other).pending?.options).toBeNull();
    expect(viewFor(s, designer).pending?.options?.length).toBeGreaterThan(0);
  });
});
