// 乱択プレイアウトと、その間に確かめる性質である。性質テストと npm run test:live が使う。
import { expect } from 'vitest';
import type { GameData } from '../../src/data';
import { applyMove, createGame, finalScores, getOptions, isGameOver, labelOf, targetOf } from '../../src/game';
import type { GameConfig, GameState } from '../../src/game';
import { createRng, nextInt } from '../../src/game/rng';

export const MAX_MOVES = 2000;

const deepFreeze = <T>(value: T): T => {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const v of Object.values(value)) deepFreeze(v);
    Object.freeze(value);
  }
  return value;
};

const countCards = (s: GameState): number =>
  s.cardDeck.length +
  s.players.reduce(
    (a, p) => a + p.hand.length + p.plan.filter((i) => i.kind === 'building').length + p.drafts.length,
    0,
  ) +
  s.city.filter((c) => c?.kind === 'building').length +
  (s.discard?.length ?? 0);

const countTenants = (s: GameState): number =>
  s.tenantDeck.length +
  s.preview.length +
  s.recruit.length +
  s.departed.length +
  s.city.reduce((a, c) => a + (c?.kind === 'building' ? c.tenants.length : 0), 0);

/** 乱択の打ち手。取り消しは 1/10 の確率でだけ候補に入れる(取り消しの往復で終わらなくなるのを避ける)。 */
const chooseMove = (rng: ReturnType<typeof createRng>, options: readonly string[]): string => {
  const withoutCancel = options.filter((o) => !o.startsWith('cancel:'));
  const pool = nextInt(rng, 10) === 0 || withoutCancel.length === 0 ? options : withoutCancel;
  return pool[nextInt(rng, pool.length)] as string;
};

export const playout = (config: GameConfig & { data: GameData }, seed: number) => {
  const totalCards = config.data.cards.reduce((a, c) => a + c.copies, 0);
  const totalTenants = config.data.tenants.reduce((a, t) => a + t.copies, 0);
  const rng = createRng(seed * 7919 + 17);
  let state = createGame(config, seed);
  const moves: string[] = [];
  const snapshots: { index: number; json: string }[] = [];
  while (!isGameOver(state)) {
    const options = getOptions(state);
    expect(options.length, `seed ${seed} move ${moves.length}`).toBeGreaterThan(0);
    const id = chooseMove(rng, options.map((o) => o.id));
    for (const { id: o } of options) {
      expect(targetOf(state, o), o).not.toBeNull();
      expect(labelOf(state, o), o).not.toBe('');
    }
    if (moves.length === 40) snapshots.push({ index: moves.length, json: JSON.stringify(state) });
    const before = deepFreeze(state);
    state = applyMove(before, id);
    moves.push(id);
    expect(moves.length).toBeLessThanOrEqual(MAX_MOVES);
    for (const p of state.players) expect(p.money).toBeGreaterThanOrEqual(0);
    expect(countCards(state)).toBe(totalCards);
    expect(countTenants(state)).toBe(totalTenants);
    // 3.7.2: 公募を得た席の合計は、公開された公募の数を超えない。同じ公募を2人が得ない。
    const gained = state.players.flatMap((p) => p.contracts);
    expect(new Set(gained).size).toBe(gained.length);
    expect(gained.length).toBeLessThanOrEqual(state.openContracts.length);
    expect(Object.keys(state.contractOwners).sort()).toEqual([...gained].sort());
  }
  // 11章: 内訳の合計が合計の欄と一致する。順位は1から人数までの並べ替えである。
  const scores = finalScores(state);
  for (const x of scores) expect(x.buildings + x.houseBonus + x.roads + x.contracts + x.money).toBe(x.total);
  expect(scores.map((x) => x.rank).sort()).toEqual(scores.map((_, i) => i + 1));
  return { final: state, moves, snapshots };
};

