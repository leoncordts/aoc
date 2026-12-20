import {
  ACTION_COSTS, STAT_KEYS, STARTING_ENERGY, advanceCrisisState, calculateCombatValue,
  collectPassiveBuffs, createCrisisPlan, getActionCost, getEnergyAfterPhase, hasEffectSynergy,
  getTacticStat, isCrisisVolatile, resolveClashDamage,
} from '../../src/logic/combatEngine.js';
import { getAIDefenseAction } from '../../src/logic/gameLogic.js';
import { seededPick, seededShuffle } from '../../src/logic/random.js';

const factionsOf = card => (Array.isArray(card?.faction) ? card.faction : String(card?.faction || '').split(','))
  .map(faction => String(faction).trim().toUpperCase()).filter(Boolean);

// Entspricht der Fraktionszählung im MatchEngine.
export function getSimulationFactions(cards, augments = []) {
  const counts = new Map();
  for (const card of cards) {
    if (card?.type === 'effect') continue;
    for (const faction of factionsOf(card)) counts.set(faction, (counts.get(faction) || 0) + 1);
  }
  const active = new Set([...counts].filter(([, count]) => count >= 3).map(([faction]) => faction));
  for (const augment of augments) {
    if (augment?.type === 'synergy' && augment.faction) active.add(augment.faction.trim().toUpperCase());
  }
  return [...active];
}

// Gleiche Deckgröße und gleiche Karten für jeden Vergleich innerhalb eines Seeds.
export function createBuildDeck(data, path, seed, factionCount = 2) {
  const faction = path.faction.toUpperCase();
  const matching = data.characters.filter(card => factionsOf(card).includes(faction));
  const other = data.characters.filter(card => !factionsOf(card).includes(faction));
  const chars = [
    ...seededShuffle(matching, seed, 'matching').slice(0, factionCount),
    ...seededShuffle(other, seed, 'other').slice(0, 6 - factionCount),
  ].map(card => ({ ...card, level: 1 }));
  const matchingTactics = data.effects.filter(effect => getTacticStat(effect) === path.stat);
  const otherTactics = data.effects.filter(effect => getTacticStat(effect) !== path.stat);
  const rankedTactics = seededShuffle(matchingTactics, seed, 'matching-tactics');
  const signature = rankedTactics.find(effect => chars.some(card => hasEffectSynergy(effect, card)));
  const focusedTactics = [...(signature ? [signature] : []), ...rankedTactics.filter(effect => effect !== signature)];
  const effs = [
    ...focusedTactics.slice(0, 2),
    ...seededShuffle(otherTactics, seed, 'other-tactics').slice(0, 1),
  ].map(card => ({ ...card, level: 1 }));
  return { chars, effs };
}

function makePlayer({ deck, augments = [] }, seed, side, hp, sectorFaction = null) {
  const cards = seededShuffle(deck.chars, seed, side, 'cards');
  const tactics = seededShuffle(deck.effs, seed, side, 'tactics');
  const energyBonus = augments.filter(a => a.type === 'ep_start').reduce((sum, a) => sum + a.val, 0);
  return {
    deck, augments, hp, energy: Math.min(10, STARTING_ENERGY + energyBonus + (side === 0 && sectorFaction?.id === 'SHADOW' ? 2 : 0)),
    hand: cards.slice(0, 3), draw: cards.slice(3),
    tactic: tactics[0] || null, tacticDraw: tactics.slice(1),
    factions: getSimulationFactions(deck.chars, augments),
    baseFactions: getSimulationFactions(deck.chars),
    lastStat: null,
  };
}

export function getSimulationBuffs(hand, augments = [], sectorFaction = null) {
  const buffs = collectPassiveBuffs(hand, augments);
  if (sectorFaction?.id === 'HEGEMONY') {
    const val = Math.max(buffs.influence?.val || 0, 5);
    buffs.influence = { val, sources: [{ name: 'Sektor-Regel', val }] };
  }
  return buffs;
}

function rotate(player, index, seed, phase) {
  player.hand.splice(index, 1);
  if (!player.draw.length) {
    const remaining = player.deck.chars.filter(card => !player.hand.some(handCard => handCard.name === card.name));
    player.draw = seededShuffle(remaining, seed, 'recycle', phase);
  }
  while (player.draw.length && player.hand.length < 3) player.hand.push(player.draw.shift());
}

function valueFor(player, card, stat, tactic, buffs) {
  return calculateCombatValue({ card, category: stat, effect: tactic, activeFactions: player.factions, passiveBuffs: buffs });
}

function chooseAttack(player, buffs, sectorFaction) {
  let best = null;
  for (const [index, card] of player.hand.entries()) {
    for (const stat of STAT_KEYS) {
      if (stat === player.lastStat) continue;
      const options = [null];
      if (player.tactic && getTacticStat(player.tactic) === stat) options.push(player.tactic);
      for (const tactic of options) {
        const cost = getActionCost({ action: 'std', category: stat, effect: tactic, sectorFaction });
        if (cost > player.energy) continue;
        const value = valueFor(player, card, stat, tactic, buffs);
        const score = value - (cost - ACTION_COSTS.std) * 1.5;
        if (!best || score > best.score) best = { index, stat, tactic, value, score };
      }
    }
  }
  return best;
}

function chooseDefense(player, stat, attackAction, buffs, sectorFaction) {
  let best = null;
  for (const [index, card] of player.hand.entries()) {
    const options = [null];
    if (player.tactic && getTacticStat(player.tactic) === stat) options.push(player.tactic);
    for (const tactic of options) {
      const cost = getActionCost({ action: 'block', category: stat, effect: tactic, sectorFaction });
      if (cost > player.energy) continue;
      const value = valueFor(player, card, stat, tactic, buffs);
      const score = value - cost * 1.5;
      if (!best || score > best.score) best = { index, stat, tactic, value, score };
    }
  }
  let action = getAIDefenseAction({ aVal: best.value, aEP: player.energy, difficulty: 3, attackerAction: attackAction });
  if (getActionCost({ action, category: stat, effect: best.tactic, sectorFaction }) > player.energy) action = 'block';
  return { ...best, action, cost: getActionCost({ action, category: stat, effect: best.tactic, sectorFaction }) };
}

function contribution(player, move, sectorFaction) {
  const card = player.hand[move.index];
  const base = calculateCombatValue({ card, category: move.stat, effect: move.tactic,
    activeFactions: player.baseFactions, passiveBuffs: getSimulationBuffs(player.hand, [], sectorFaction) });
  return move.value - base;
}

// Kontrollierter Einzelkampf mit denselben Wert-, Kosten- und Schadensfunktionen
// wie im Spiel. Die Auswahlpolitik ist für beide Seiten identisch.
export function simulateBuildDuel({ players, seed, hp = 180, sectorFaction = null, crisisChance = 0.25 }) {
  const sides = players.map((player, side) => makePlayer(player, seed, side, hp, sectorFaction));
  const plan = createCrisisPlan({ seed, chance: crisisChance });
  let crisis = { activeCrisis: null, triggered: false };
  let clashes = 0;
  const impact = [{ sum: 0, uses: 0, decisions: 0 }, { sum: 0, uses: 0, decisions: 0 }];
  for (let phase = 0; phase < 250 && sides.every(side => side.hp > 0); phase += 1) {
    const attackerIndex = phase % 2;
    const defenderIndex = 1 - attackerIndex;
    const attacker = sides[attackerIndex];
    const defender = sides[defenderIndex];
    const attackBuffs = getSimulationBuffs(attacker.hand, attacker.augments, sectorFaction);
    const defenseBuffs = getSimulationBuffs(defender.hand, defender.augments, sectorFaction);
    const attack = chooseAttack(attacker, attackBuffs, sectorFaction);
    if (!attack) {
      rotate(attacker, 0, seed, phase);
      attacker.energy = getEnergyAfterPhase({ energy: attacker.energy, recovered: true });
      defender.energy = getEnergyAfterPhase({ energy: defender.energy });
      continue;
    }
    let action = 'std';
    if (attack.value >= 76 && getActionCost({ action: 'allin', category: attack.stat, effect: attack.tactic, sectorFaction }) <= attacker.energy) action = 'allin';
    const attackCost = getActionCost({ action, category: attack.stat, effect: attack.tactic, sectorFaction });
    const defense = chooseDefense(defender, attack.stat, action, defenseBuffs, sectorFaction);
    for (const [index, player, move] of [[attackerIndex, attacker, attack], [defenderIndex, defender, defense]]) {
      const bonus = contribution(player, move, sectorFaction);
      impact[index].sum += bonus;
      impact[index].uses += bonus > 0 ? 1 : 0;
      impact[index].decisions += 1;
    }
    const damage = resolveClashDamage({ attackerValue: attack.value, defenderValue: defense.value,
      attackerAction: action, defenderAction: defense.action,
      damageMultiplier: isCrisisVolatile(crisis.activeCrisis, attack.stat) ? 1.5 : 1 });
    attacker.hp = Math.max(0, attacker.hp - damage.damageToAttacker);
    defender.hp = Math.max(0, defender.hp - damage.damageToDefender);
    attacker.energy = getEnergyAfterPhase({ energy: attacker.energy, spent: attackCost });
    defender.energy = getEnergyAfterPhase({ energy: defender.energy, spent: defense.cost });
    attacker.lastStat = attack.stat;
    for (const [player, move] of [[attacker, attack], [defender, defense]]) {
      if (move.tactic) {
        player.tactic = player.tacticDraw.shift() || null;
      }
      rotate(player, move.index, seed, phase);
    }
    clashes += 1;
    crisis = advanceCrisisState({ ...crisis, plan, completedClashes: clashes });
  }
  const finished = sides.some(side => side.hp <= 0);
  const winner = !finished || sides[0].hp === sides[1].hp ? null : sides[0].hp > sides[1].hp ? 0 : 1;
  return { winner, clashes, impact, finished, hp: sides.map(side => side.hp) };
}

// Misst, wie oft sich der beste legale Angriff durch ein Augment verbessert.
// Die Stichprobe enthält verschiedene Hände und gesperrte Angriffsachsen.
export function measureBuildCoverage({ deck, augments, seed, samples = 50, sectorFaction = null }) {
  let improved = 0;
  let gain = 0;
  for (let sample = 0; sample < samples; sample += 1) {
    const base = makePlayer({ deck }, `${seed}:${sample}`, 0, 180, sectorFaction);
    const enhanced = { ...base, augments, factions: getSimulationFactions(deck.chars, augments) };
    base.lastStat = enhanced.lastStat = sample % (STAT_KEYS.length + 1) === 0
      ? null : STAT_KEYS[(sample % (STAT_KEYS.length + 1)) - 1];
    const before = chooseAttack(base, getSimulationBuffs(base.hand, [], sectorFaction), sectorFaction);
    const after = chooseAttack(enhanced, getSimulationBuffs(enhanced.hand, augments, sectorFaction), sectorFaction);
    const difference = (after?.score || 0) - (before?.score || 0);
    if (difference > 0) improved += 1;
    gain += difference;
  }
  return { samples, improved, meanGain: samples ? gain / samples : 0 };
}

// Die fünf bisherigen Einträge aus der Belohnungsliste, für die Ziehung in App.jsx.
const legacyRewards = [
  { id: 'mod_scan', type: 'scanner' }, { id: 'mod_ep', type: 'ep_start', val: 2 },
  { id: 'mod_crisis', type: 'crisis_anchor' }, { id: 'mod_siphon', type: 'data_siphon' },
  { id: 'mod_vault', type: 'vault_expander' },
];

// Prüft unmittelbaren Nutzen im aktuellen Deck. Spätere Deckwechsel bleiben offen.
export function hasImmediateRewardValue(reward, deck, owned = []) {
  if (reward.type === 'synergy') {
    const faction = reward.faction.toUpperCase();
    const count = deck.chars.filter(card => factionsOf(card).includes(faction)).length;
    return count > 0 && !getSimulationFactions(deck.chars, owned).includes(faction);
  }
  if (reward.type === 'stat') {
    return !owned.some(augment => augment.type === 'stat' && augment.stat === reward.stat && augment.val >= reward.val);
  }
  if (['scanner', 'crisis_anchor'].includes(reward.type)) return !owned.some(augment => augment.type === reward.type);
  if (reward.type === 'ep_start') return owned.filter(augment => augment.type === 'ep_start').reduce((sum, augment) => sum + augment.val, 0) < 4;
  return true;
}

export function measureRewardOffers({ deck, augments, owned = [], seed, samples = 50 }) {
  const pool = [...legacyRewards, ...augments];
  let automaticWithoutValue = 0;
  let choicesWithoutValue = 0;
  for (let index = 0; index < samples; index += 1) {
    const sector = (index % 5) + 1;
    const automatic = seededPick(pool, seed, sector, 4, 'module-drop');
    const afterDrop = [...owned, automatic];
    if (!hasImmediateRewardValue(automatic, deck, owned)) automaticWithoutValue += 1;
    const choices = seededShuffle(pool, seed, sector, 4, 'augment-options').slice(0, 3);
    if (choices.every(choice => !hasImmediateRewardValue(choice, deck, afterDrop))) choicesWithoutValue += 1;
  }
  return { samples, automaticWithoutValue, choicesWithoutValue };
}
