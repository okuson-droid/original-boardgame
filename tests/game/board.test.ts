import { describe, expect, it } from 'vitest';
import { generateBoard, validateBoard } from '../../src/game/board';
import { createRng } from '../../src/game/rng';
import { boardFromRows } from './helpers';

describe('盤面の生成', () => {
  // rules.md v0.1 3.3.2 (a)〜(g): 3人と4人それぞれ200個の種で条件をすべて満たす。
  for (const players of [3, 4] as const) {
    it(`${players}人: 200個の種で 3.3.2 の条件をすべて満たす`, () => {
      for (let seed = 0; seed < 200; seed += 1) {
        const board = generateBoard(players, createRng(seed));
        expect(validateBoard(board, players), `seed ${seed}`).toEqual([]);
        expect(board.size).toBe(players === 3 ? 9 : 10); // 3.1.1
      }
    });
  }

  // rules.md v0.1 3.3.1: 同じ種からは同じ盤面ができる。
  it('同じ種から同じ盤面ができ、違う種からは違う盤面ができる', () => {
    expect(generateBoard(4, createRng(42))).toEqual(generateBoard(4, createRng(42)));
    expect(generateBoard(4, createRng(42))).not.toEqual(generateBoard(4, createRng(43)));
  });

  // rules.md v0.1 3.3.2: 検査が条件違反を見つけることを、手で組んだ盤面で確かめる。
  it('条件を満たさない盤面を見つける', () => {
    const bad = boardFromRows([
      'S . . . . . . . .',
      '. . . . . . . . .',
      '. . . . . . . . .',
      '. . . . . . . . .',
      '. . . . . . . . .',
      '. . . . . . . . .',
      '. . . . . . . . .',
      '. . . . . . . . .',
      '. . . . . . . . S',
    ]);
    const failures = validateBoard(bad, 3);
    expect(failures).toEqual(expect.arrayContaining(['a', 'b', 'c', 'e', 'f']));
  });
});
