import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ROGUE_DRAFT_UPGRADE_CHANCE,
  getEliteUpgradeIndex,
  getRogueEnemyProfile,
  getRogueWinHeal,
} from '../src/logic/roguelikeEngine.js';

test('enemy strength rises steadily with the sector', () => {
  assert.deepEqual(getRogueEnemyProfile({ sector: 1, nodeType: 'standard' }), { difficulty: 1, cardLevel: 1 });
  assert.deepEqual(getRogueEnemyProfile({ sector: 1, nodeType: 'boss' }), { difficulty: 2, cardLevel: 1 });
  assert.deepEqual(getRogueEnemyProfile({ sector: 5, nodeType: 'boss' }), { difficulty: 4, cardLevel: 3 });
  for (const nodeType of ['standard', 'elite', 'boss']) {
    let previous = { difficulty: 0, cardLevel: 0 };
    for (let sector = 1; sector <= 5; sector += 1) {
      const profile = getRogueEnemyProfile({ sector, nodeType });
      assert.ok(profile.difficulty >= previous.difficulty && profile.cardLevel >= previous.cardLevel, `${nodeType} S${sector}`);
      previous = profile;
    }
  }
});

test('ascension makes enemies one level smarter, capped at architect', () => {
  assert.equal(getRogueEnemyProfile({ sector: 1, nodeType: 'standard', ascension: 1 }).difficulty, 2);
  assert.equal(getRogueEnemyProfile({ sector: 5, nodeType: 'boss', ascension: 3 }).difficulty, 4);
});

test('a win heals 10 % of max HP, never above max and never a dead player', () => {
  assert.equal(getRogueWinHeal({ currentHP: 200, maxHP: 500 }), 50);
  assert.equal(getRogueWinHeal({ currentHP: 480, maxHP: 500 }), 20);
  assert.equal(getRogueWinHeal({ currentHP: 0, maxHP: 500 }), 0);
});

test('elite bonus randomly upgrades an eligible hand card and excludes the avatar', () => {
  const chars = [
    { id: 'avatar', name: 'ME', stats: { tech: 99, capital: 99, influence: 99, intrigue: 99, sabotage: 99, force: 99 } },
    { name: 'Weak', stats: { tech: 30, capital: 30, influence: 30, intrigue: 30, sabotage: 30, force: 30 } },
    { type: 'effect', name: 'Tactic', buff: 3 },
    { name: 'Strong', stats: { tech: 90, capital: 80, influence: 70, intrigue: 20, sabotage: 20, force: 20 } },
  ];
  assert.equal(getEliteUpgradeIndex(chars, () => 0), 1);
  assert.equal(getEliteUpgradeIndex(chars, () => 0.5), 2);
  assert.equal(getEliteUpgradeIndex(chars, () => 0.99), 3);
  assert.equal(getEliteUpgradeIndex([chars[0]]), -1);
  assert.equal(getEliteUpgradeIndex([]), -1);
});

test('draft upgrade chance is 30 %', () => {
  assert.equal(ROGUE_DRAFT_UPGRADE_CHANCE, 0.3);
});

test('enemy cards get stronger (higher GTI) with every sector, bosses strongest', async () => {
  const { getRogueEnemyGtiBand } = await import('../src/logic/roguelikeEngine.js');
  for (const nodeType of ['standard', 'elite', 'boss']) {
    let previous = [0, 0];
    for (let sector = 1; sector <= 5; sector += 1) {
      const band = getRogueEnemyGtiBand({ sector, nodeType });
      assert.ok(band[0] >= previous[0] && band[1] >= previous[1], `${nodeType} S${sector}`);
      previous = band;
    }
  }
  for (let sector = 1; sector <= 5; sector += 1) {
    assert.ok(getRogueEnemyGtiBand({ sector, nodeType: 'boss' })[0] > getRogueEnemyGtiBand({ sector, nodeType: 'standard' })[0]);
  }
});
