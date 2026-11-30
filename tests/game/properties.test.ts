// 第2段階の性質テストである。固定データで乱択プレイアウトを走らせる。
import { describe, expect, it } from 'vitest';
import { applyMove, createGame, getOptions, isGameOver, labelOf, replay, targetOf } from '../../src/game';
import type { GameConfig, GameState } from '../../src/game';
import { createRng, nextInt } from '../../src/game/rng';
import { FIXTURE_DATA } from '../fixtures/data';

const GAMES = 100;
const MAX_MOVES = 2000;

const totalCards = FIXTURE_DATA.cards.reduce((a, c) => a + c.copies, 0);
const totalTenants = FIXTURE_DATA.tenants.reduce((a, t) => a + t.copies, 0);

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
  s.city.filter((c) => c?.kind === 'building').length;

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

const playout = (config: GameConfig, seed: number) => {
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
  }
  return { final: state, moves, snapshots };
};

describe('性質テスト', () => {
  for (const players of [3, 4] as const) {
    it(`${players}人で${GAMES}局の乱択プレイアウト`, () => {
      const config: GameConfig = { players, data: FIXTURE_DATA };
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
