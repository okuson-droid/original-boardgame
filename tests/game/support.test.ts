import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { explain, isCheckpoint, labelOf, replay, targetOf, undoLast } from '../../src/game';
import { FIXTURE_DATA } from '../fixtures/data';
import { at, giveCard, move, putBuilding, putPlan, declare, finishDesign, refresh, setupGame } from './helpers';

describe('history', () => {
  const config = { players: 3 as const, data: FIXTURE_DATA };

  it('設計の手は取り消せ、選択権が移る手は取り消せない', () => {
    const start = replay(config, 5, []);
    const road = start.pending?.options.find((o) => o.startsWith('road:')) as string;
    expect(undoLast(config, 5, [road])).toEqual([]);
    expect(undoLast(config, 5, [road, 'done'])).toBeNull(); // 選択権が他の席に移る
    expect(undoLast(config, 5, [])).toBeNull();
  });

  it('isCheckpoint: フェイズの変化と乱数・山の消費', () => {
    let s = setupGame();
    giveCard(s, 0, 'nagaya#1');
    refresh(s);
    const a = move(s, 'draw:nagaya#1:a2');
    expect(isCheckpoint(s, a)).toBe(false);
    const b = move(a, 'declare');
    expect(isCheckpoint(a, b)).toBe(false);
    const c = move(b, 'done');
    expect(isCheckpoint(b, c)).toBe(true);
    s = finishDesign(c);
    // 建物を置いて山札から引く手はチェックポイントである。
    const d = move(s, 'exec');
    expect(isCheckpoint(s, d)).toBe(true);
  });
});

describe('targets・labels・explain', () => {
  it('選択肢の対象と文', () => {
    const s = setupGame();
    giveCard(s, 0, 'apartment#1');
    refresh(s);
    expect(targetOf(s, 'road:a2')).toEqual({ type: 'cell', cell: at(s, 'a2') });
    expect(targetOf(s, 'draw:apartment#1:b1')).toEqual({ type: 'card', cardId: 'apartment#1', cell: at(s, 'b1') });
    expect(targetOf(s, 'done')).toEqual({ type: 'button', name: 'done' });
    expect(targetOf(s, 'take:student#1:a2')).toEqual({ type: 'tenant', tenantId: 'student#1', cell: at(s, 'a2') });
    expect(targetOf(s, 'bogus')).toBeNull();
    expect(labelOf(s, 'road:a2')).toBe('a2 に道を描く(行動力1、着工時の費用 1)');
    expect(labelOf(s, 'draw:apartment#1:b1')).toBe('アパート(apartment#1)を b1 に描き始める(行動力1、行動数 2、着工時の費用 5)');
  });

  it('選べない理由', () => {
    const s = setupGame();
    giveCard(s, 0, 'nagaya#1');
    refresh(s);
    expect(explain(s, 0, { type: 'cell', cell: at(s, 'a2') })).toBeNull();
    expect(explain(s, 0, { type: 'cell', cell: at(s, 'a4') })).toContain('隣接していない');
    expect(explain(s, 0, { type: 'cell', cell: at(s, 'e2') })).toContain('地形');
    expect(explain(s, 1, { type: 'cell', cell: at(s, 'a2') })).toBe('自分の手番ではない');
    expect(explain(s, 0, { type: 'card', cardId: 'nagaya#1', cell: at(s, 'c1') })).toContain('地形');
  });

  it('衝突の場面の理由', () => {
    let s = setupGame();
    putPlan(s, 0, { kind: 'building', cardId: 'nagaya#1', cell: 'a2' });
    putBuilding(s, 'a2', 1, 'store#1');
    (s.players[0] as { money: number }).money = 6;
    s = finishDesign(declare(s, 0));
    expect(s.pending?.kind).toBe('conflict');
    expect(explain(s, 0, { type: 'button', name: 'evict' })).toContain('立ち退き');
    expect(explain(s, 0, { type: 'cell', cell: at(s, 'a3') })).toContain('隣接していない');
  });
});

describe('src/game の約束事', () => {
  // CLAUDE.md・指示書 02 の完了条件: Math.random・Date・src/ui・src/net・tools を参照しない。
  it('禁じた参照がない', () => {
    const dir = new URL('../../src/game/', import.meta.url);
    for (const name of readdirSync(dir)) {
      const text = readFileSync(new URL(name, dir), 'utf8');
      expect(text, name).not.toMatch(/Math\.random|\bDate\b|from '\.\.\/(ui|net)|from '\.\.\/\.\.\/tools/);
      // 指示書 03 の完了条件: 未実装である旨の例外を投げる経路が残っていない。
      expect(text, name).not.toMatch(/未実装|NotImplemented/);
    }
  });
});
