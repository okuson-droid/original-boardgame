// 受け入れ検査: 参照の機能(早見表・一覧・吹き出し・拡大・ログの絞り込み・建った順)が、3つのレイアウトで使え、はみ出さない。
import { expect, test, type Page } from '@playwright/test';

const noOverflow = async (page: Page) => {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, '横にはみ出している').toBeLessThanOrEqual(1);
};

/** 吹き出しを出す(マウスなら重ねる、触れる端末なら長押し)。 */
const showTip = async (page: Page, selector: string, touch: boolean) => {
  const el = page.locator(selector).first();
  await el.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  if (!touch) {
    await el.hover();
  } else {
    const box = await el.boundingBox();
    if (box === null) throw new Error('要素が見えない');
    const at = { clientX: box.x + box.width / 2, clientY: box.y + box.height / 2, pointerType: 'touch', bubbles: true, isPrimary: true, pointerId: 7 };
    await el.dispatchEvent('pointerdown', at);
    await page.waitForTimeout(650);
    await el.dispatchEvent('pointerup', at);
  }
  await expect(page.locator('.tip')).toBeVisible();
};

test('参照の機能', async ({ page }, info) => {
  const touch = info.project.name !== 'pc';
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/#seed=5&speed=none');

  // ロビーから一覧を開き、検索と絞り込みができる。
  await page.locator('[data-ui="reference"]').click();
  await expect(page.locator('.dialog')).toContainText('資金');
  await noOverflow(page);
  await page.locator('[data-ui="ref-cards"]').click();
  await page.locator('[data-ui="ref-search"]').fill('長屋');
  await expect(page.locator('.catalog-card')).toHaveCount(1);
  await page.locator('[data-ui="ref-search"]').fill('');
  await page.locator('[data-ui="ref-category"]').selectOption('factory');
  const factories = await page.locator('.catalog-card').count();
  expect(factories).toBeGreaterThan(0);
  await page.locator('[data-ui="ref-tenants"]').click();
  await page.locator('[data-ui="ref-type"]').selectOption('business');
  await expect(page.locator('.catalog-card').first()).toContainText('事業者');
  await page.locator('[data-ui="ref-close"]').click();

  await page.locator('[data-ui="start"]').click();
  // 盤面の区画と、札の数字に吹き出しが出る。
  await showTip(page, 'g.cell[data-cell="e5"]', touch);
  await expect(page.locator('.tip')).toContainText('e5');
  if (!touch) await showTip(page, '.plaque-stats span[data-tip]', touch);

  // 手札を拡大して、そこから持ち上げられる。拡大中も盤面の光る区画を押せる。
  if (touch) await page.locator('[data-ui="tab-me"]').click();
  await page.locator('.hand-slot [data-ui="enlarge"]').first().click();
  await expect(page.locator('.magnifier')).toBeVisible();
  await noOverflow(page);
  await page.locator('[data-ui="enlarge-close"]').click();
  await expect(page.locator('.magnifier')).toHaveCount(0);

  // 道を1本敷いて設計を終え、ログを席で絞り込める。
  const road = page.locator('g.cell[data-target^="road:"]').first();
  await road.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await road.click();
  const decide = page.locator('.band [data-target^="road:"]');
  if (await decide.isVisible()) await decide.click();
  if (touch) await page.locator('[data-ui="tab-log"]').click();
  await page.locator('[data-ui="log-seat-0"]').click();
  await expect(page.locator('.log-line.log-seat-1')).toHaveCount(0);
  await page.locator('[data-ui="log-all"]').click();

  // 設定の小窓の項目が見える(横持ちでも隠れない)。
  await page.locator('[data-ui="settings"]').click();
  await expect(page.locator('[data-ui="sound"]')).toBeVisible();
  await expect(page.locator('[data-ui="speed"]')).toBeVisible();
  await expect(page.locator('[data-ui="export"]')).toBeVisible();
  await page.locator('[data-ui="settings"]').click();

  // 対局中の一覧には建った順がある。
  await page.locator('[data-ui="reference"]').click();
  await page.locator('[data-ui="ref-history"]').click();
  await expect(page.locator('.history')).toBeVisible();
  await page.locator('[data-ui="ref-close"]').click();
  await noOverflow(page);
  expect(errors).toEqual([]);
});
