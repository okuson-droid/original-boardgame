// 画面の進行(取り消し・やり直し・画面の持ち主・交代の幕)の純粋関数のテストである。固定データ(全データの写し)で行う。
import { describe, expect, it } from 'vitest';
import { isCheckpoint } from '../../src/game';
import {
  createSession,
  currentState,
  needsCurtain,
  nextViewer,
  play,
  redo,
  sessionFromSaved,
  toSaved,
  undo,
  undoableCount,
  undoToTurnStart,
  type GameSetup,
  type Session,
} from '../../src/ui/session';
import { FULL_DATA } from '../fixtures/data/full';

const setup = (kinds: ('human' | 'ai')[]): GameSetup => ({
  players: kinds.length as 3 | 4,
  seed: 42,
  seats: kinds.map((kind, i) => ({ kind, name: `席${i}`, profile: kind === 'ai' ? 'balanced' : null })),
});

const start = (kinds: ('human' | 'ai')[] = ['human', 'ai', 'ai']): Session => createSession(setup(kinds), FULL_DATA);

/** 設計フェイズで、行動力を使う手(道)を1つ打つ。 */
const drawRoad = (s: Session): Session => {
  const option = currentState(s).pending?.options.find((o) => o.startsWith('road:'));
  if (option === undefined) throw new Error('道を描けない');
  return play(s, option);
};

describe('取り消しとやり直し', () => {
  it('最初の局面では取り消せない', () => {
    expect(undoableCount(start())).toBe(0);
    const s = start();
    expect(undo(s)).toBe(s);
  });

  it('設計の手は取り消せ、取り消した手をやり直せる', () => {
    const s0 = start();
    const s1 = drawRoad(s0);
    expect(undoableCount(s1)).toBe(1);
    const back = undo(s1);
    expect(back.record.moves).toEqual([]);
    expect(currentState(back)).toEqual(currentState(s0));
    expect(back.redo).toHaveLength(1);
    const again = redo(back);
    expect(again.record.moves).toEqual(s1.record.moves);
    expect(again.redo).toHaveLength(0);
  });

  it('別の手を選ぶと、やり直しの列を捨てる', () => {
    const s1 = drawRoad(start());
    const back = undo(s1);
    const other = currentState(back).pending?.options.filter((o) => o.startsWith('road:'))[1];
    if (other === undefined) throw new Error('道の候補が2つない');
    expect(play(back, other).redo).toEqual([]);
  });

  it('手番の最初に戻ると、取り消せる手をすべて取り消す', () => {
    const s2 = drawRoad(drawRoad(start()));
    expect(undoableCount(s2)).toBe(2);
    const back = undoToTurnStart(s2);
    expect(back.record.moves).toEqual([]);
    expect(back.redo).toHaveLength(2);
    expect(redo(redo(back)).record.moves).toEqual(s2.record.moves);
  });

  it('チェックポイント(番が次の人に移る)を越えて取り消せない', () => {
    const s1 = drawRoad(start());
    const s2 = play(s1, 'done');
    const [before, after] = s2.states.slice(-2);
    if (before === undefined || after === undefined) throw new Error('局面がない');
    expect(isCheckpoint(before, after)).toBe(true);
    expect(undoableCount(s2)).toBe(0);
    expect(undo(s2)).toBe(s2);
  });

  it('引数の session を変更しない', () => {
    const s1 = drawRoad(start());
    const json = JSON.stringify({ record: s1.record, redo: s1.redo, n: s1.states.length });
    undo(s1);
    redo(undo(s1));
    undoToTurnStart(s1);
    expect(JSON.stringify({ record: s1.record, redo: s1.redo, n: s1.states.length })).toBe(json);
  });

  it('保存した形から同じ局面を作れる', () => {
    const s2 = play(drawRoad(start()), 'done');
    const restored = sessionFromSaved(JSON.parse(JSON.stringify(toSaved(s2))), FULL_DATA);
    expect(currentState(restored)).toEqual(currentState(s2));
  });

  it('選べない手は打てない', () => {
    expect(() => play(start(), 'road:zz99')).toThrow();
  });
});

describe('画面の持ち主と交代の幕', () => {
  it('人1人なら、AI の番でもその席に固定する', () => {
    const s = start(['ai', 'human', 'ai']);
    expect(nextViewer(null, currentState(s), s.setup)).toBe(1);
  });

  it('人が2人なら、選ぶ人が人の席に替わったときだけ切り替え、幕を挟む', () => {
    const s = start(['human', 'human', 'ai']);
    const state = currentState(s);
    const first = nextViewer(null, state, s.setup);
    expect(first).toBe(state.pending?.player === 1 ? 1 : 0);
    expect(needsCurtain(null, first, s.setup)).toBe(false);
    expect(needsCurtain(0, 1, s.setup)).toBe(true);
    expect(needsCurtain(1, 1, s.setup)).toBe(false);
  });

  it('人が1人なら幕を出さない', () => {
    expect(needsCurtain(0, 0, setup(['human', 'ai', 'ai']))).toBe(false);
  });

  it('人がいなければ公開情報だけ(-1)', () => {
    const s = start(['ai', 'ai', 'ai']);
    expect(nextViewer(null, currentState(s), s.setup)).toBe(-1);
  });
});
