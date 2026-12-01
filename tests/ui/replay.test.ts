// 記録の読み込みと再生の索引のテストである。固定データで、AI どうしの1局を記録にして確かめる。
import { describe, expect, it } from 'vitest';
import { chooseMove, PROFILES } from '../../src/ai/agent';
import { dataVersionOf } from '../../src/data';
import { applyMove, createGame, createRecord, isGameOver, type ReplayRecord } from '../../src/game';
import { buildIndex, INDEX_EVERY, nextRound, parseRecord, prevRound, roundStarts, stateAt, turnMoves } from '../../src/ui/replay';
import { FULL_DATA } from '../fixtures/data/full';

const fullGame = (seed: number): ReplayRecord => {
  let state = createGame({ players: 3, data: FULL_DATA }, seed);
  const record = createRecord(3, seed, FULL_DATA);
  const moves: { seat: number; option: string }[] = [];
  const profile = PROFILES.balanced;
  if (profile === undefined) throw new Error('打ち手がない');
  while (!isGameOver(state)) {
    const seat = state.pending?.player ?? -1;
    const option = chooseMove(state, profile, { s: seed + moves.length });
    moves.push({ seat, option });
    state = applyMove(state, option);
  }
  return { ...record, moves };
};

const RECORD = fullGame(11);

describe('記録の読み込み', () => {
  it('対話プレイの記録と、画面の保存の形の両方を読める', () => {
    const text = JSON.stringify(RECORD);
    expect(parseRecord(text)).toEqual({ record: RECORD });
    expect(parseRecord(JSON.stringify({ format: 1, setup: {}, record: RECORD }))).toEqual({ record: RECORD });
  });

  it('形の違うものは理由を返す', () => {
    expect(parseRecord('{壊れた')).toHaveProperty('error');
    expect(parseRecord(JSON.stringify({ ...RECORD, format: 2 }))).toHaveProperty('error');
    expect(parseRecord(JSON.stringify({ ...RECORD, config: { players: 5 } }))).toHaveProperty('error');
    expect(parseRecord(JSON.stringify({ ...RECORD, moves: [{ seat: 'a' }] }))).toHaveProperty('error');
  });
});

describe('再生の索引', () => {
  const index = buildIndex(RECORD, FULL_DATA);

  it('最後まで再生でき、データの版が合う', () => {
    expect(index.playable).toBe(RECORD.moves.length);
    expect(index.stopReason).toBeNull();
    expect(index.versionMatches).toBe(true);
    expect(index.checkpoints).toHaveLength(Math.floor(RECORD.moves.length / INDEX_EVERY) + 1);
    expect(isGameOver(stateAt(index, index.playable))).toBe(true);
  });

  it('どの手数の局面も、最初から順に再生した局面と同じ', () => {
    let state = createGame({ players: 3, data: FULL_DATA }, RECORD.seed);
    for (let k = 0; k <= index.playable; k += 1) {
      if (k % 7 === 0 || k === index.playable) expect(stateAt(index, k)).toEqual(state);
      const move = RECORD.moves[k];
      if (move !== undefined) state = applyMove(state, move.option);
    }
  });

  it('範囲の外の手数は端に寄せる', () => {
    expect(stateAt(index, -5)).toEqual(stateAt(index, 0));
    expect(stateAt(index, 99999)).toEqual(stateAt(index, index.playable));
  });

  it('ラウンドの始まりへ移れる', () => {
    const starts = roundStarts(index);
    expect(starts[0]).toBe(0);
    expect(starts.length).toBe(FULL_DATA.constants.rounds);
    const second = starts[1] ?? 0;
    expect(stateAt(index, second).round).toBe(2);
    expect(nextRound(index, 0)).toBe(second);
    expect(prevRound(index, second + 1)).toBe(second);
    expect(nextRound(index, index.playable)).toBe(index.playable);
  });

  it('この手番の行動は同じ席の続いた手で、他の席の設計の手は伏せる', () => {
    const first = RECORD.moves[0];
    if (first === undefined) throw new Error('手がない');
    const own = turnMoves(index, 1, first.seat);
    expect(own.length).toBeGreaterThan(0);
    expect(own.every((m) => m.seat === first.seat && !m.hidden)).toBe(true);
    const other = turnMoves(index, 1, (first.seat + 1) % 3);
    expect(other.every((m) => m.hidden && m.label === '設計の手(非公開)')).toBe(true);
    expect(turnMoves(index, 1, -1).every((m) => m.hidden)).toBe(true);
  });

  it('いまのデータで選べない手で止まり、理由と再生できた手数を返す', () => {
    const broken = { ...RECORD, moves: [...RECORD.moves.slice(0, 30), { seat: RECORD.moves[30]?.seat ?? 0, option: 'road:zz99' }, ...RECORD.moves.slice(31)] };
    const partial = buildIndex(broken, FULL_DATA);
    expect(partial.playable).toBe(30);
    expect(partial.stopReason).toContain('31手目');
    expect(stateAt(partial, 1000)).toEqual(stateAt(index, 30));
  });

  it('データの版が違えば知らせ、再生できるところまで再生する', () => {
    const changed = { ...FULL_DATA, constants: { ...FULL_DATA.constants, contractPoints: 9 } };
    const other = buildIndex(RECORD, changed);
    expect(other.versionMatches).toBe(false);
    expect(dataVersionOf(changed)).not.toBe(RECORD.dataVersion);
    expect(other.playable).toBeGreaterThan(0);
  });
});
