import { test, expect } from '@playwright/test';

test.describe.configure({ mode: 'parallel' });

const sizes = [[360, 640], [390, 844], [430, 932]];

test.describe('Langsamer oder fehlgeschlagener Bildabruf', () => {
  test.use({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  test('Kartenname, Werte und Angriff bleiben nutzbar', async ({ page }) => {
    await page.addInitScript(() => {
      const supports = CSS.supports.bind(CSS);
      CSS.supports = (...args) => args[1] === 'scale(calc(100cqi / 360px))' ? false : supports(...args);
    });
    let releaseImages;
    const release = new Promise(resolve => { releaseImages = resolve; });
    await page.route('**/card-art/*-play.webp', async route => {
      await release;
      await route.fulfill({ status: 404, body: '' });
    });
    try {
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: /sofort spielen/i }).tap();
      await expect(page.getByLabel('Kartenbild wird geladen')).toBeVisible();
    } finally { releaseImages(); }
    await expect(page.locator('.phone-card-back')).toHaveCount(0);
    const handCard = page.locator('.phone-hand-card').first();
    const canvas = handCard.locator('.magic-scaler-inner');
    await expect.poll(() => canvas.evaluate(el => el.style.transform)).toContain('scale(');
    const handBox = await handCard.boundingBox();
    expect((await canvas.boundingBox()).width).toBeLessThan(handBox.width * 1.2);
    await expect(page.locator('.phone-facecard .card-name')).toHaveText(/\S/);
    await page.locator('.phone-facecard .card-stat').first().tap();
    await page.getByRole('button', { name: /ANGREIFEN/ }).tap();
    await expect(page.getByRole('dialog', { name: 'Clash-Ergebnis' })).toBeVisible();
  });
});

async function expectOnScreen(button) {
  await expect(button).toBeVisible();
  expect(await button.evaluate(el => {
    const rect = el.getBoundingClientRect();
    return rect.left >= 0 && rect.right <= innerWidth + 1 && rect.top >= 0 && rect.bottom <= innerHeight + 1;
  })).toBe(true);
}

for (const [width, height] of sizes) {
  test.describe(`Mobile Solo · ${width} × ${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true });
    test('vom Einstieg bis zur ersten Belohnung', async ({ page }, testInfo) => {
      test.setTimeout(180_000);
      page.setDefaultTimeout(10_000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(() => {
        const original = crypto.getRandomValues.bind(crypto);
        crypto.getRandomValues = values => {
          if (values instanceof Uint32Array && values.length === 1) { values[0] = 12345; return values; }
          return original(values);
        };
      });
      const action = name => page.getByRole('button', { name });
      await page.goto('/');
      await action(/sofort spielen/i).tap();
      const stats = page.locator('.phone-facecard');
      await stats.locator('.card-stat').first().tap();
      await expectOnScreen(action(/ANGREIFEN/));
      await expect(stats).toHaveAttribute('data-selected-stat', 'tech');
      const art = page.locator('.phone-facecard .card-photo-frame img');
      await expect.poll(() => art.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
      await expect(page.locator('.match-intro-content')).toBeHidden();
      await page.screenshot({path: testInfo.outputPath('kampf.png')});
      const handCard = page.locator('.phone-hand-card').nth(1);
      await expect(stats.locator('.card-stat')).toHaveCount(6);
      const hand = page.getByRole('group', {name:'Kartenhand'});
      await expectOnScreen(hand);
      const handBox = await hand.boundingBox();
      const actionsBox = await page.locator('.phone-actions').boundingBox();
      expect(handBox.y).toBeGreaterThanOrEqual(actionsBox.y + actionsBox.height - 1);
      expect(height - handBox.y - handBox.height).toBeLessThan(30);
      for (const stat of await stats.locator('.card-stat').all()) {
        await expectOnScreen(stat);
        expect(await stat.evaluate(el => {
          const label = el.querySelector('.card-stat-category span:last-child').getBoundingClientRect();
          return label.right <= el.querySelector('b').getBoundingClientRect().left;
        })).toBe(true);
        await stat.tap();
        await expect(stat).toHaveAttribute('aria-pressed', 'true');
      }
      await stats.locator('.card-stat').first().tap();
      const source = await handCard.boundingBox();
      const target = await art.boundingBox();
      const image = handCard.locator('img');
      await expect.poll(() => image.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
      const sourceUrl = await image.getAttribute('src');
      const requested = [];
      const track = request => requested.push(request.url());
      page.on('request', track);
      if (page.context().browser().browserType().name() === 'chromium') {
        const client = await page.context().newCDPSession(page);
        const touch = (type, points) => client.send('Input.dispatchTouchEvent', {type, touchPoints: points});
        await touch('touchStart', [{x: source.x + source.width / 2, y: source.y + source.height / 2}]);
        await touch('touchMove', [{x: target.x + target.width / 2, y: target.y + target.height / 2}]);
        await touch('touchEnd', []);
        await client.detach();
      } else {
        await handCard.tap();
      }
      await expect(handCard).toHaveAttribute('aria-pressed', 'true');
      await expect(art).toHaveAttribute('src', sourceUrl);
      page.off('request', track);
      expect(requested.filter(url => url.endsWith(sourceUrl.replace(/^\.\//, '/')))).toEqual([]);
      await page.getByRole('button', { name: /Kartendetails öffnen/ }).tap();
      const details = page.getByRole('dialog', { name: 'Kartendetails' });
      await expect(details.locator('img').first()).toBeVisible();
      await details.getByRole('button', {name:'Schließen'}).tap();
      await page.setViewportSize({width: height, height: width});
      await expectOnScreen(action(/ANGREIFEN/));
      await page.setViewportSize({width, height});
      await expect(stats).toHaveAttribute('data-selected-stat', 'tech');
      await page.locator('.phone-run-menu summary').tap();
      await action(/PROLOG ÜBERSPRINGEN/i).tap();
      await action(/^Bestätigen$/i).tap();
      await page.getByLabel('Codename').fill('NOVA');
      await action(/Run vorbereiten/i).tap();
      await action(/Weiter zum Loadout/i).tap();
      await action(/^Weiter$/i).tap();
      await action(/^Run starten$/i).tap();
      await action(/^Node 1 ·/).tap();
      await action(/KAMPF STARTEN/i).tap();
      await expect(stats).toBeVisible();
      await page.reload();
      await action(/sofort spielen/i).tap();
      await expect(page.getByText(/Kampf unterbrochen/i).filter({ visible: true })).toBeVisible();
      await action(/^Node 1 ·/).tap();
      await action(/KAMPF STARTEN/i).tap();
      const reward = page.getByRole('heading', {name:'Node geklärt'});
      const result = page.getByRole('dialog', {name:'Clash-Ergebnis'});
      for (let turn = 0; turn < 100; turn++) {
        const attack = action(/ANGREIFEN/);
        const block = action(/BLOCKEN/);
        await expect(reward.or(result).or(attack).or(block).first()).toBeVisible();
        if (await reward.isVisible()) break;
        if (await result.isVisible()) {
          await expect(result.locator('.clash-footer-button--continue')).toBeEnabled();
          await expectOnScreen(result.locator('.clash-card--player'));
          await expectOnScreen(result.locator('.clash-card--enemy'));
          await expectOnScreen(result.locator('.phone-clash-score'));
          await expectOnScreen(result.locator('.clash-footer-button--continue'));
          const isFinal = await result.locator('.clash-footer-button--deck').isVisible();
          await result.getByRole('button', {name:'WEITER',exact:true}).tap();
          await expect(result).toBeHidden();
          if (isFinal) { await expect(reward).toBeVisible(); break; }
          continue;
        }
        if (await attack.isVisible()) {
          const options = stats.locator('.card-stat[aria-disabled=false]');
          const values = (await options.locator('b').allTextContents()).map(Number);
          await options.nth(values.indexOf(Math.max(...values))).tap();
          if (await attack.isEnabled()) await attack.tap();
          else { await action(/ERHOLEN/).tap(); continue; }
        } else await block.tap();
        await expect(result.or(reward).first()).toBeVisible({timeout:15000});
      }
      await expect(reward).toBeVisible();
      await action(/Run-Map öffnen und aktuelles Team ansehen/i).tap();
      const preview = page.getByRole('dialog', { name: 'Run-Map – aktuelles Team' });
      await expect(preview.getByRole('region', {name:'Aktuelles Team'})).toContainText('NOVA');
      await preview.getByRole('button', {name:/ZURÜCK ZUR AUSWAHL/}).tap();
      await action(/Weiter zur Kartenwahl/i).tap();
      const choice = action(/übernehmen$|verbessern$/i).first();
      await expectOnScreen(choice);
      await choice.tap();
      await expect(page.locator('.roguelike-map-screen')).toContainText('NODE 2/7');
      expect(errors).toEqual([]);
    });
  });
}

