import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { createRoguelikeRun } from '../src/logic/roguelikeEngine.js';

const cards = JSON.parse(readFileSync(new URL('../src/data/cards.json', import.meta.url), 'utf8'));
const chars = [...cards.characters].sort((a, b) => a.gti - b.gti).slice(0, 5).map(card => ({ ...card, level: 1 }));
const effs = cards.effects.slice(0, 2).map(card => ({ ...card, level: 1 }));
const avatar = {
  id: 'avatar', name: 'NOVA', faction: 'Tech Cartel', type: 'std', level: 1, sp: 3, gti: 51,
  stats: { tech: 85, capital: 40, influence: 40, intrigue: 40, sabotage: 60, force: 40 },
};

async function seedRun(page, patch = {}) {
  const run = { ...createRoguelikeRun({ chars: [avatar, ...chars], effs, seed: 12345 }), ...patch };
  await page.addInitScript(({ run, avatar }) => {
    if (sessionStorage.getItem('journey-seeded')) return;
    sessionStorage.setItem('journey-seeded', '1');
    localStorage.setItem('aoc_avatar', JSON.stringify(avatar));
    localStorage.setItem('aoc_avatars', JSON.stringify([avatar, null, null, null, null]));
    localStorage.setItem('aoc_all_runs', JSON.stringify({ solo: run }));
    localStorage.setItem('aoc_meta_stats', JSON.stringify({ onboarding: { version: 2, status: 'complete', step: 3 } }));
  }, { run, avatar });
}

async function quickStart(page) {
  await page.getByRole('button', { name: /sofort spielen/i }).click();
}

async function startFreshRun(page) {
  await page.goto('/');
  await quickStart(page);
  await expect(page.locator('.match-coach')).toContainText('Prolog');
  await page.getByRole('button', { name: 'PROLOG ÜBERSPRINGEN' }).click();
  await page.getByRole('button', { name: 'Bestätigen' }).click();
  await page.getByLabel('Codename').fill('NOVA');
  await page.getByRole('button', { name: /run vorbereiten/i }).click();
  await expect(page.getByRole('heading', { name: 'AGENT WÄHLEN' })).toBeVisible();
  await page.getByRole('button', { name: /weiter zum loadout/i }).click();
  await expect(page.getByRole('heading', { name: 'Loadout', exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Weiter$/ }).click();
  await page.getByRole('button', { name: 'RUN STARTEN', exact: true }).click();
  await expect(page.locator('.roguelike-map-screen')).toBeVisible();
}

async function enterFirstNode(page) {
  await page.getByRole('button', { name: /Node 1 · NODE/ }).click();
  const details = page.getByRole('dialog', { name: 'Knotendetails' });
  await expect(details).toContainText('100 HP');
  await details.getByRole('button', { name: /KAMPF STARTEN/ }).click();
  await expect(page.locator('.match-coach')).toContainText('SEKTOR 1');
}

test('first run can be prepared, paused and resumed from its node', async ({ page }) => {
  await startFreshRun(page);
  await enterFirstNode(page);
  await page.getByRole('button', { name: 'PAUSIEREN' }).click();
  await page.getByRole('button', { name: 'Bestätigen' }).click();
  await expect(page.getByRole('button', { name: /SOLO-RUN FORTSETZEN/ })).toBeVisible();
  await page.getByRole('button', { name: /SOLO-RUN FORTSETZEN/ }).click();
  await expect(page.getByText(/Kampf unterbrochen/i)).toBeVisible();
  await enterFirstNode(page);
});

test('reloading during a fight returns to the saved node', async ({ page }) => {
  await startFreshRun(page);
  await enterFirstNode(page);
  await page.reload();
  await quickStart(page);
  await expect(page.getByText(/Kampf unterbrochen/i)).toBeVisible();
  await enterFirstNode(page);
});

test('a stale interrupted-node ID still lets the player open its current map node', async ({ page }) => {
  await seedRun(page, {
    sector: 6,
    node: 2,
    pendingEncounter: { id: 'legacy-map-node', step: 2, type: 'safehouse', target: 'Old System Backup' },
  });
  await page.goto('/');
  await quickStart(page);
  await expect(page.locator('.roguelike-map-screen')).toBeVisible();
  const safehouse = page.getByRole('button', { name: /Node 2 · SAFEHOUSE/ });
  await expect(safehouse).toHaveAttribute('aria-disabled', 'false');
  await safehouse.click();
  await expect(page.locator('.rl-node-dialog-overlay')).toBeVisible();
});

test('ending a run explains the result and offers a new setup', async ({ page }) => {
  await startFreshRun(page);
  await enterFirstNode(page);
  await page.getByRole('button', { name: 'RUN BEENDEN' }).click();
  await page.getByRole('button', { name: 'Bestätigen' }).click();
  await expect(page.getByText('Du hast den Run beendet.')).toBeVisible();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('aoc_all_runs')).solo)).toBeNull();
  await page.getByRole('button', { name: 'NEUEN RUN VORBEREITEN' }).click();
  await expect(page.getByRole('heading', { name: 'AGENT WÄHLEN' })).toBeVisible();
});

test('a partially edited loadout is restored after reload', async ({ page }) => {
  await page.goto('/');
  await quickStart(page);
  await page.getByRole('button', { name: 'PROLOG ÜBERSPRINGEN' }).click();
  await page.getByRole('button', { name: 'Bestätigen' }).click();
  await page.getByLabel('Codename').fill('NOVA');
  await page.getByRole('button', { name: /run vorbereiten/i }).click();
  await page.getByRole('button', { name: /weiter zum loadout/i }).click();
  await page.locator('.loadout-slot__remove').first().click();
  await expect(page.getByText('1 Agent noch wählen')).toBeVisible();
  await page.reload();
  await quickStart(page);
  await expect(page.getByText('1 Agent noch wählen')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Weiter$/ })).toBeDisabled();
});

test('creating an agent during setup returns to the selected agent', async ({ page }) => {
  await page.goto('/');
  await quickStart(page);
  await page.getByRole('button', { name: 'PROLOG ÜBERSPRINGEN' }).click();
  await page.getByRole('button', { name: 'Bestätigen' }).click();
  await page.getByLabel('Codename').fill('NOVA');
  await page.getByRole('button', { name: /run vorbereiten/i }).click();
  await page.getByRole('button', { name: /NEUEN AGENTEN ERSTELLEN/ }).click();
  await page.getByLabel(/Wie soll dein Agent heißen/).fill('VECTOR');
  for (let step = 0; step < 3; step += 1) await page.getByRole('button', { name: 'Weiter', exact: true }).click();
  await page.getByRole('button', { name: 'Agent erstellen', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'AGENT WÄHLEN' })).toBeVisible();
  await expect(page.getByRole('button', { name: /VECTOR/ })).toHaveAttribute('aria-pressed', 'true');
});

test('pausing the prologue retains the last completed clash', async ({ page }) => {
  await page.goto('/');
  await quickStart(page);
  await page.locator('.arena-card-wrapper .card-stat').first().click();
  await page.evaluate(() => {
    window.__clashObservedPhases = [];
    let previousPhase = null;
    const recordPhase = () => {
      const phase = document.querySelector('[aria-label="Clash-Ergebnis"]')?.getAttribute('data-clash-phase');
      if (phase && phase !== previousPhase) {
        window.__clashObservedPhases.push(phase);
        previousPhase = phase;
        if (phase === 'difference') {
          const element = document.querySelector('.clash-step__comparison');
          window.__clashComparisonVisible = Boolean(element?.getClientRects().length && getComputedStyle(element).visibility === 'visible');
        }
      }
    };
    new MutationObserver(recordPhase).observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ['data-clash-phase'],
    });
  });
  await page.getByRole('button', { name: /ANGREIFEN/ }).click();
  const clashResult = page.getByRole('dialog', { name: 'Clash-Ergebnis' });
  await expect(clashResult).toHaveAttribute('data-clash-phase', 'resolved', { timeout: 5_000 });
  expect(await page.evaluate(() => window.__clashComparisonVisible)).toBe(true);
  const phases = await page.evaluate(() => window.__clashObservedPhases);
  expect(phases).toEqual(expect.arrayContaining(['launch', 'impact', 'difference', 'base', 'resolved']));
  await clashResult.getByRole('button', { name: 'WEITER', exact: true }).click();
  await expect(page.locator('.match-coach')).toContainText('Clash 2 von 3');
  await page.getByRole('button', { name: 'PAUSIEREN' }).click();
  await page.getByRole('button', { name: 'Bestätigen' }).click();
  await page.getByLabel('SOFORT SPIELEN', { exact: true }).click();
  await expect(page.locator('.match-coach')).toContainText('Clash 2 von 3');
});

async function playNodeUntilOutcome(page, { weakest = false } = {}) {
  const result = page.getByRole('dialog', { name: 'Clash-Ergebnis' });
  const summary = page.locator('.reward-summary');
  const failure = page.getByRole('button', { name: 'NEUEN RUN VORBEREITEN' });
  for (let clash = 0; clash < 100; clash += 1) {
    await page.waitForFunction(() => {
      const visible = element => element && element.getBoundingClientRect().width > 0
        && element.getBoundingClientRect().height > 0 && getComputedStyle(element).visibility !== 'hidden';
      return visible(document.querySelector('[aria-label="Clash-Ergebnis"]'))
        || visible(document.querySelector('.reward-summary'))
        || visible(document.querySelector('.combat-action-option--attack button'))
        || visible(document.querySelector('.combat-action-option--block button'))
        || [...document.querySelectorAll('button')].some(button => button.textContent.includes('NEUEN RUN VORBEREITEN') && visible(button));
    }, undefined, { timeout: 15_000 });
    if (await summary.isVisible()) return 'reward';
    if (await failure.isVisible()) return 'failed';
    if (await result.isVisible()) {
      await result.getByRole('button', { name: 'WEITER', exact: true }).click();
      await expect(result).toBeHidden();
      continue;
    }
    const attack = page.getByRole('button', { name: /ANGREIFEN/ });
    if (await attack.isVisible()) {
      const stats = page.locator('.arena-card-wrapper .card-stat:not(.is-locked)');
      const values = await stats.locator('.stat-header b').allTextContents();
      const best = values.reduce((index, value, i) =>
        (weakest ? Number(value) < Number(values[index]) : Number(value) > Number(values[index])) ? i : index, 0);
      await stats.nth(best).click();
      if (await attack.isEnabled()) await attack.click();
      else {
        await page.getByRole('button', { name: /ERHOLEN/ }).click();
        await expect(page.locator('.arena-card-wrapper')).toHaveAttribute('data-selected-stat', '');
        continue;
      }
    } else {
      const block = page.getByRole('button', { name: /BLOCKEN/ });
      if (!await block.isVisible()) continue;
      await block.click({ timeout: 5000 });
    }
    await expect.poll(async () => await result.isVisible() || await summary.isVisible() || await failure.isVisible(), { timeout: 15_000 }).toBe(true);
  }
  return 'unfinished';
}

test('a fresh player clears the first node and chooses a reward', async ({ page }) => {
  test.setTimeout(180_000);
  await page.addInitScript(() => {
    const getRandomValues = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = array => {
      if (array instanceof Uint32Array && array.length === 1) {
        array[0] = 12345;
        return array;
      }
      return getRandomValues(array);
    };
  });
  await startFreshRun(page);
  await enterFirstNode(page);
  expect(await playNodeUntilOutcome(page)).toBe('reward');

  await expect(page.getByRole('heading', { name: 'Node geklärt' })).toBeVisible();
  const runMapButton = page.getByRole('button', { name: 'Run-Map öffnen und aktuelles Team ansehen' });
  await expect(runMapButton).toBeVisible();
  await runMapButton.click();
  const runMapPreview = page.getByRole('dialog', { name: 'Run-Map – aktuelles Team' });
  await expect(runMapPreview.locator('.rl-map-run-cards')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(runMapPreview).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Node geklärt' })).toBeVisible();
  await page.getByRole('button', { name: 'Weiter zur Kartenwahl' }).click();
  await page.getByRole('button', { name: /übernehmen$/ }).first().click();
  await expect(page.locator('.roguelike-map-screen')).toContainText('NODE 2/7');
});

test('a defeated player can prepare another run', async ({ page }) => {
  test.setTimeout(180_000);
  await seedRun(page, { currentHP: 1 });
  await page.goto('/');
  await quickStart(page);
  await enterFirstNode(page);
  expect(await playNodeUntilOutcome(page, { weakest: true })).toBe('failed');
  await expect(page.getByText('Deine Integrität ist aufgebraucht. Der Run ist beendet.')).toBeVisible();
  await page.getByRole('button', { name: 'NEUEN RUN VORBEREITEN' }).click();
  await expect(page.getByRole('heading', { name: 'AGENT WÄHLEN' })).toBeVisible();
});

test('an unfinished event resumes and can be passed without spending resources', async ({ page }) => {
  await seedRun(page, { node: 2, currentHP: 400, pendingEvent: { id: '1-2-2', step: 2, type: 'dataleak', target: 'Korrupter Code' } });
  await page.goto('/');
  await quickStart(page);
  await expect(page.getByText(/RISKANTES PROTOKOLL|DATA LEAK/).first()).toBeVisible();
  await page.reload();
  await quickStart(page);
  await page.getByRole('button', { name: 'Ohne Transfer weiter' }).click();
  await expect(page.locator('.roguelike-map-screen')).toContainText('NODE 3/7');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('aoc_all_runs')).solo.currentHP)).toBe(400);
});

test('a paid safehouse can be passed when credits are low', async ({ page }) => {
  await seedRun(page, { seed: 12, node: 6, currentHP: 200 });
  await page.addInitScript(() => localStorage.setItem('aoc_credits', '0'));
  await page.goto('/');
  await quickStart(page);
  await page.getByRole('button', { name: /Node 6 · SAFEHOUSE/ }).click();
  const details = page.getByRole('dialog', { name: 'Knotendetails' });
  await expect(details.getByText('Nicht genügend Credits für eine Reparatur.')).toBeVisible();
  await details.getByRole('button', { name: 'Ohne Heilung weiter' }).click();
  await expect(page.locator('.roguelike-map-screen')).toContainText('NODE 7/7');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('aoc_all_runs')).solo.currentHP)).toBe(200);
});

test('an unclaimed reward survives reload and advances only once', async ({ page }) => {
  const pendingReward = {
    stage: 'draft', draft: cards.characters.slice(20, 23).map(card => ({ ...card, level: 1 })),
    hpUpdate: { next: 450, max: 500, winHeal: 50 }, loot: { sp: 0, credits: 86, xp: 25, score: 200 },
  };
  await seedRun(page, { currentHP: 450, pendingReward });
  await page.goto('/');
  await quickStart(page);
  await expect(page.getByText(/Wähle eine Karte. Vorhandene Karten/i)).toBeVisible();
  await page.reload();
  await quickStart(page);
  await page.getByRole('button', { name: /ABLEHNEN/ }).click();
  await expect(page.locator('.roguelike-map-screen')).toContainText('NODE 2/7');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('aoc_all_runs')).solo.pendingReward)).toBeNull();
});

test('pack reveals count each pull in order and mark only the active team', async ({ page }, testInfo) => {
  const planned = cards.characters.find(card => card.type === 'apex');
  const owned = chars[0];
  await seedRun(page);
  await page.addInitScript(({ planned, owned }) => {
    if (sessionStorage.getItem('packs-seeded')) return;
    sessionStorage.setItem('packs-seeded', '1');
    localStorage.setItem('aoc_inventory', JSON.stringify([owned]));
    localStorage.setItem('aoc_team_library_v1', JSON.stringify({
      teams: [{ id: 'my-team', name: 'Mein Team', characterKeys: ['id:' + planned.id], tacticKeys: [] }],
      activeByRun: { 12345: 'my-team' },
    }));
    const pack = { id: 'first', name: 'Testcache', color: '#62efff',
      cards: [{ ...planned, id: 'instance-1', isNew: false }, { ...planned, isNew: true }, { ...owned, isNew: true }] };
    localStorage.setItem('aoc_reward_packs', JSON.stringify([pack, { ...pack, id: 'second', cards: [planned] }]));
  }, { planned, owned });

  await page.emulateMedia({ reducedMotion: 'reduce' });
  async function openReward() {
    await page.getByRole('button', { name: /ohne prolog ins menü/i }).click();
    await page.getByRole('button', { name: /^ARSENAL/ }).click();
    await page.getByRole('button', { name: /MARKT/ }).click();
    await page.locator('.bm-stack').first().click();
  }
  await page.goto('/');
  await openReward();
  // The reveal saves higher rarities for last. The two Apex copies stay in draw order.
  const pulls = page.locator('.bm-result');
  await expect(pulls.locator('.bm-status')).toHaveText(['Duplikat', 'Neu', 'Duplikat']);
  await expect(pulls.nth(2).locator('.bm-status')).toHaveAttribute('title', '2× in deiner Sammlung');
  const freshArt = pulls.nth(1).locator('.bm-card');
  const glowOpacity = () => freshArt.evaluate(art => getComputedStyle(art, '::after').opacity);
  await expect.poll(glowOpacity).toBe('1');
  await expect(pulls.locator('[data-new-glow]')).toHaveCount(1);
  await expect(pulls.nth(2).locator('.team-plan-mark')).toBeVisible();
  await expect(pulls.nth(1).locator('.team-plan-mark')).toBeVisible();
  await expect(pulls.nth(0).locator('.team-plan-mark')).toHaveCount(0);
  await expect(pulls.nth(1).locator('.bm-card')).toHaveCSS('opacity', '1');
  await expect(pulls.locator('.new-tag')).toHaveCount(0);
  if (process.env.UI_CAPTURE === '1') {
    await expect.poll(() => pulls.locator('.card-photo-frame img').evaluateAll(images =>
      images.length === 3 && images.every(image => image.complete && image.naturalWidth > 0))).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('pack-status.png') });
  }
  const desktop = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  const mark = await pulls.nth(1).locator('.team-plan-mark').boundingBox();
  const score = await pulls.nth(1).locator('.gti-core').boundingBox();
  expect(mark.x + mark.width).toBeLessThanOrEqual(score.x + 1);
  if (process.env.UI_CAPTURE === '1') await page.screenshot({ path: testInfo.outputPath('pack-status-mobile.png') });
  await page.setViewportSize(desktop);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await freshArt.hover();
  await expect.poll(glowOpacity).toBe('0');
  await page.mouse.move(0, 0);
  await expect.poll(glowOpacity).toBe('0');
  await expect(pulls.nth(1).locator('.bm-status')).toHaveText('Neu');
  await page.getByRole('button', { name: 'Fertig' }).click();
  await page.evaluate(() => {
    const library = JSON.parse(localStorage.getItem('aoc_team_library_v1'));
    library.activeByRun[12345] = null;
    localStorage.setItem('aoc_team_library_v1', JSON.stringify(library));
  });
  await page.reload();
  await openReward();
  const single = page.locator('.bm-stage');
  await expect(single.locator('.bm-front .card-art-only')).toBeVisible();
  await expect(single.locator('.bm-status')).toHaveText(['Duplikat']);
  await expect(single.locator('.bm-status')).toHaveAttribute('title', '3× in deiner Sammlung');
  await expect(single.locator('[data-new-glow]')).toHaveCount(0);
  await expect(single.locator('.team-plan-mark')).toHaveCount(0);
});

test('a chosen draft resumes at the remaining augmentation', async ({ page }, testInfo) => {
  await seedRun(page, {
    pendingReward: {
      draft: [chars[0], ...cards.characters.slice(20, 22)].map(card => ({ ...card, level: 1 })),
      hpUpdate: { next: 450, max: 500, winHeal: 50 }, loot: { credits: 86 },
      augments: [{ id: 'test-module', type: 'data_siphon', name: 'DATA SIPHON', desc: 'Mehr Credits' }],
    },
  });
  await page.goto('/');
  await quickStart(page);
  await page.getByRole('button', { name: 'Weiter zur Kartenwahl' }).click();
  const duplicateCard = page.getByRole('button', { name: `${chars[0].name} verbessern` });
  await expect(duplicateCard.locator('.draft-result')).toHaveText('Level 1 → 2');
  await expect(duplicateCard.getByRole('img', { name: 'Im aktiven Teamplan' })).toBeVisible();
  await expect(page.getByRole('button', { name: /übernehmen$/ }).first().locator('.team-plan-mark')).toHaveCount(0);
  await expect(duplicateCard.locator('.level-badge')).toHaveText('LVL 1');
  await expect(duplicateCard.locator('.card-stat-upgrade-delta')).toHaveCount(0);
  if (process.env.UI_CAPTURE === '1') await page.screenshot({ path: testInfo.outputPath('draft-status.png') });
  await duplicateCard.hover();
  await expect(duplicateCard.locator('.draft-result')).toHaveText('Level 1 → 2');
  await expect(duplicateCard.locator('.level-badge')).toHaveText('LVL 2');
  await expect(duplicateCard.locator('.card-stat-upgrade-delta').first()).toHaveText('+2');
  await page.mouse.move(0, 0);
  await expect(duplicateCard.locator('.level-badge')).toHaveText('LVL 1');
  await duplicateCard.click();
  await expect(page.getByRole('heading', { name: 'NEURAL AUGMENTATION' })).toBeVisible();
  await expect.poll(() => page.evaluate(name => {
    const run = JSON.parse(localStorage.getItem('aoc_all_runs')).solo;
    return run.runDeck.chars.find(card => card.name === name)?.level || 1;
  }, chars[0].name)).toBe(2);
  const runMapButton = page.getByRole('button', { name: 'Run-Map öffnen und aktuelles Team ansehen' });
  await expect(runMapButton).toBeVisible();
  await runMapButton.click();
  const runMapPreview = page.getByRole('dialog', { name: 'Run-Map – aktuelles Team' });
  await expect(runMapPreview.locator('.rl-map-run-cards')).toBeVisible();
  await runMapPreview.getByRole('button', { name: /ZURÜCK ZUR AUSWAHL/ }).click();
  await expect(runMapPreview).toBeHidden();
  await page.reload();
  await quickStart(page);
  await expect(page.getByRole('heading', { name: 'NEURAL AUGMENTATION' })).toBeVisible();
  await page.getByRole('button', { name: /DATA SIPHON/ }).click();
  await expect(page.locator('.roguelike-map-screen')).toContainText('NODE 2/7');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('aoc_all_runs')).solo.augments.length)).toBe(1);
});

test('the final checkpoint can finish the run', async ({ page }) => {
  await seedRun(page, {
    sector: 5, node: 7,
    pendingReward: { stage: 'transcendence', isTranscendenceTrigger: true, draft: [], hpUpdate: { next: 400, max: 500 }, loot: {} },
  });
  await page.goto('/');
  await quickStart(page);
  await expect(page.getByRole('heading', { name: 'RUN ABGESCHLOSSEN' })).toBeVisible();
  await page.getByRole('button', { name: 'RUN ABSCHLIESSEN' }).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('aoc_all_runs')).solo)).toBeNull();
});

test('the final checkpoint can continue into the next endless sector', async ({ page }) => {
  await seedRun(page, {
    sector: 5, node: 7,
    pendingReward: { stage: 'transcendence', isTranscendenceTrigger: true, draft: [], hpUpdate: { next: 400, max: 500 }, loot: {} },
  });
  await page.goto('/');
  await quickStart(page);
  await page.getByRole('button', { name: 'ENDLOS-MODUS STARTEN' }).click();
  await expect(page.locator('.roguelike-map-screen')).toContainText('SEKTOR 6');
  await expect.poll(() => page.evaluate(() => {
    const run = JSON.parse(localStorage.getItem('aoc_all_runs')).solo;
    return [run.sector, run.node, run.endless, run.pendingReward];
  })).toEqual([6, 1, true, null]);
});
