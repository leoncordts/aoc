import { expect, test } from '@playwright/test';

async function enterOffline(page) {
  const guest = page.getByRole('button', { name: /ohne prolog ins menü/i });
  await expect(guest).toBeVisible();
  await guest.click();
}

async function expectPrimaryActionInViewport(page, name) {
  const action = page.getByRole('button', { name });
  await expect(action).toBeVisible();
  const box = await action.boundingBox();
  const viewport = page.viewportSize();
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
}

async function installMotionProbe(page) {
  await page.addInitScript(() => {
    window.__uiTransitions = [];
    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      value(callback) {
        const result = callback();
        const finished = Promise.resolve(result).then(() => {
          window.__uiTransitions.push({
            direction: document.documentElement.dataset.uiDirection,
            kind: document.documentElement.dataset.uiTransition,
          });
        });
        return { finished, skipTransition() {} };
      },
    });
  });
}

test('field manual opens with F1, filters terms and closes with Escape', async ({ page }) => {
  await page.goto('/');
  await enterOffline(page);

  await page.keyboard.press('F1');
  const dialog = page.getByRole('dialog', { name: 'Spielhilfe' });
  await expect(dialog).toBeVisible();
  await dialog.getByPlaceholder('BEGRIFF SUCHEN').fill('GTI');
  await expect(dialog).toContainText('450 GTI');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('field manual remains usable at desktop target sizes', async ({ page }) => {
  await page.goto('/');
  await enterOffline(page);
  for (const viewport of [{ width: 1280, height: 720 }, { width: 1920, height: 1080 }, { width: 2560, height: 1440 }]) {
    await page.setViewportSize(viewport);
    await page.keyboard.press('F1');
    const dialog = page.getByRole('dialog', { name: 'Spielhilfe' });
    await expect(dialog).toBeVisible();
    const box = await dialog.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
    await page.keyboard.press('Escape');
  }
});

test('agent creation stays focused and fits the 720p desktop viewport', async ({ page }) => {
  await page.goto('/');
  await enterOffline(page);
  await page.getByRole('button', { name: 'ARSENAL', exact: true }).click();
  await page.getByRole('button', { name: /GHOST AGENT/ }).click();
  await page.getByRole('button', { name: 'NEUER AGENT' }).first().click();

  await expect(page.getByRole('heading', { name: 'Codename', exact: true })).toBeVisible();
  await page.getByLabel(/Wie soll dein Agent heißen/).fill('NOVA');
  await expectPrimaryActionInViewport(page, /weiter/i);
  await page.getByRole('button', { name: /weiter/i }).click();
  await expect(page.getByRole('heading', { name: 'Fraktion', exact: true })).toBeVisible();
  const factionExplanation = page.locator('.ui-choice-detail');
  await expect(factionExplanation.locator('.rich-game-text__token--faction')).toContainText('Bureaucracy Apparatus');
  await expect(factionExplanation.locator('.rich-game-text__token--intrigue')).toContainText('Intrige');
  await expect(factionExplanation.locator('.rich-game-text__token--capital')).toContainText('Kapital');
  await expect(page.locator('.ui-choice__meta .rich-game-text__token')).toHaveCount(0);
  await expectPrimaryActionInViewport(page, /weiter/i);
  await page.getByRole('button', { name: /weiter/i }).click();
  await expect(page.getByRole('heading', { name: 'Rolle', exact: true })).toBeVisible();
  await expectPrimaryActionInViewport(page, /weiter/i);
  await page.getByRole('button', { name: /weiter/i }).click();
  await expect(page.getByRole('heading', { name: 'Portrait & Fokus', exact: true })).toBeVisible();
  await expectPrimaryActionInViewport(page, /agent erstellen/i);

  const sizing = await page.locator('.agent-editorial').evaluate(element => ({
    clientHeight: element.clientHeight,
    scrollHeight: element.scrollHeight,
  }));
  expect(sizing.scrollHeight).toBeLessThanOrEqual(sizing.clientHeight);
});

test('loadout builder stays focused, readable and free of legacy rule panels', async ({ page }) => {
  await page.addInitScript(() => {
    const agent = {
      id: 'avatar',
      name: 'LEON',
      title: 'Warlord',
      faction: 'Bureaucracy Apparatus',
      gti: 51,
      level: 1,
      stats: { tech: 45, capital: 40, influence: 40, intrigue: 60, sabotage: 40, force: 80 },
    };
    localStorage.setItem('aoc_avatar', JSON.stringify(agent));
    localStorage.setItem('aoc_avatars', JSON.stringify([agent, null, null, null, null]));
  });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');
  await enterOffline(page);
  await page.getByRole('button', { name: 'SPIELEN', exact: true }).click();
  await page.getByRole('button', { name: /ROGUE-LITE SOLO/ }).click();
  await page.getByRole('button', { name: /Weiter zum Loadout/i }).click();

  await expect(page.getByRole('heading', { name: 'Loadout', exact: true })).toBeVisible();
  await expect(page.getByText('SQUAD-REKRUTIERUNG')).toHaveCount(0);
  await expect(page.getByText('LOADOUT-REGELN')).toHaveCount(0);
  await expect(page.locator('.loadout-agent')).toContainText('Bureaucracy Apparatus');
  await expect(page.locator('.loadout-agent .loadout-slot__mark')).toHaveText('🏛');

  const step = page.locator('.run-setup-progress');
  const stepBox = await step.boundingBox();
  expect(stepBox.y).toBeGreaterThanOrEqual(72);
  await expectPrimaryActionInViewport(page, /^Weiter$/i);

  await page.getByRole('button', { name: /Vorschlag verwenden/i }).click();
  await page.getByRole('button', { name: 'Taktiken 2/2', exact: true }).click();
  const tacticSlots = page.locator('.loadout-roster__section').nth(1);
  await expect(tacticSlots.getByText('Taktik', { exact: true })).toHaveCount(2);
  expect(await page.locator('.loadout-roster__section').first().locator('.loadout-slot__mark').allTextContents()).not.toContain('A');
  await expect(page.getByText('IM SQUAD', { exact: true })).toHaveCount(0);
  await expect(page.locator('.loadout-card-selection')).toHaveCount(2);
  await expectPrimaryActionInViewport(page, /^Weiter$/i);
});

async function resolvePrologueClash(page) {
  await page.getByRole('dialog', { name: 'Clash-Ergebnis' }).getByRole('button', { name: 'WEITER', exact: true }).click();
}

async function waitForPrologueMatch(page) {
  await expect(page.locator('#game-ui.match-center-stage')).toBeVisible();
  await expect(page.locator('.match-intro-content')).toBeHidden({ timeout: 8_000 });
}

test('new guest reaches the first run through the three-clash prologue', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /sofort spielen/i }).click();
  await waitForPrologueMatch(page);

  // Der Prolog ist der echte Kampfbildschirm mit Hinweiszeile.
  await expect(page.locator('.match-coach')).toContainText(/clash 1 von 3/i);
  await expect(page.locator('.arena-card-wrapper .level-badge')).toHaveText('LVL 1');
  await expect(page.locator('.hand-hub')).toBeVisible();
  for (const viewport of [{ width: 1280, height: 720 }, { width: 1920, height: 1080 }, { width: 2560, height: 1440 }]) {
    await page.setViewportSize(viewport);
    const action = page.getByRole('button', { name: /ANGREIFEN/ });
    const box = await action.boundingBox();
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
  }
  await page.setViewportSize({ width: 1280, height: 720 });

  await page.locator('.arena-card-wrapper .card-stat').first().click();
  await page.getByRole('button', { name: /ANGREIFEN/ }).click();
  await resolvePrologueClash(page);

  await expect(page.locator('.match-coach')).toContainText(/clash 2 von 3/i);
  await page.getByRole('button', { name: /BLOCKEN/ }).click();
  await resolvePrologueClash(page);

  await expect(page.locator('.match-coach')).toContainText(/clash 3 von 3/i);
  await page.locator('.arena-card-wrapper .card-stat:not(.is-locked)').nth(1).click();
  await page.getByRole('button', { name: /ANGREIFEN/ }).click();
  await resolvePrologueClash(page);

  await page.getByLabel('Codename').fill('NOVA');
  await page.getByRole('button', { name: /run vorbereiten/i }).click();
  await expect(page.getByRole('heading', { name: 'AGENT WÄHLEN' })).toBeVisible();
  await page.getByRole('button', { name: /Weiter zum Loadout/i }).click();
  await expect(page.getByRole('heading', { name: 'Loadout', exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Weiter$/i }).click();
  await page.getByRole('button', { name: 'RUN STARTEN', exact: true }).click();
  await expect(page.locator('.roguelike-map-screen')).toContainText('SEKTOR 1');
});

test('an established player is never forced into the prologue', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('aoc_avatar', JSON.stringify({
      id: 'avatar',
      name: 'VETERAN',
      faction: 'Tech Cartel',
      level: 1,
      stats: { tech: 85, capital: 40, influence: 40, intrigue: 40, sabotage: 60, force: 40 },
    }));
  });
  await page.goto('/');
  await page.getByRole('button', { name: /sofort spielen/i }).click();
  await expect(page.getByRole('heading', { name: /ghost node/i })).toBeVisible();
  await expect(page.locator('.match-coach')).toHaveCount(0);
});

test('an interrupted prologue resumes at the next completed clash', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /sofort spielen/i }).click();
  await waitForPrologueMatch(page);
  await page.locator('.arena-card-wrapper .card-stat').first().click();
  await page.getByRole('button', { name: /ANGREIFEN/ }).click();
  await resolvePrologueClash(page);
  await expect(page.locator('.match-coach')).toContainText(/clash 2 von 3/i);
  await page.reload();
  await page.getByRole('button', { name: /sofort spielen/i }).click();
  await waitForPrologueMatch(page);
  await expect(page.locator('.match-coach')).toContainText(/clash 2 von 3/i);
  await page.getByRole('button', { name: 'PROLOG ÜBERSPRINGEN' }).click();
  await page.getByRole('button', { name: 'Bestätigen' }).click();
  await expect(page.getByRole('heading', { name: /wie nennen wir dich/i })).toBeVisible();
});

test('route motion follows navigation depth and back direction', async ({ page }) => {
  await installMotionProbe(page);
  await page.goto('/');
  await enterOffline(page);

  await page.getByRole('button', { name: 'ARSENAL', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'ARSENAL', exact: true })).toBeVisible();
  await page.getByRole('button', { name: /MARKT/ }).click();
  await expect(page.locator('.game-shell-breadcrumb')).toContainText('MARKT');
  await page.locator('.game-shell-back').click();
  await expect(page.getByRole('heading', { name: 'ARSENAL', exact: true })).toBeVisible();

  await expect.poll(() => page.evaluate(() => window.__uiTransitions)).toEqual([
    { direction: 'fade', kind: 'context' },
    { direction: 'forward', kind: 'route' },
    { direction: 'back', kind: 'route' },
  ]);
});

test('reduced motion bypasses route animation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await installMotionProbe(page);
  await page.goto('/');
  await enterOffline(page);
  await page.getByRole('button', { name: 'ARSENAL', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'ARSENAL', exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__uiTransitions.length)).toBe(0);
});

test('center-stage combat stays clear, animated and usable at desktop sizes', async ({ page }) => {
  await page.addInitScript(() => {
    window.history.replaceState({
      aocRoute: { area: 'match', screen: 'live', params: {}, origin: null },
    }, '', window.location.href);
  });
  await page.goto('/');
  await enterOffline(page);
  const combat = page.locator('#game-ui.match-center-stage');
  await expect(combat).toBeVisible();
  await expect(page.locator('.match-intro-content')).toBeHidden({ timeout: 5_000 });

  for (const viewport of [{ width: 1280, height: 720 }, { width: 1920, height: 1080 }, { width: 2560, height: 1440 }]) {
    await page.setViewportSize(viewport);
    for (const selector of ['.arena-card-wrapper', '.cockpit-action-column', '.hand-hub']) {
      const box = await page.locator(selector).boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
    }
  }

  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(page.locator('.energy-pip')).toHaveCount(10);
  await expect(page.locator('.energy-pip.is-filled')).toHaveCount(6);
  await expect(page.locator('.right-bars')).toHaveCount(0);
  await expect(page.getByText('STAT AUF KARTE WÄHLEN', { exact: true })).toBeVisible();

  const stat = page.locator('.arena-card-wrapper .card-stat').filter({ hasNotText: '🔒' }).first();
  await stat.locator('.card-stat-term').hover();
  await page.waitForTimeout(250);
  await expect(page.locator('.game-term-popover')).toHaveCount(0);
  await expect(page.locator('.game-term-popover')).toBeVisible({ timeout: 500 });
  await page.mouse.move(0, 0);
  await expect(page.locator('.game-term-popover')).toBeHidden();

  await stat.click();
  await expect(stat).toHaveClass(/selected-player/);
  const selectedBackground = await stat.evaluate(element => getComputedStyle(element).backgroundColor);
  const neutralBackground = await page.locator('.arena-card-wrapper .card-stat:not(.selected-player)').first().evaluate(element => getComputedStyle(element).backgroundColor);
  expect(selectedBackground).not.toBe(neutralBackground);
  await expect(page.locator('.game-term-popover')).toHaveCount(0);
  const attackButton = page.getByRole('button', { name: /ANGREIFEN/ });
  await expect(attackButton).toBeEnabled();

  const attackHint = page.locator('#combat-action-hint-attack');
  await attackButton.hover();
  expect(await attackHint.evaluate(element => getComputedStyle(element).opacity)).toBe('0');
  await page.waitForTimeout(500);
  expect(Number(await attackHint.evaluate(element => getComputedStyle(element).opacity))).toBeGreaterThan(0.9);
  await expect(attackHint).toContainText('Verlässlicher Angriff');
  await expect(attackHint).not.toContainText(/ERGEBNIS|\d+\s*HP/);
  await page.mouse.move(1, 1);
  await page.waitForTimeout(180);
  expect(await attackHint.evaluate(element => getComputedStyle(element).opacity)).toBe('0');

  const motion = await page.locator('.arena-card-wrapper').evaluate(element => getComputedStyle(element).animationName);
  expect(motion).toContain('match-card-focus');

  await attackButton.click();
  const result = page.getByRole('dialog', { name: 'Clash-Ergebnis' });
  await expect(result).toBeVisible();
  await expect(result.getByText('CLASH', { exact: true })).toBeVisible();
  await expect(result.getByRole('button', { name: 'WEITER', exact: true })).toBeVisible();
  const resultBox = await result.boundingBox();
  expect(resultBox.width).toBeLessThanOrEqual(1280);
  expect(resultBox.height).toBeLessThanOrEqual(720);

  await result.getByRole('button', { name: 'WEITER', exact: true }).click();
  const incomingStat = page.locator('.arena-card-wrapper .card-stat.selected-ai');
  await expect(incomingStat).toHaveCount(1);
  const incomingStatLabel = await incomingStat.innerText();
  await page.waitForTimeout(1_000);
  await expect(incomingStat).toHaveCount(1);
  expect(await incomingStat.innerText()).toBe(incomingStatLabel);

  const blockButton = page.getByRole('button', { name: /BLOCKEN/ });
  const blockHint = page.locator('#combat-action-hint-block');
  await blockButton.hover();
  await page.waitForTimeout(500);
  await expect(blockHint).toContainText('Sichere Abwehr');
  await expect(blockHint).not.toContainText(/ERGEBNIS|\d+\s*HP/);
});
