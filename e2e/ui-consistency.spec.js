import process from 'node:process';
import { expect, test } from '@playwright/test';

const viewports = [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
];

async function expectInViewport(locator, viewport) {
  await expect(locator).toBeVisible();
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
  // Route transitions can briefly cover the target with the transition layer.
  await expect.poll(() => locator.evaluate(element => {
    const rect = element.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
    return hit === element || element.contains(hit);
  })).toBe(true);
}

async function capture(page, testInfo, name) {
  if (process.env.UI_CAPTURE !== '1') return;
  // A lazy route can render after the view-transition snapshot was taken.
  await page.waitForFunction(() => !document.documentElement.dataset.uiTransition);
  await page.evaluate(async () => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const animations = document.getAnimations().filter(animation => {
      const timing = animation.effect?.getComputedTiming();
      return animation.playState === 'running' && timing && Number.isFinite(timing.endTime);
    });
    await Promise.race([
      Promise.allSettled(animations.map(animation => animation.finished)),
      new Promise(resolve => setTimeout(resolve, 3000)),
    ]);
  });
  await page.screenshot({ path: testInfo.outputPath(`${name}.png`) });
}

async function seedAgent(page) {
  await page.addInitScript(() => {
    const agent = {
      id: 'avatar', name: 'LEON', title: 'Warlord', faction: 'Bureaucracy Apparatus',
      gti: 51, level: 1,
      stats: { tech: 45, capital: 40, influence: 40, intrigue: 60, sabotage: 40, force: 80 },
    };
    localStorage.setItem('aoc_avatar', JSON.stringify(agent));
    localStorage.setItem('aoc_avatars', JSON.stringify([agent, null, null, null, null]));
  });
}

for (const viewport of viewports) {
  test.describe(`Editorial UI ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport });

    test('navigation, setup and dialogs remain usable', async ({ page }, testInfo) => {
      test.setTimeout(60_000);
      await seedAgent(page);
      await page.goto('/');
      const guest = page.getByRole('button', { name: /ohne prolog ins menü/i });
      await expectInViewport(guest, viewport);
      await capture(page, testInfo, '01-auth');
      await guest.click();

      await expectInViewport(page.locator('.spotlight-primary'), viewport);
      await capture(page, testInfo, '02-home');
      await page.getByRole('button', { name: 'SPIELEN', exact: true }).click();
      const solo = page.getByRole('button', { name: /ROGUE-LITE SOLO/ });
      await expectInViewport(solo, viewport);
      await capture(page, testInfo, '03-play-hub');

      await page.getByRole('button', { name: 'Spielhilfe (F1)' }).click();
      const help = page.getByRole('dialog', { name: 'Spielhilfe' });
      await expectInViewport(help, viewport);
      await capture(page, testInfo, '04-help');
      await page.keyboard.press('Escape');
      await expect(help).toBeHidden();

      await solo.click();
      const next = page.getByRole('button', { name: /Weiter zum Loadout/i });
      await expectInViewport(next, viewport);
      await capture(page, testInfo, '05-agent-selection');
      await next.click();
      await expect(page.getByRole('heading', { name: 'Loadout', exact: true })).toBeVisible();
      await expectInViewport(page.getByRole('button', { name: /^Weiter$/i }), viewport);
      await expectInViewport(page.getByRole('button', { name: /Vorschlag verwenden/i }), viewport);
      await capture(page, testInfo, '06-loadout');
      await page.getByRole('button', { name: /Vorschlag verwenden/i }).click();
      await page.getByRole('button', { name: /^Weiter$/i }).click();
      await expectInViewport(page.locator('.run-setup-primary'), viewport);
      await capture(page, testInfo, '07-confirm');

      await page.getByRole('button', { name: 'Einstellungen' }).click();
      const settings = page.getByRole('dialog', { name: 'Einstellungen' });
      await expectInViewport(settings, viewport);
      await capture(page, testInfo, '08-settings');
      await page.keyboard.press('Escape');
      await expect(settings).toBeHidden();
      await expect(page.locator('.run-setup-primary')).toBeVisible();
      await page.locator('.run-setup-primary').click();
      await expect(page.locator('.roguelike-map-screen .map-network')).toBeVisible();
      const runCard = page.locator('.rl-map-card-tile').first();
      await expect(runCard.locator('.level-badge')).toBeVisible();
      await expect(runCard.locator('.card-pennant')).toHaveCSS('clip-path', /^polygon/);
      const cardSize = await runCard.boundingBox();
      expect(cardSize).not.toBeNull();
      expect(cardSize.width).toBeGreaterThanOrEqual(64);
      await runCard.hover();
      await expect.poll(() => runCard.evaluate(element => element.getBoundingClientRect().width)).toBeGreaterThan(cardSize.width * 1.4);
      await capture(page, testInfo, '15-run-map');
      await runCard.click();
      await expect(page.locator('.rl-card-inspect-art .level-badge')).toHaveCSS('opacity', '1');
      await page.getByRole('button', { name: 'Kartenansicht schließen' }).click();

      const firstNode = page.getByRole('button', { name: /^Node 1 ·/ });
      await expectInViewport(firstNode, viewport);
      await firstNode.click();
      const nodeDialog = page.locator('.rl-node-dialog-overlay');
      await expect(nodeDialog).toBeVisible();
      const nodePanel = page.locator('.rl-node-dialog');
      const panelBox = await nodePanel.boundingBox();
      expect(panelBox).not.toBeNull();
      expect(panelBox.width).toBeLessThanOrEqual(721);
      expect(panelBox.x).toBeGreaterThanOrEqual(0);
      expect(panelBox.x + panelBox.width).toBeLessThanOrEqual(viewport.width);
      await expectInViewport(page.getByRole('button', { name: /KAMPF STARTEN/ }), viewport);
      await capture(page, testInfo, '16-node-confirmation');
      await page.keyboard.press('Escape');
      await expect(nodeDialog).toBeHidden();
    });

    test('shared controls expose selection, hover and keyboard focus', async ({ page }, testInfo) => {
      await page.goto('/?ui-gallery');
      const primary = page.getByRole('button', { name: 'Run starten' });
      await expectInViewport(primary, viewport);
      const normal = await primary.evaluate(element => getComputedStyle(element).backgroundColor);
      await primary.hover();
      await expect.poll(() => primary.evaluate(element => getComputedStyle(element).backgroundColor)).not.toBe(normal);
      await page.keyboard.press('Tab');
      await primary.focus();
      const outline = await primary.evaluate(element => ({
        visible: element.matches(':focus-visible'),
        width: getComputedStyle(element).outlineWidth,
        style: getComputedStyle(element).outlineStyle,
      }));
      expect(outline.visible).toBe(true);
      expect(outline.style).not.toBe('none');
      expect(parseFloat(outline.width)).toBeGreaterThanOrEqual(2);
      const coop = page.getByRole('button', { name: /Co-op/ });
      await coop.click();
      await expect(coop).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByRole('button', { name: /Solo/ })).toHaveAttribute('aria-pressed', 'false');
      await capture(page, testInfo, '09-primitives');
    });

    test('archive greys out missing cards and keeps Apex wordmarks below portraits', async ({ page }, testInfo) => {
      await seedAgent(page);
      await page.goto('/');
      await page.getByRole('button', { name: /ohne prolog ins menü/i }).click();
      await page.getByRole('button', { name: 'ARSENAL', exact: true }).click();
      await page.getByRole('button', { name: /KARTENARCHIV/ }).click();
      const cards = page.locator('.card-grid .card-art-only.type-apex');
      await expect(cards.first().locator('.apex-fullart-wordmark')).toBeVisible();
      const levels = page.locator('.card-grid .level-badge');
      await expect(levels).toHaveCount(0);
      await page.evaluate(() => document.fonts.ready);
      await capture(page, testInfo, '18-apex-archive');
      for (const type of ['apex', 'legacy', 'anomaly']) {
        const face = page.locator(`.card-grid .card-art-only.type-${type}`).first();
        await expect(face).toHaveCSS('clip-path', /^polygon/);
        await expect(face.locator('.edition-frame')).toHaveCSS('background-image', /^url/);
        await expect(face.locator('.edition-mark')).toHaveText(type.toUpperCase());
      }
      const anomaly = page.locator('.card-grid .type-anomaly').first();
      await expect(anomaly.locator('.eclipse-ring')).toBeVisible();
      await expect(anomaly.locator('.faction-mark')).toHaveCount(2);
      const longFaction = page.locator('.card-grid .side-factions').filter({ hasText: /Intelligence Syndicate/i }).first();
      await expect(longFaction).toHaveCSS('white-space', 'nowrap');
      expect(await longFaction.evaluate(el => el.getBoundingClientRect().height > el.getBoundingClientRect().width)).toBe(true);
      for (const card of await cards.all()) {
        const face = await card.boundingBox();
        const label = await card.locator('.apex-fullart-wordmark span').boundingBox();
        // Reserve the bottom strip for the “Nicht im Besitz” overlay.
        expect(label.y - face.y).toBeGreaterThan(face.height * 0.75);
        expect(label.y + label.height - face.y).toBeLessThan(face.height * 0.94);
      }
      const owned = page.locator('.card-grid-cell:not(.card-unowned)').first();
      const missing = page.locator('.card-unowned:has(.edge-apex)').first();
      await expect(owned).toHaveCSS('filter', 'none');
      await expect(missing).toHaveCSS('filter', 'grayscale(1)');
      await missing.hover();
      await expect(missing).toHaveCSS('filter', 'grayscale(1)');
      await missing.click();
      await expect(missing.locator('.apex-fullart-wordmark')).toHaveCount(0);
      await expect(missing).toHaveCSS('filter', 'grayscale(1)');
      await expect(levels).toHaveCount(0);
      await missing.click();
      await expect(missing.locator('.card-back')).toBeVisible();
      await expect(missing).toHaveCSS('filter', 'grayscale(1)');
      await page.locator('.lex-screen .top-bar').getByText('TAKTIKEN', { exact: true }).click();
      await expect(page.locator('.card-grid .gti-label').first()).toHaveText('KOSTEN');
      await expect(page.locator('.card-grid .card-unowned').first()).toHaveCSS('filter', 'grayscale(1)');
      await expect(owned).toHaveCSS('filter', 'none');
      await expect(levels).toHaveCount(0);
    });

    test('collection and career screens fit the desktop viewport', async ({ page }, testInfo) => {
      test.setTimeout(60_000);
      await seedAgent(page);
      await page.goto('/');
      await page.getByRole('button', { name: /ohne prolog ins menü/i }).click();
      await page.getByRole('button', { name: 'ARSENAL', exact: true }).click();
      await page.getByRole('button', { name: /DECKS & UPGRADES/ }).click();
      await expect(page.locator('.inv-screen')).toBeVisible();
      await expect(page.locator('.inv-screen .level-badge').first()).toBeVisible();
      await capture(page, testInfo, '11-inventory');
      await page.locator('.game-shell-back').click();
      await page.getByRole('button', { name: /MARKT/ }).click();
      await expect(page.locator('.view-market .bm-product')).toHaveCount(3);
      await capture(page, testInfo, '12-market');
      await page.getByRole('button', { name: /Basic Datacache für 500 Credits öffnen/i }).click();
      const pack = page.locator('.bm-stage');
      await expect(pack.locator('.bm-case')).toBeVisible();
      if (process.env.UI_CAPTURE === '1') {
        await page.screenshot({ path: testInfo.outputPath('16-pack-opening.png') });
      }
      if (viewport.width === 1280) {
        await expect(pack.getByRole('button', { name: 'Nächste Karte', exact: true })).toBeEnabled();
        await expect(pack.locator('.bm-front .card-art-only')).toHaveCount(1);
      }
      await pack.getByRole('button', { name: 'Alle zeigen' }).click();
      await expect(pack.locator('.bm-result .card-art-only')).toHaveCount(3);
      await expect(pack.locator('.level-badge')).toHaveCount(0);
      await expectInViewport(pack.getByRole('button', { name: 'Fertig' }), viewport);
      await capture(page, testInfo, '17-pack-reveal');
      await pack.getByRole('button', { name: 'Fertig' }).click();
      await expect(pack).toBeHidden();
      await page.locator('.game-shell-back').click();
      await page.getByRole('button', { name: /GHOST AGENT/ }).click();
      await expect(page.getByText('GHOST NETWORK', { exact: true })).toBeVisible();
      await capture(page, testInfo, '13-agent');
      await page.locator('.game-shell-back').click();
      await page.getByRole('button', { name: 'KARRIERE', exact: true }).click();
      await page.getByRole('button', { name: /RANGLISTE/ }).click();
      await expect(page.getByText('RANGLISTE', { exact: true })).toBeVisible();
      await capture(page, testInfo, '14-leaderboard');
    });

    test('combat action remains visible during the prologue', async ({ page }, testInfo) => {
      test.setTimeout(60_000);
      await page.goto('/');
      await page.getByRole('button', { name: /sofort spielen/i }).click();
      await expect(page.locator('.match-coach')).toBeVisible();
      await expect(page.locator('.match-intro-content')).toBeHidden({ timeout: 15_000 });
      await expectInViewport(page.getByRole('button', { name: /ANGREIFEN/ }), viewport);
      await capture(page, testInfo, '10-combat');
    });
  });
}
