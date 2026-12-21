import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceCrisisState, isCrisisVolatile, createCrisisPlan, STAT_KEYS } from '../src/logic/combatEngine.js';
import { CRISIS_EVENTS, getCrisisEventForStat, getCrisisActionCost, getCrisisAdjustedValue, isCrisisStatLocked } from '../src/logic/crisisEngine.js';

test('seeded crisis plans map each combat axis to one distinct crisis', () => {
  assert.deepEqual(CRISIS_EVENTS.map(event => event.stat), STAT_KEYS);
  for (const stat of STAT_KEYS) assert.equal(getCrisisEventForStat(stat).stat, stat);
  assert.deepEqual(createCrisisPlan({ seed: 54321, chance: 1 }), createCrisisPlan({ seed: 54321, chance: 1 }));
});

test('capital and sabotage crises add their tactic surcharge only on the affected axis', () => {
  const capital = getCrisisEventForStat('capital');
  const tactic = { targetStat: 'capital', energyCost: 2 };
  assert.equal(getCrisisActionCost({ activeCrisis: capital, category: 'capital', effect: tactic, baseCost: 3 }), 4);
  assert.equal(getCrisisActionCost({ activeCrisis: capital, category: 'tech', effect: tactic, baseCost: 3 }), 3);
  const noise = getCrisisEventForStat('sabotage');
  assert.equal(getCrisisActionCost({ activeCrisis: noise, category: 'sabotage', effect: { targetStat: 'sabotage' }, baseCost: 1 }), 3);
});

test('signature crisis removes only the matching tactic synergy bonus', () => {
  const crisis = getCrisisEventForStat('influence');
  const card = { name: 'Satoshi Nakamoto' };
  const effect = { targetStat: 'influence', bonus: 8, synergyBonus: 6, syn: ['Satoshi Nakamoto'] };
  assert.equal(getCrisisAdjustedValue({ value: 100, category: 'influence', card, effect, activeCrisis: crisis }), 92);
  assert.equal(getCrisisAdjustedValue({ value: 100, category: 'influence', card: { name: 'Other' }, effect, activeCrisis: crisis }), 98);
});

test('tech and intrigue penalties apply only to the intended combat role', () => {
  const tech = getCrisisEventForStat('tech');
  assert.equal(getCrisisAdjustedValue({ value: 80, category: 'tech', activeCrisis: tech }), 75);
  const intrigue = getCrisisEventForStat('intrigue');
  assert.equal(getCrisisAdjustedValue({ value: 80, category: 'intrigue', isAttacker: true, activeCrisis: intrigue }), 75);
  assert.equal(getCrisisAdjustedValue({ value: 80, category: 'intrigue', isAttacker: false, activeCrisis: intrigue }), 80);
});

test('power shift locks the last used axis and crisis effects do not change legacy damage rules', () => {
  const crisis = { ...getCrisisEventForStat('force'), forbiddenStat: 'tech' };
  assert.equal(isCrisisStatLocked(crisis, 'tech'), true);
  assert.equal(isCrisisStatLocked(crisis, 'capital'), false);
  assert.equal(isCrisisVolatile(crisis, 'force'), false);
});

test('network noise ends after the first sabotage tactic and crisis duration remains deterministic', () => {
  const crisis = { ...getCrisisEventForStat('sabotage'), turnsLeft: 2, maxTurns: 2 };
  assert.equal(advanceCrisisState({ activeCrisis: crisis, tacticUsed: true }).activeCrisis, null);
  assert.equal(advanceCrisisState({ activeCrisis: crisis }).activeCrisis.turnsLeft, 1);
});
