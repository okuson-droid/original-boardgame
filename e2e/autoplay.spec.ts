// 受け入れ検査: 盤面の所作(data-target の要素)だけで、人の席を最後まで打ち切る。
// 確かめること: 安全網に落ちた合法手、画面のはみ出し、他の席の非公開情報の DOM への漏れ、ページのエラーが、どれも0件である。
// 取り消し・手番の最初に戻る・やり直し(data-ui)は押さない。
import { expect, test, type Page } from '@playwright/test';

type Probe = { viewer: number; curtain: boolean; over: boolean; hidden: string[] };

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** 擬似乱数(検査の再現のため)。 */
const rng = (seed: number) => {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};


/** 非公開情報の漏れ・はみ出し・安全網を確かめる。 */
const check = async (page: Page, problems: string[]) => {
  // 局面(非公開のカードの一覧)と DOM を、同じ時点で読む。別々に読むと、その間に AI が手を進め、
  // 図面にあったカードが建って公開されたものを「漏れ」と数えてしまう(CI で起きた)。
  const snap = await page.evaluate(() => {
    const fn = (window as unknown as { __bunkiE2E?: () => Probe }).__bunkiE2E;
    return fn === undefined ? null : { p: fn(), html: document.documentElement.outerHTML };
  });
  if (snap === null) return;
  const { p, html } = snap;
  for (const id of p.hidden) {
    const m = new RegExp(`.{0,80}${escape(id)}(?!\\d).{0,40}`).exec(html);
    if (m !== null) problems.push(`他の席の非公開のカード ${id} が DOM にある(画面の持ち主 ${p.viewer}): …${m[0]}…`);
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (overflow > 1) problems.push(`横にはみ出している(${overflow}px)`);
  const safety = await page.locator('[data-safety]').count();
  if (safety > 0) problems.push(`安全網に落ちた合法手が ${safety} 件ある`);
};

const clickTarget = async (page: Page, selector: string) => {
  const el = page.locator(selector).first();
  await el.evaluate((e) => e.scrollIntoView({ block: 'center', inline: 'center' }));
  await el.click({ timeout: 5_000 });
};

const autoplay = async (page: Page, seed: number, humans: number[]) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto(`/#seed=${seed}&speed=none&e2e`);
  for (const seat of humans) await page.locator(`[data-ui="kind-${seat}"]`).selectOption('human');
  for (const seat of [0, 1, 2].filter((s) => !humans.includes(s))) await page.locator(`[data-ui="kind-${seat}"]`).selectOption('ai');
  await page.locator('[data-ui="start"]').click();

  const random = rng(seed);
  const problems: string[] = [];
  let clicks = 0;
  for (let step = 0; step < 6000; step += 1) {
    if (await page.locator('[data-ui="view-board"]').isVisible()) break;
    if (step % 15 === 0) await check(page, problems);
    if (await page.locator('[data-target="confirm"]').isVisible()) {
      await clickTarget(page, '[data-target="confirm"]');
      continue;
    }
    if (await page.locator('[data-target="reveal"]').isVisible()) {
      await clickTarget(page, '[data-target="reveal"]');
      continue;
    }
    // 持ち上げている物があれば、光る区画を押す(縦持ち・横持ちでは、続けて「決定」を押す)。
    const lifted = (await page.locator('.lifted').count()) > 0;
    const cells = page.locator('g.cell[data-target]');
    const cellCount = await cells.count();
    if (lifted && cellCount > 0) {
      const target = await cells.nth(Math.floor(random() * cellCount)).getAttribute('data-target');
      await clickTarget(page, `g.cell[data-target="${target}"]`);
      if (await page.locator(`.band [data-target="${target}"]`).isVisible()) await clickTarget(page, `.band [data-target="${target}"]`);
      clicks += 1;
      continue;
    }
    // 操作できるものがある、見えていないタブに移る。
    const markedTab = page.locator('.tab:not(.on):has(.tab-mark)');
    if ((await markedTab.count()) > 0 && random() < 0.5) {
      await markedTab.first().click();
      continue;
    }
    const all = await page.locator('[data-target]:visible').evaluateAll((els) => els.map((e) => e.getAttribute('data-target') ?? ''));
    const pool = all.filter((t) => t !== '' && !t.startsWith('cancel:'));
    const choices = pool.length > 0 && random() > 0.03 ? pool : all;
    if (choices.length === 0) {
      await page.waitForTimeout(20);
      continue;
    }
    const target = choices[Math.floor(random() * choices.length)] as string;
    await clickTarget(page, `[data-target="${target}"]:visible`);
    // 区画を選んだだけ(縦持ち・横持ち)なら、帯の「決定」を押す。
    if (await page.locator(`.band [data-target="${target}"]`).isVisible()) await clickTarget(page, `.band [data-target="${target}"]`);
    clicks += 1;
  }
  await check(page, problems);
  const summary = await page.evaluate(() => {
    const raw = window.localStorage.getItem('bunki-gouryu:game:v2');
    const moves = raw === null ? [] : (JSON.parse(raw) as { record: { moves: { seat: number; option: string }[] } }).record.moves;
    const kinds: Record<string, number> = {};
    for (const m of moves) {
      const verb = m.option.split(':')[0] ?? '';
      if (m.seat === 0) kinds[verb] = (kinds[verb] ?? 0) + 1;
    }
    return kinds;
  });
  // 人の席が、毎ラウンド自分で設計を終えている(画面の所作で打ち切った)。
  expect(summary.done ?? 0).toBeGreaterThanOrEqual(8);
  await expect(page.locator('[data-ui="view-board"]'), `終局しなかった(押した数 ${clicks})`).toBeVisible();
  expect(problems, problems.slice(0, 5).join('\n')).toEqual([]);
  expect(errors, errors.slice(0, 5).join('\n')).toEqual([]);
  // 結果を閉じて盤面を見られ、結果に戻れる。
  await page.locator('[data-ui="view-board"]').click();
  await page.locator('[data-ui="back-to-result"]').click();
  await expect(page.locator('[data-ui="view-board"]')).toBeVisible();
  // 終局した対局の記録を再生できる(最後の手数で開く)。
  await page.locator('[data-ui="replay"]').click();
  await expect(page.locator('[data-ui="replay-close"]')).toBeVisible();
  await expect(page.locator('.side')).toContainText('最終得点');
};

test('人1人と AI 2人で最後まで打ち切る', async ({ page }) => {
  await autoplay(page, 20261201, [0]);
});

test('人2人(交代の幕つき)と AI 1人で最後まで打ち切る', async ({ page }, info) => {
  test.skip(info.project.name !== 'pc', '交代は PC の画面で1局だけ流す');
  await autoplay(page, 7, [0, 1]);
});
