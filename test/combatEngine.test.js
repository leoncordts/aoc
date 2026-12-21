import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ACTION_COSTS,
  MAX_ENERGY,
  advanceCrisisState,
  calculateCombatValue,
  collectPassiveBuffs,
  getAuraValue,
  createCrisisPlan,
  getActionCost,
  getDamagePreview,
  getEnergyAfterPhase,
  getLegalActions,
  getTacticBonus,
  isStatAvailable,
  resolveClashDamage,
  getClashBaseDamage,
  getClashDamageBreakdown,
  explainClashDamage,
  getClashDamageSteps,
  getCombatValueBreakdown,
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

test('auras on the same stat do not stack (strongest counts) and combat values cap at 130', () => {
  const buffs = collectPassiveBuffs([
    { name: 'A', type: 'apex', passiveBuff: { stat: 'tech', val: 8 } },
    { name: 'B', type: 'anomaly', passiveBuff: { stat: 'tech', val: 10 } },
  ]);
  assert.equal(buffs.tech.val, 10);
  assert.equal(buffs.tech.sources[0].name, 'Aura B');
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
  assert.deepEqual(ACTION_COSTS, { erholen: 0, block: 0, std: 2, konter: 2, allin: 5 });
  assert.equal(getActionCost({ action: 'std', category: 'tech', effect }), 4);
  assert.equal(getActionCost({ action: 'std', category: 'tech', effect, sectorFaction: { id: 'TECH' } }), 3);
  assert.equal(getActionCost({ action: 'allin', category: 'tech', sectorFaction: { id: 'HEGEMONY' } }), 6);
  assert.equal(getEnergyAfterPhase({ energy: 6, spent: 2 }), 5);
  assert.equal(getEnergyAfterPhase({ energy: 6, recovered: true }), 10);
  assert.equal(getEnergyAfterPhase({ energy: 9, recovered: true }), MAX_ENERGY);
  assert.equal(isStatAvailable('tech', 'tech', true), false);
  assert.equal(isStatAvailable('tech', 'tech', false), true);
  assert.deepEqual(getLegalActions({ isAttacker: true, energy: 10, category: 'tech', lastAttackStat: 'tech' }), ['erholen']);
  assert.deepEqual(getLegalActions({ isAttacker: false, energy: 1, category: 'tech' }), ['block']);
});

const damageCases = [
  // name, Angriff, Abwehr, Angriffsaktion, Abwehraktion, Schaden Verteidiger, Schaden Angreifer
  ['standard/block: attacker wins, block catches 10', 88, 84, 'std', 'block', 14, 0],
  ['standard/block: defender wins, nobody is hit', 84, 88, 'std', 'block', 0, 0],
  ['standard/block: 20-point advantage reaches 40 base, then block subtracts 10', 80, 60, 'std', 'block', 30, 0],
  ['all-in/block: doubled, then minus 10', 80, 60, 'allin', 'block', 70, 0],
  ['standard/counter: attacker wins, counter catches 10 like a block', 88, 84, 'std', 'konter', 14, 0],
  ['standard/counter: defender wins, attacker is hit', 84, 88, 'std', 'konter', 0, 24],
  ['all-in/counter: attacker wins double, minus 10', 80, 60, 'allin', 'konter', 70, 0],
  ['all-in/counter: defender wins, attacker takes double', 60, 80, 'allin', 'konter', 0, 80],
  ['standard tie: nothing happens', 70, 70, 'std', 'konter', 0, 0],
  ['all-in tie: nothing happens', 70, 70, 'allin', 'block', 0, 0],
  ['base damage continues beyond a 20-point advantage', 130, 0, 'std', 'konter', 57, 0],
  ['counter on a tie: nothing happens', 70, 70, 'std', 'konter', 0, 0],
  ['defender far ahead with block', 0, 130, 'std', 'block', 0, 0],
];

for (const [name, attackerValue, defenderValue, attackerAction, defenderAction, toDef, toAtk] of damageCases) {
  test(name, () => {
    const result = resolveClashDamage({ attackerValue, defenderValue, attackerAction, defenderAction });
    const breakdown = getClashDamageBreakdown({ attackerValue, defenderValue, attackerAction, defenderAction });
    assert.equal(result.damageToDefender, toDef);
    assert.equal(result.damageToAttacker, toAtk);
    assert.equal(breakdown.damageToDefender, result.damageToDefender);
    assert.equal(breakdown.damageToAttacker, result.damageToAttacker);
  });
}

test('base damage grows without a cap and slows after a 20-point advantage', () => {
  assert.equal(getClashBaseDamage(88, 84), 24);
  assert.equal(getClashBaseDamage(84, 88), 24);
  assert.equal(getClashBaseDamage(50, 50), 0);
  assert.equal(getClashBaseDamage(100, 80), 40);
  assert.equal(getClashBaseDamage(100, 60), 45);
  assert.equal(getClashBaseDamage(130, 0), 67);
});

test('all-in and crisis can exceed the old damage cap', () => {
  const result = resolveClashDamage({ attackerValue: 130, defenderValue: 0, attackerAction: 'allin', defenderAction: 'konter', damageMultiplier: 1.5 });
  assert.deepEqual(result, { damageToDefender: 191, damageToAttacker: 0, energyRefund: 0 });
  assert.ok(result.damageToDefender > 120);
});

test('the clash explanation shows the arithmetic', () => {
  assert.equal(
    explainClashDamage({ attackerValue: 88, defenderValue: 84, attackerAction: 'std', defenderAction: 'block' }),
    'STAT-VERGLEICH: ANGR 88 − ABW 84 = +4 · GRUNDSCHADEN: 20 + 4 = 24 · ALL-IN: 24 × 1 = 24 · KRISE: 24 × 1 = 24 · ABWEHR: 24 − 10 = 14 · ERGEBNIS: Verteidiger = 14 HP',
  );
  assert.equal(
    explainClashDamage({ attackerValue: 84, defenderValue: 88, attackerAction: 'std', defenderAction: 'block' }),
    'STAT-VERGLEICH: ANGR 84 − ABW 88 = -4 · GRUNDSCHADEN: 20 + 4 = 24 · ALL-IN: 24 × 1 = 24 · KRISE: 24 × 1 = 24 · ABWEHR: Block gewinnt · Treffer verhindert = 0 · ERGEBNIS: Niemand = 0 HP',
  );
  assert.equal(
    explainClashDamage({ attackerValue: 60, defenderValue: 90, attackerAction: 'allin', defenderAction: 'konter' }),
    'STAT-VERGLEICH: ANGR 60 − ABW 90 = -30 · GRUNDSCHADEN: 40 + ⌊(30 − 20) / 4⌋ = 42 · ALL-IN: 42 × 2 = 84 · KRISE: 84 × 1 = 84 · ABWEHR: Konter trifft den Angreifer = 84 · ERGEBNIS: Angreifer = 84 HP',
  );
  assert.equal(
    explainClashDamage({ attackerValue: 88, defenderValue: 84, attackerAction: 'std', defenderAction: 'konter' }),
    'STAT-VERGLEICH: ANGR 88 − ABW 84 = +4 · GRUNDSCHADEN: 20 + 4 = 24 · ALL-IN: 24 × 1 = 24 · KRISE: 24 × 1 = 24 · ABWEHR: 24 − 10 = 14 · ERGEBNIS: Verteidiger = 14 HP',
  );
});

test('clash breakdown exposes each input and intermediate result in fixed rows', () => {
  const breakdown = getClashDamageBreakdown({ attackerValue: 100, defenderValue: 60, attackerAction: 'allin', defenderAction: 'block', damageMultiplier: 1.5 });
  assert.equal(breakdown.margin, 40);
  assert.equal(breakdown.baseDamage, 45);
  assert.equal(breakdown.afterAllIn, 90);
  assert.equal(breakdown.afterCrisis, 135);
  assert.equal(breakdown.damageToDefender, 125);
  assert.deepEqual(breakdown.rows.map(row => row.key), ['stats', 'base', 'allin', 'crisis', 'defense', 'result']);
  assert.deepEqual(breakdown.rows[0].parts.map(part => part.value), ['ANGR ', '100', ' − ', 'ABW ', '60']);
  assert.deepEqual(breakdown.rows.map(row => row.result), ['+40', '45', '90', '135', '125', '125 HP']);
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
  assert.equal(preview.block.damageToDefender, 30);
  assert.equal(preview.konter.damageToDefender, 30);
  const result = resolveCombatClash({
    player: { card: { name: 'Player', stats: { tech: 60 } }, action: 'block' },
    enemy: { card: { name: 'Enemy', stats: { tech: 80 } }, action: 'std' },
    category: 'tech',
    isPlayerAttacker: false,
  });
  assert.equal(result.damageToPlayer, 30);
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

test('value breakdown explains every point and matches the combat value', () => {
  const card = { name: 'Prince Andrew', faction: ['Hegemony'], level: 2, stats: { tech: 49, capital: 88, influence: 37, intrigue: 36, sabotage: 45, force: 45 } };
  const effect = { name: 'Schmiergeld', targetStat: 'capital', bonus: 10, energyCost: 2, level: 1 };
  const options = { card, category: 'capital', effect, activeFactions: ['HEGEMONY'], passiveBuffs: { capital: { val: 5, sources: [{ name: 'Sektor-Regel', val: 5 }] } } };
  const breakdown = getCombatValueBreakdown(options);
  assert.equal(breakdown.base, 88);
  assert.deepEqual(breakdown.parts.map(part => [part.kind, part.value]), [['level', 2], ['aura', 5], ['tactic', 10]]);
  assert.equal(breakdown.parts.find(part => part.kind === 'aura').label, 'Sektor-Regel');
  assert.equal(breakdown.bonus, 15);
  assert.equal(breakdown.total, 105);
  assert.equal(calculateCombatValue(options), breakdown.total);
  // Hegemony gibt Einfluss, nicht Kapital
  assert.equal(getCombatValueBreakdown({ ...options, category: 'influence', effect: null, passiveBuffs: {} }).parts.find(part => part.kind === 'faction').value, 8);
});

test('damage steps read cleanly', () => {
  assert.deepEqual(getClashDamageSteps({ attackerValue: 98, defenderValue: 88, attackerAction: 'std', defenderAction: 'block' }), [
    'STAT-VERGLEICH: ANGR 98 − ABW 88 = +10',
    'GRUNDSCHADEN: 20 + 10 = 30',
    'ALL-IN: 30 × 1 = 30',
    'KRISE: 30 × 1 = 30',
    'ABWEHR: 30 − 10 = 20',
    'ERGEBNIS: Verteidiger = 20 HP',
  ]);
  assert.equal(getClashDamageSteps({ attackerValue: 70, defenderValue: 70, attackerAction: 'allin', defenderAction: 'konter' }).at(-1), 'ERGEBNIS: Niemand = 0 HP');
});

test('aura grows by 2 per card level and is capped at 15', () => {
  assert.equal(getAuraValue({ type: 'apex', passiveBuff: { stat: 'force', val: 10 }, level: 1 }), 10);
  assert.equal(getAuraValue({ type: 'apex', passiveBuff: { stat: 'force', val: 10 }, level: 3 }), 14);
  assert.equal(getAuraValue({ type: 'apex', passiveBuff: { stat: 'force', val: 10 }, level: 6 }), 15);
});
