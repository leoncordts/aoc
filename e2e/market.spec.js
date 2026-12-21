import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import process from 'node:process';

const catalog = JSON.parse(readFileSync('src/data/cards.json', 'utf8'));
const pool = [...catalog.characters, ...catalog.effects];
const pick = id => ({ ...pool.find(card => card.id === id), level: 1 });
const ghost = { id: 'same-seed', name: 'GHOST DATA', cards: [pick(303), pick(10010), pick(120)] };
const sector = { id: 'boss', name: 'SEKTOR-KERN CACHE', cards: [pick(170), pick(10010), pick(120), pick(120), pick(303)] };
const readSave = page => page.evaluate(() => ({
  rewards: JSON.parse(localStorage.aoc_reward_packs),
  inventory: JSON.parse(localStorage.aoc_inventory),
  credits: Number(localStorage.aoc_credits),
  purchases: JSON.parse(localStorage.aoc_stats).packsOpened || 0,
}));

async function visitMarket(page, rewards) {
  await page.addInitScript(packs => {
    if (sessionStorage.seededMarket) return;
    sessionStorage.seededMarket = '1';
    localStorage.aoc_reward_packs = JSON.stringify(packs);
    localStorage.aoc_credits = '11000';
  }, rewards);
  await page.goto('/');
  await page.getByRole('button', { name: /ohne prolog ins menü/i }).click();
  await page.locator('.shell-credit').click();
  await expect(page.locator('.bm-market')).toBeVisible();
  await page.waitForFunction(() => !document.documentElement.dataset.uiTransition);
}

async function capture(page, testInfo, name) {
  if (process.env.UI_CAPTURE === '1') await page.screenshot({ path: testInfo.outputPath(name + '.png') });
}

test('full-art clicks advance through stacked rewards and only the summary lets cards flip', async ({ page }, testInfo) => {
  const failures = [];
  page.on('pageerror', error => failures.push(error.message));
  await visitMarket(page, [ghost, sector, ghost, sector, ghost, ghost, ghost, sector, ghost]);
  const stage = page.locator('.bm-stage');
  const next = stage.locator('.bm-advance');
  const card = stage.locator('.bm-front .card-3d-wrapper');
  await expect(page.locator('.bm-stack')).toHaveCount(2);
  await expect(page.locator('.bm-stack').first()).toContainText('6 × 3');
  await expect(page.locator('.bm-amount')).toHaveText('9');
  await expect(page.locator('.bm-stack').last()).toBeInViewport({ ratio: 1 });
  await page.evaluate(() => document.fonts.ready);
  await capture(page, testInfo, 'rewards');
  const before = await readSave(page);
  await page.locator('.bm-stack').first().click();
  await expect(stage.locator('.bm-strip')).not.toHaveCSS('clip-path', 'none');
  await expect(next).toBeEnabled();
  await expect(card).toHaveClass(/flip-art-only/);
  await expect(card.locator('img')).toHaveAttribute('alt', pick(10010).name);
  await expect(card).toHaveAccessibleName(pick(10010).name + ' · Nächste Karte');
  await card.click();
  await expect(stage.locator('.bm-deck')).toHaveAttribute('inert', '');
  await expect(stage.locator('.bm-leaving .card-art-only')).toHaveCount(1);
  await expect(next).toBeEnabled();
  await expect(card.locator('img')).toHaveAttribute('alt', pick(120).name);
  await expect(card.locator('.card-stats')).toHaveCSS('opacity', '0');
  await card.click();
  await expect(next).toBeEnabled();
  await expect(card.locator('.card-art-only.type-apex')).toBeVisible();
  await expect(card.locator('.card-photo-frame img')).toHaveJSProperty('complete', true);
  await expect(card.locator('.card-stats')).toHaveCSS('opacity', '0');
  await expect(card).toHaveAccessibleName(pick(303).name + ' · Zur Übersicht');
  await capture(page, testInfo, 'fullart');
  await card.click();
  await expect(stage.locator('.bm-result .card-art-only')).toHaveCount(3);
  await expect(stage.locator('.bm-front')).toHaveCount(0);
  const results = stage.locator('.bm-result .card-3d-wrapper');
  const apex = results.last();
  await apex.click();
  await expect(apex.locator('.card-stats')).toHaveCSS('opacity', '1');
  await capture(page, testInfo, 'stats');
  await apex.click();
  await expect(apex.locator('.card-back')).toBeVisible();
  await expect(apex).toHaveCSS('transition-duration', '0.1s');
  await capture(page, testInfo, 'back');
  await apex.click();
  await expect(stage.locator('.bm-result .card-art-only')).toHaveCount(3);
  await results.first().click();
  await expect(results.first().locator('.apex-passive-info')).toBeVisible();
  await results.first().click();
  await expect(results.first().locator('.card-back')).toBeVisible();
  await expect(stage.locator('.bm-result .card-art-only')).toHaveCount(2);
  await next.click();
  await expect(stage).toHaveCount(0);
  await expect(page.locator('.bm-stack').first()).toContainText('5 × 3');
  await expect(page.locator('.bm-stack').last()).toContainText('3 × 5');
  await expect(page.locator('.bm-amount')).toHaveText('8');
  const after = await readSave(page);
  expect(after.inventory.slice(-3).map(c => c.id)).toEqual([303, 10010, 120]);
  expect(after.rewards).toHaveLength(8);
  expect(after.credits).toBe(before.credits);
  expect(after.purchases).toBe(before.purchases);
  expect(failures).toEqual([]);
});

test('a single card also advances to an inspectable summary before closing', async ({ page }) => {
  await visitMarket(page, [{ ...ghost, cards: [pick(120)] }]);
  await page.locator('.bm-stack').click();
  const stage = page.locator('.bm-stage');
  const card = stage.locator('.bm-front .card-3d-wrapper');
  await expect(stage.locator('.bm-advance')).toBeEnabled();
  await expect(card).toHaveAccessibleName(pick(120).name + ' · Zur Übersicht');
  await card.press('Enter');
  const result = stage.locator('.bm-result .card-3d-wrapper');
  await expect(result.locator('.card-art-only')).toBeVisible();
  await result.press('Space');
  await expect(result.locator('.card-stats')).toHaveCSS('opacity', '1');
  await result.click();
  await expect(result.locator('.card-back')).toBeVisible();
  await stage.getByRole('button', { name: 'Fertig' }).click();
  await expect(stage).toHaveCount(0);
  expect((await readSave(page)).rewards).toHaveLength(0);
});

test('one purchase per click, skip, Escape, reduced motion and reload keep the booked cards', async ({ page }) => {
  await visitMarket(page, [sector]);
  await page.locator('.bm-rates').click();
  await expect(page.locator('.bm-odds tbody tr').nth(2)).toContainText('4 %');
  await page.keyboard.press('Escape');
  await expect(page.locator('.bm-odds')).toBeHidden();
  const before = await readSave(page);
  const buy = page.locator('.bm-buy');
  const stage = page.locator('.bm-stage');
  await buy.nth(1).evaluate(element => { element.click(); element.click(); });
  await expect(stage).toBeVisible();
  await stage.getByRole('button', { name: 'Packton ausschalten' }).click();
  await stage.locator('.bm-skipAll').click();
  await expect(stage.locator('.bm-result')).toHaveCount(5);
  await page.keyboard.press('Escape');
  await expect(stage).toHaveCount(0);
  const first = await readSave(page);
  expect(first.credits).toBe(8500);
  expect(first.inventory.length).toBe(before.inventory.length + 5);
  expect(first.purchases).toBe(before.purchases + 1);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('.bm-stack').click();
  await expect(stage.locator('.bm-result .card-art-only')).toHaveCount(5);
  await expect(stage.locator('.bm-case')).toHaveCount(0);
  await stage.locator('.bm-advance').click();
  await expect(page.locator('.bm-stack')).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await buy.last().click();
  await expect(stage.locator('.bm-case')).toHaveCount(1);
  await expect.poll(async () => (await readSave(page)).credits).toBe(500);
  const after = await readSave(page);
  expect(after.inventory.length).toBe(first.inventory.length + 6);
  await page.reload();
  await page.getByRole('button', { name: /ohne prolog ins menü/i }).click();
  await expect.poll(async () => (await readSave(page)).inventory.length).toBe(after.inventory.length);
  const reloaded = await readSave(page);
  expect(reloaded.credits).toBe(500);
  expect(reloaded.purchases).toBe(before.purchases + 2);
  expect(reloaded.rewards).toEqual([]);
  expect(reloaded.inventory.map(c => c.name)).toEqual(after.inventory.map(c => c.name));
});
