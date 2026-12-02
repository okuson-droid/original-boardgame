// 受け入れ検査: 記録の読み込みと再生。版の違う記録(試遊 pt7。v0.6 のデータ)と、いまのデータの記録の両方を、3つのレイアウトで確かめる。
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { chooseMove, PROFILES } from '../src/ai/agent';
import { DEFAULT_DATA, applyMove, createGame, createRecord, isGameOver, type ReplayRecord } from '../src/game';

const aiGame = (seed: number): ReplayRecord => {
  let state = createGame({ players: 3, data: DEFAULT_DATA }, seed);
  const moves: { seat: number; option: string }[] = [];
  const profile = PROFILES.balanced;
  if (profile === undefined) throw new Error('打ち手がない');
  while (!isGameOver(state)) {
    const seat = state.pending?.player ?? -1;
    const option = chooseMove(state, profile, { s: seed + moves.length });
    moves.push({ seat, option });
    state = applyMove(state, option);
  }
  return { ...createRecord(3, seed, DEFAULT_DATA), moves };
};

const load = async (page: Page, name: string, text: string) => {
  await page.goto('/#speed=none');
  await page.locator('[data-ui="import"]').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(text) });
  await expect(page.locator('[data-ui="replay-close"]')).toBeVisible();
};

const moveCount = (page: Page) => page.locator('[data-ui="replay-move"]').inputValue().then(Number);

test('いまのデータの記録を再生し、この局面から遊べる', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const record = aiGame(3);
  await load(page, 'game.json', JSON.stringify(record));
  await expect(page.locator('.replay-warning')).toHaveCount(0);
  expect(await moveCount(page)).toBe(record.moves.length);
  await expect(page.locator('.side')).toContainText('最終得点');

  await page.locator('[data-ui="replay-first"]').click();
  expect(await moveCount(page)).toBe(0);
  await page.locator('[data-ui="replay-next"]').click();
  await page.locator('[data-ui="replay-next"]').click();
  expect(await moveCount(page)).toBe(2);
  await page.locator('[data-ui="replay-prev"]').click();
  expect(await moveCount(page)).toBe(1);
  await page.locator('[data-ui="replay-next-round"]').click();
  const second = await moveCount(page);
  expect(second).toBeGreaterThan(1);
  await expect(page.locator('.top-line')).toContainText('ラウンド 2');
  await page.locator('[data-ui="replay-prev-round"]').click();
  expect(await moveCount(page)).toBe(0);
  await page.locator('[data-ui="replay-move"]').fill('40');
  expect(await moveCount(page)).toBe(40);

  // 全員の視点では手札を出さず、1人に固定するとその席の手札を出す。
  await expect(page.locator('[data-hand-card]')).toHaveCount(0);
  await page.locator('[data-ui="replay-viewer"]').selectOption('1');
  expect(await page.locator('[data-hand-card]').count()).toBeGreaterThan(0);
  expect(await page.locator('[data-hand-card][data-owner="1"]').count()).toBe(await page.locator('[data-hand-card]').count());

  await page.locator('[data-ui="replay-auto"]').click();
  await page.waitForTimeout(300);
  await page.locator('[data-ui="replay-auto"]').click();
  expect(await moveCount(page)).toBeGreaterThan(40);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);

  // この局面から遊ぶ: 視点の席を人にして、ローカルの対局として続く。
  await page.locator('[data-ui="replay-move"]').fill('40');
  await page.locator('[data-ui="replay-play-from"]').click();
  await expect(page.locator('svg.board-svg')).toBeVisible();
  await expect(page.locator('.plaque-name').filter({ hasText: 'あなた' })).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('版の違う記録(試遊 pt7。v0.6 のデータ)は警告し、再生できるところまで再生する', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const text = readFileSync(new URL('../docs/playtest/records/pt7.json', import.meta.url), 'utf8');
  await load(page, 'pt7.json', text);
  await expect(page.locator('.replay-warning')).toContainText('違う版のデータ');
  const total = (JSON.parse(text) as ReplayRecord).moves.length;
  expect(await moveCount(page)).toBeLessThanOrEqual(total);
  expect(errors).toEqual([]);
});

test('記録でないファイルは理由を出して読み込まない', async ({ page }) => {
  await page.goto('/#speed=none');
  await page.locator('[data-ui="import"]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"format":2}') });
  await expect(page.locator('[role="alert"]')).toContainText('読み込めませんでした');
});
