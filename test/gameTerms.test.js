import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTION_COSTS,
  FACTION_PROFILES,
  RECOVER_TOTAL_ENERGY,
  STAT_KEYS,
  getCombatReference,
} from '../src/logic/combatEngine.js';
import { GAME_TERMS, getTermDefinition } from '../src/logic/gameTerms.js';

test('every combat stat has a player-facing definition', () => {
  for (const stat of STAT_KEYS) {
    const term = getTermDefinition(`stat.${stat}`);
    assert.ok(term?.label, `missing label for ${stat}`);
    assert.ok(term?.summary, `missing summary for ${stat}`);
  }
});

test('every faction profile has matching help content', () => {
  for (const [faction, buffs] of Object.entries(FACTION_PROFILES)) {
    const term = getTermDefinition(`faction.${faction}`);
    assert.ok(term, `missing faction term for ${faction}`);
    for (const [stat, value] of Object.entries(buffs)) {
      assert.match(term.mechanic, new RegExp(`\\+${value}`));
      assert.match(term.mechanic.toLowerCase(), new RegExp(GAME_TERMS[`stat.${stat}`].label.toLowerCase()));
    }
  }
});

test('action help reads canonical costs and recovery values', () => {
  assert.match(GAME_TERMS['combat.standard'].mechanic, new RegExp(`${ACTION_COSTS.std} EP`));
  assert.match(GAME_TERMS['combat.allin'].mechanic, new RegExp(`${ACTION_COSTS.allin} EP`));
  assert.match(GAME_TERMS['combat.counter'].mechanic, new RegExp(`${ACTION_COSTS.konter} EP`));
  assert.match(GAME_TERMS['combat.recover'].mechanic, new RegExp(`${RECOVER_TOTAL_ENERGY} EP`));
});

test('combat reference exposes the live V3 matrix', () => {
  const reference = getCombatReference();
  assert.equal(reference.version, 3);
  assert.deepEqual(reference.actionCosts, ACTION_COSTS);
  assert.deepEqual(reference.damage.standardBlock, { base: 12, margin: 1, cap: 35 });
  assert.deepEqual(reference.damage.allinCounterLoss, { base: 24, margin: 2, cap: 70 });
});

test('all planned help categories have content', () => {
  for (const category of ['Stats', 'Kampf', 'Ressourcen', 'Karten', 'Fraktionen', 'Roguelite', 'Co-op']) {
    assert.ok(Object.values(GAME_TERMS).some(term => term.category === category), `empty category ${category}`);
  }
});
