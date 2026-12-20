import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ACTION_COSTS,
  MAX_ENERGY,
  advanceCrisisState,
  calculateCombatValue,
  collectPassiveBuffs,
  createCrisisPlan,
  getActionCost,
  getDamagePreview,
  getEnergyAfterPhase,
  getLegalActions,
  getTacticBonus,
  isStatAvailable,
  resolveClashDamage,
  resolveCombatClash,
} from '../src/logic/combatEngine.js';
import { createSeededRandom } from '../src/logic/random.js';

test('combat value composes flat level, faction, strongest aura and signature tactic bonuses', () => {
  const card = { name: 'Ada Example', stats: { tech: 80 }, level: 2, faction: ['Tech Cartel'] };
  const effect = { targetStat: 'tech', level: 1, bonus: 6, synergyBonus: 6, syn: ['Ada Example'] };
  const value = calculateCombatValue({
    card,
    category: 'tech',
    effect,
    activeFactions: ['TECH CARTEL'],
    passiveBuffs: { tech: { val: 5 } },
  });
  assert.equal(value, 107);
  assert.equal(getTacticBonus({ ...effect, level: 3 }, card), 16);
});

test('faction bonuses only affect the played faction and cap at twelve', () => {
  const card = { name: 'Dual', stats: { influence: 80 }, faction: ['Hegemony', 'Narrative Matrix'] };
  assert.equal(calculateCombatValue({ card, category: 'influence', activeFactions: [] }), 80);
  assert.equal(calculateCombatValue({ card, category: 'influence', activeFactions: ['HEGEMONY'] }), 88);
  assert.equal(calculateCombatValue({ card, category: 'influence', activeFactions: ['HEGEMONY', 'NARRATIVE MATRIX'] }), 92);
});

test('equal auras do not stack and combat values cap at 130', () => {
  const buffs = collectPassiveBuffs([
    { type: 'apex', passiveBuff: { stat: 'tech', val: 5 } },
    { type: 'anomaly', passiveBuff: { stat: 'tech', val: 5 } },
  ]);
  assert.equal(buffs.tech.val, 5);
  assert.equal(calculateCombatValue({
    card: { name: 'Cap', stats: { tech: 120 }, level: 5, faction: ['Tech Cartel'] },
    category: 'tech',
    effect: { targetStat: 'tech', bonus: 14, synergyBonus: 6, syn: ['Cap'], level: 5 },
    activeFactions: ['TECH CARTEL'],
    passiveBuffs: buffs,
  }), 130);
});

test('action costs, regeneration, recovery and stat lock are canonical', () => {
  const effect = { targetStat: 'tech', energyCost: 2 };
  assert.deepEqual(ACTION_COSTS, { erholen: 0, block: 0, std: 2, konter: 3, allin: 5 });
  assert.equal(getActionCost({ action: 'std', category: 'tech', effect }), 4);
  assert.equal(getActionCost({ action: 'std', category: 'tech', effect, sectorFaction: { id: 'TECH' } }), 3);
  assert.equal(getActionCost({ action: 'allin', category: 'tech', sectorFaction: { id: 'HEGEMONY' } }), 6);
  assert.equal(getEnergyAfterPhase({ energy: 6, spent: 2 }), 5);
  assert.equal(getEnergyAfterPhase({ energy: 6, recovered: true }), 10);
  assert.equal(getEnergyAfterPhase({ energy: 9, recovered: true }), MAX_ENERGY);
  assert.equal(isStatAvailable('tech', 'tech', true), false);
  assert.equal(isStatAvailable('tech', 'tech', false), true);
  assert.deepEqual(getLegalActions({ isAttacker: true, energy: 10, category: 'tech', lastAttackStat: 'tech' }), ['erholen']);
  assert.deepEqual(getLegalActions({ isAttacker: false, energy: 2, category: 'tech' }), ['block']);
});

const damageCases = [
  ['standard/block', 80, 60, 'std', 'block', 32, 0],
  ['all-in/block cap', 80, 60, 'allin', 'block', 60, 0],
  ['standard/counter win', 80, 60, 'std', 'konter', 38, 0],
  ['standard/counter loss', 60, 80, 'std', 'konter', 0, 32],
  ['all-in/counter win cap', 80, 60, 'allin', 'konter', 70, 0],
  ['all-in/counter loss', 60, 80, 'allin', 'konter', 0, 64],
  ['standard tie favors counter', 70, 70, 'std', 'konter', 0, 12],
  ['all-in tie favors counter', 70, 70, 'allin', 'konter', 0, 24],
  ['standard/block lower cap', 0, 130, 'std', 'block', 0, 0],
];

for (const [name, attackerValue, defenderValue, attackerAction, defenderAction, toDef, toAtk] of damageCases) {
  test(name, () => {
    const result = resolveClashDamage({ attackerValue, defenderValue, attackerAction, defenderAction });
    assert.equal(result.damageToDefender, toDef);
    assert.equal(result.damageToAttacker, toAtk);
  });
}

test('crisis multiplier applies after the normal damage cap and never one-shots 120 HP', () => {
  const result = resolveClashDamage({ attackerValue: 130, defenderValue: 0, attackerAction: 'allin', defenderAction: 'konter', damageMultiplier: 1.5 });
  assert.deepEqual(result, { damageToDefender: 105, damageToAttacker: 0, energyRefund: 0 });
  assert.ok(result.damageToDefender < 120);
});

test('recovery deals no damage and needs no defender action', () => {
  assert.deepEqual(resolveClashDamage({ attackerValue: 130, defenderValue: 0, attackerAction: 'erholen' }), {
    damageToDefender: 0,
    damageToAttacker: 0,
    energyRefund: 0,
  });
});

test('damage preview and side mapping use the same matrix', () => {
  const preview = getDamagePreview({ attackerValue: 80, defenderValue: 60, attackerAction: 'std', category: 'tech' });
  assert.equal(preview.block.damageToDefender, 32);
  assert.equal(preview.konter.damageToDefender, 38);
  const result = resolveCombatClash({
    player: { card: { name: 'Player', stats: { tech: 60 } }, action: 'block' },
    enemy: { card: { name: 'Enemy', stats: { tech: 80 } }, action: 'std' },
    category: 'tech',
    isPlayerAttacker: false,
  });
  assert.equal(result.damageToPlayer, 32);
  assert.equal(result.damageToEnemy, 0);
});

test('crisis schedule is deterministic, begins at clash 3..6 and lasts two clashes', () => {
  const first = createCrisisPlan({ seed: 42, chance: 1, enabled: true });
  const second = createCrisisPlan({ seed: 42, chance: 1, enabled: true });
  assert.deepEqual(first, second);
  assert.ok(first.triggerAt >= 3 && first.triggerAt <= 6);
  let state = advanceCrisisState({ plan: first, completedClashes: first.triggerAt });
  assert.equal(state.started, true);
  assert.equal(state.activeCrisis.turnsLeft, 2);
  state = advanceCrisisState({ plan: first, triggered: true, activeCrisis: state.activeCrisis, completedClashes: first.triggerAt + 1 });
  assert.equal(state.activeCrisis.turnsLeft, 1);
  state = advanceCrisisState({ plan: first, triggered: true, activeCrisis: state.activeCrisis, completedClashes: first.triggerAt + 2 });
  assert.equal(state.activeCrisis, null);
});

test('property sweep never creates negative damage, energy or seeded divergence', () => {
  const randomA = createSeededRandom(991, 'property');
  const randomB = createSeededRandom(991, 'property');
  for (let index = 0; index < 2_000; index += 1) {
    const a = Math.floor(randomA() * 131);
    const b = Math.floor(randomA() * 131);
    assert.equal(a, Math.floor(randomB() * 131));
    assert.equal(b, Math.floor(randomB() * 131));
    for (const attackerAction of ['std', 'allin']) {
      for (const defenderAction of ['block', 'konter']) {
        const result = resolveClashDamage({ attackerValue: a, defenderValue: b, attackerAction, defenderAction });
        assert.ok(result.damageToDefender >= 0);
        assert.ok(result.damageToAttacker >= 0);
        const mirrored = resolveClashDamage({ attackerValue: b, defenderValue: a, attackerAction, defenderAction });
        assert.ok(mirrored.damageToDefender >= 0 && mirrored.damageToAttacker >= 0);
      }
    }
    assert.ok(getEnergyAfterPhase({ energy: index % 11, spent: index % 6 }) >= 0);
  }
});
