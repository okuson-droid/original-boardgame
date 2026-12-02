// 所作の対応表・確認・設定のテストである。固定データで乱択プレイアウトを流し、すべての合法手に所作があることを確かめる。
import { describe, expect, it } from 'vitest';
import { applyMove, createGame, getOptions, isGameOver, type GameState } from '../../src/game';
import { createRng, nextInt } from '../../src/game/rng';
import { cautionFor } from '../../src/ui/confirm';
import { activeCells, gestureOf, liftables, optionAtCell } from '../../src/ui/gestures';
import { DEFAULT_SETTINGS, loadSettings, parseHash, saveSettings } from '../../src/ui/settings';
import { FULL_DATA } from '../fixtures/data/full';

const playouts = function* (games: number, players: 3 | 4): Generator<GameState> {
  for (let seed = 0; seed < games; seed += 1) {
    const rng = createRng(seed * 31 + 7);
    let state = createGame({ players, data: FULL_DATA }, seed);
    while (!isGameOver(state)) {
      yield state;
      const options = getOptions(state).map((o) => o.id);
      const pool = options.filter((o) => !o.startsWith('cancel:'));
      const pick = (pool.length > 0 ? pool : options)[nextInt(rng, (pool.length > 0 ? pool : options).length)] as string;
      state = applyMove(state, pick);
    }
  }
};

describe('所作の対応表', () => {
  for (const players of [3, 4] as const) {
    it(`${players}人の乱択プレイアウトで、すべての合法手に所作があり、所作から手が一意に決まる`, () => {
      for (const state of playouts(20, players)) {
        const options = state.pending?.options ?? [];
        const lifts = [null, ...liftables(state, options)];
        for (const option of options) {
          const g = gestureOf(state, option);
          expect(g, option).not.toBeNull();
          if (g?.kind === 'cell') expect(optionAtCell(state, options, null, g.cell)).toBe(option);
          if (g?.kind === 'place') {
            expect(optionAtCell(state, options, g.lift, g.cell)).toBe(option);
            expect(activeCells(state, options, g.lift).has(g.cell)).toBe(true);
          }
        }
        // 光る区画は、押せば必ず手になる。
        for (const lift of lifts) {
          for (const cell of activeCells(state, options, lift)) expect(optionAtCell(state, options, lift, cell)).not.toBeNull();
        }
      }
    }, 120_000);
  }
});

describe('選ぶ前の確認', () => {
  it('番が次の人に移る「設計を終える」は取り消せない手として確かめ、使い残しの行動力を添える', () => {
    const state = createGame({ players: 3, data: FULL_DATA }, 5);
    const caution = cautionFor(state, 'done');
    expect(caution.irreversible).toBe(true);
    expect(caution.messages.some((m) => m.includes('行動力'))).toBe(true);
    expect(caution.messages.some((m) => m.includes('まだ選べる手'))).toBe(true);
  });

  it('設計の途中の道は確認しない', () => {
    const state = createGame({ players: 3, data: FULL_DATA }, 5);
    const road = state.pending?.options.find((o) => o.startsWith('road:'));
    if (road === undefined) throw new Error('道の候補がない');
    expect(cautionFor(state, road)).toEqual({ irreversible: false, messages: [] });
  });

  it('選べない手は確認しない', () => {
    const state = createGame({ players: 3, data: FULL_DATA }, 5);
    expect(cautionFor(state, 'exec').messages).toEqual([]);
  });
});

describe('設定', () => {
  it('読み書きに失敗したら既定値で動く', () => {
    const broken = {
      getItem: () => {
        throw new Error('読めない');
      },
      setItem: () => {
        throw new Error('書けない');
      },
    };
    expect(loadSettings(broken)).toEqual(DEFAULT_SETTINGS);
    expect(() => saveSettings(broken, DEFAULT_SETTINGS)).not.toThrow();
    expect(loadSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings({ getItem: () => '{壊れた' })).toEqual(DEFAULT_SETTINGS);
  });

  it('保存した設定を読み戻せ、不正な値は既定値にする', () => {
    const map = new Map<string, string>();
    const storage = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
    saveSettings(storage, { speed: 'fast', sound: false, autoExec: true });
    expect(loadSettings(storage)).toEqual({ speed: 'fast', sound: false, autoExec: true });
    map.set([...map.keys()][0] ?? '', JSON.stringify({ speed: 'warp', sound: 1 }));
    expect(loadSettings(storage)).toEqual(DEFAULT_SETTINGS);
  });

  it('URL でシードと演出の速度を指定できる', () => {
    expect(parseHash('#seed=123&speed=none')).toEqual({ seed: 123, speed: 'none' });
    expect(parseHash('#style=b')).toEqual({ style: 'b' });
    expect(parseHash('#style=z')).toEqual({});
    expect(parseHash('#seed=abc&speed=warp')).toEqual({});
    expect(parseHash('')).toEqual({});
  });
});
