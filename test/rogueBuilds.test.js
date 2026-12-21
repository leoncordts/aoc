import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  ROGUE_BUILD_AUGMENTS, ROGUE_BUILD_PATHS, ROGUE_BUILD_STAT_BONUS,
  createRoguelikeRun, shuffleForRun,
} from '../src/logic/roguelikeEngine.js';
import { calculateCombatValue, collectPassiveBuffs, getFactionBuffs, STAT_KEYS } from '../src/logic/combatEngine.js';
import { migrateRun } from '../src/logic/saveSchema.js';
import {
  createBuildDeck, getSimulationBuffs, getSimulationFactions, hasImmediateRewardValue,
  measureBuildCoverage, measureRewardOffers, simulateBuildDuel,
} from '../scripts/lib/rogue-build-simulation.mjs';

const cards = JSON.parse(fs.readFileSync(new URL('../src/data/cards.json', import.meta.url), 'utf8'));
const byId = new Map(ROGUE_BUILD_AUGMENTS.map(augment => [augment.id, augment]));

test('every build has a distinct stat and a valid faction reward', () => {
  assert.equal(ROGUE_BUILD_PATHS.length, 6);
  assert.equal(byId.size, ROGUE_BUILD_AUGMENTS.length);
  assert.equal(new Set(ROGUE_BUILD_PATHS.map(path => path.stat)).size, 6);
  assert.equal(new Set(ROGUE_BUILD_PATHS.map(path => path.faction)).size, 6);
  for (const path of ROGUE_BUILD_PATHS) {
    assert.ok(STAT_KEYS.includes(path.stat));
    assert.ok(Object.keys(getFactionBuffs(path.faction)).length > 0);
    assert.deepEqual([byId.get(path.statAugmentId).type, byId.get(path.statAugmentId).stat,
      byId.get(path.statAugmentId).val], ['stat', path.stat, ROGUE_BUILD_STAT_BONUS]);
    assert.deepEqual([byId.get(path.factionAugmentId).type, byId.get(path.factionAugmentId).faction], ['synergy', path.faction]);
  }
});

test('stat, faction and matching tactic combine through the existing combat calculation', () => {
  const path = ROGUE_BUILD_PATHS[0];
  const augments = [byId.get(path.statAugmentId), byId.get(path.factionAugmentId)];
  const card = { name: 'Example', faction: [path.faction], stats: { tech: 70 }, level: 1 };
  const value = calculateCombatValue({ card, category: 'tech',
    effect: { targetStat: 'tech', bonus: 6, synergyBonus: 6, syn: ['Example'] },
    activeFactions: getSimulationFactions([card], augments), passiveBuffs: collectPassiveBuffs([card], augments) });
  assert.equal(value, 70 + ROGUE_BUILD_STAT_BONUS + 8 + 6 + 6);
});

test('duplicates, existing auras and natural faction activation do not stack', () => {
  const path = ROGUE_BUILD_PATHS[0];
  const stat = byId.get(path.statAugmentId);
  const faction = byId.get(path.factionAugmentId);
  const card = { name: 'Example', faction: [path.faction], stats: { tech: 70 } };
  const aura = { name: 'Aura', type: 'apex', passiveBuff: { stat: 'tech', val: 10 } };
  const buffs = collectPassiveBuffs([aura], [stat, stat]);
  assert.equal(buffs.tech.val, 10);
  assert.deepEqual(getSimulationFactions([card, card, card], [faction, faction]), ['TECH CARTEL']);
  const before = calculateCombatValue({ card, category: 'tech', activeFactions: ['TECH CARTEL'], passiveBuffs: buffs });
  const after = calculateCombatValue({ card, category: 'tech', activeFactions: getSimulationFactions([card, card, card], [faction, faction]), passiveBuffs: buffs });
  assert.equal(after, before);
});

test('old and new saves retain augments and seeded rewards remain reproducible', () => {
  const run = createRoguelikeRun({ chars: [], effs: [], seed: 42 });
  const old = { ...run, augments: [{ id: 'mod_ep_42', type: 'ep_start', val: 2 }] };
  const upgraded = { ...old, augments: [...old.augments, { ...ROGUE_BUILD_AUGMENTS[0], id: 'mod_stat_tech_42_1_2' }] };
  assert.deepEqual(migrateRun(JSON.parse(JSON.stringify(upgraded))).augments, upgraded.augments);
  assert.deepEqual(migrateRun(old).augments, old.augments);
  assert.deepEqual(shuffleForRun(ROGUE_BUILD_AUGMENTS, run, 'augment-options'), shuffleForRun(ROGUE_BUILD_AUGMENTS, run, 'augment-options'));
  assert.notDeepEqual(shuffleForRun(ROGUE_BUILD_AUGMENTS, run, 'augment-options'), shuffleForRun(ROGUE_BUILD_AUGMENTS, { ...run, seed: 43 }, 'augment-options'));
});

test('simulation is deterministic and faction rewards are inert without a matching card or after activation', () => {
  const path = ROGUE_BUILD_PATHS[0];
  const faction = byId.get(path.factionAugmentId);
  const deck = createBuildDeck(cards, path, 91);
  const players = [{ deck, augments: [byId.get(path.statAugmentId), faction] }, { deck }];
  const original = JSON.stringify(players);
  const result = simulateBuildDuel({ players, seed: 88 });
  assert.deepEqual(simulateBuildDuel({ players, seed: 88 }), result);
  assert.equal(JSON.stringify(players), original);
  assert.ok(result.clashes > 0 && result.clashes <= 250);
  for (const count of [0, 3]) {
    const conditionalDeck = createBuildDeck(cards, path, 91, count);
    assert.equal(measureBuildCoverage({ deck: conditionalDeck, augments: [faction], seed: 91 }).improved, 0);
  }
  assert.ok(measureBuildCoverage({ deck, augments: [faction], seed: 91 }).improved > 0);
});

test('sector rules and reward checks expose redundant choices', () => {
  const path = ROGUE_BUILD_PATHS[2];
  const stat = byId.get(path.statAugmentId);
  const faction = byId.get(path.factionAugmentId);
  const deck = createBuildDeck(cards, path, 18);
  assert.equal(getSimulationBuffs([], [stat], { id: 'HEGEMONY' }).influence.val, 5);
  assert.equal(getSimulationBuffs([], [], { id: 'HEGEMONY' }).influence.val, 5);
  assert.equal(hasImmediateRewardValue(stat, deck, [stat]), false);
  assert.equal(hasImmediateRewardValue(faction, deck), true);
  assert.equal(hasImmediateRewardValue(faction, deck, [faction]), false);
  assert.equal(hasImmediateRewardValue(faction, createBuildDeck(cards, path, 18, 0)), false);
  assert.equal(hasImmediateRewardValue(faction, createBuildDeck(cards, path, 18, 3)), false);
  const options = { deck, augments: ROGUE_BUILD_AUGMENTS, seed: 18, samples: 5 };
  assert.deepEqual(measureRewardOffers(options), measureRewardOffers(options));
});
