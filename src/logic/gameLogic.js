import {
  ACTION_COSTS,
  STAT_KEYS,
  calculateCombatValue,
  collectPassiveBuffs,
  getTacticCost,
  getTacticStat,
  isCrisisVolatile,
  resolveClashDamage,
} from './combatEngine.js';
import { getCrisisActionCost, getCrisisAdjustedValue, isCrisisStatLocked } from './crisisEngine.js';

export {
  ACTION_COSTS,
  advanceCrisisState,
  COMBAT_VERSION,
  END_PHASE_REGEN,
  MAX_ENERGY,
  RECOVER_BONUS,
  RECOVER_TOTAL_ENERGY,
  STARTING_ENERGY,
  STAT_KEYS,
  TACTIC_RECYCLE_COST,
  calculateCombatValue,
  collectPassiveBuffs,
  createCrisisPlan,
  getActionCost,
  getEnergyAfterPhase,
  getDamagePreview,
  getFactionBuffs,
  getLegalActions,
  getTacticBonus,
  getTacticCost,
  getTacticStat,
  isCrisisVolatile,
  isStatAvailable,
  normalizeStat,
  resolveClashDamage,
  resolveCombatClash,
} from './combatEngine.js';

const randomItem = (items, random = Math.random) => items[Math.floor(random() * items.length)];

// Typische Angriffswerte (5-%-Quantile aus der Balancing-Simulation). Die KI kennt den
// echten Angriffswert nicht – sie schätzt wie ein Mensch, der nur seine eigene Karte sieht.
export const TYPICAL_ATTACK_VALUES = Object.freeze([80, 80, 80, 80, 80, 80, 81, 82, 83, 83, 84, 85, 86, 86, 88, 88, 88, 89, 93]);

/**
 * Wählt die Abwehrkarte für den angegriffenen Wert. Ab Stufe 2 die stärkste Karte,
 * der Trainee greift irgendeine.
 */
export function getAIDefenseCardIndex(aHand = [], category, difficulty = 1, {
  activeFactions = [],
  passiveBuffs = {},
  random = Math.random,
} = {}) {
  const cards = (aHand || []).map((card, index) => ({ card, index })).filter(entry => entry.card);
  if (!cards.length) return 0;
  if (difficulty <= 1) return cards[Math.floor(random() * cards.length)].index;
  return cards
    .map(entry => ({ ...entry, value: calculateCombatValue({ card: entry.card, category, activeFactions, passiveBuffs }) }))
    .sort((left, right) => right.value - left.value || left.index - right.index)[0].index;
}

/**
 * Blocken oder Kontern – blind, ohne den Angriffswert zu kennen.
 * Kontern kostet Energie und schlägt nur zurück, wenn die eigene Karte gewinnt;
 * verliert sie, fängt Kontern genauso 10 ab wie Blocken.
 */
export function getAIDefenseAction({
  aVal,
  aEP,
  difficulty = 1,
  attackerAction = 'std',
  pHP = 120,
  random = Math.random,
}) {
  if (aEP < ACTION_COSTS.konter) return 'block';
  if (difficulty <= 1) return random() < 0.3 ? 'konter' : 'block';

  // Stufe 2 rechnet mit einem durchschnittlichen Angriff, ab Stufe 3 mit der ganzen Verteilung.
  const guesses = difficulty === 2 ? [83] : TYPICAL_ATTACK_VALUES;
  let totalDamage = 0;
  let wins = 0;
  let bestHit = 0;
  for (const attackerValue of guesses) {
    const { damageToAttacker } = resolveClashDamage({ attackerValue, defenderValue: aVal, attackerAction, defenderAction: 'konter' });
    totalDamage += damageToAttacker;
    if (damageToAttacker > 0) wins += 1;
    bestHit = Math.max(bestHit, damageToAttacker);
  }
  const expected = totalDamage / guesses.length;

  // Profi: ein möglicher tödlicher Konter lohnt sich fast immer.
  if (difficulty >= 4 && wins / guesses.length >= 0.25 && bestHit >= pHP) return 'konter';
  // Profi spart Energie für den eigenen All-In, wenn sie danach knapp würde.
  const energyWeight = difficulty >= 4 && aEP - ACTION_COSTS.konter < ACTION_COSTS.allin ? 3 : 2;
  return expected > ACTION_COSTS.konter * energyWeight ? 'konter' : 'block';
}

/**
 * Angreifen oder All-In – je nach Stufe:
 *   1 TRAINEE    unaufmerksam: geht zufällig All-In
 *   2 OPERATIVE  vorsichtig: nie All-In
 *   3 STRATEGIST wie ein guter Spieler: All-In mit starkem Wert (ab 76)
 *   4 ARCHITECT  wie Strategist, setzt zusätzlich zum K.o. an, wenn du angeschlagen bist
 * `value` ist der Wert der gewählten Karte im gewählten Stat.
 */
export const AI_ALLIN_THRESHOLD = 76;

export function getAIAttackAction({
  aEP,
  difficulty = 1,
  pHP = 120,
  value = 0,
  random = Math.random,
}) {
  if (aEP < ACTION_COSTS.std) return 'erholen';
  if (aEP < ACTION_COSTS.allin) return 'std';

  if (difficulty <= 1) return random() < 0.35 ? 'allin' : 'std';
  if (difficulty === 2) return 'std';
  if (value >= AI_ALLIN_THRESHOLD) return 'allin';
  if (difficulty >= 4 && pHP <= 40 && value >= 60) return 'allin';
  return 'std';
}

/**
 * Evaluate all legal card/stat pairs through the canonical value calculation.
 * Difficulty only changes planning depth; it never changes combat rules.
 */
export function getAIBestMove(
  aHand,
  aEffHand,
  activeCrisis = null,
  difficulty = 1,
  _aiMemory = {},
  aEP = 6,
  lastAIAttackStat = null,
  aActiveFactions = [],
  _pHP = 120,
  _aHP = 120,
  _maxAHP = 120,
  random = Math.random,
) {
  const passiveBuffs = collectPassiveBuffs(aHand);
  const tactic = aEffHand?.[0] || null;
  const candidates = [];

  for (let cardIndex = 0; cardIndex < (aHand || []).length; cardIndex += 1) {
    const card = aHand[cardIndex];
    if (!card) continue;
    for (const category of STAT_KEYS) {
      if (category === lastAIAttackStat) continue;
      if (isCrisisStatLocked(activeCrisis, category)) continue;
      const canUseTactic = tactic
        && getTacticStat(tactic) === category
        && aEP >= getCrisisActionCost({ activeCrisis, category, effect: tactic,
          baseCost: ACTION_COSTS.std + getTacticCost(tactic) });
      const baseValue = calculateCombatValue({
        card,
        category,
        effect: canUseTactic ? tactic : null,
        activeFactions: aActiveFactions,
        passiveBuffs,
      });
      const value = getCrisisAdjustedValue({ value: baseValue, category, effect: canUseTactic ? tactic : null,
        card, isAttacker: true, activeCrisis });
      let score = value;
      // Architect nutzt eine sichtbare Krise aus (Schaden ×1,5 auf diesem Wert).
      if (difficulty >= 4 && isCrisisVolatile(activeCrisis, category)) score += 10;

      candidates.push({ cardIndex, category, score, value });
    }
  }

  if (!candidates.length) return { cardIndex: 0, category: STAT_KEYS[0] };
  candidates.sort((left, right) => right.score - left.score || right.value - left.value || left.cardIndex - right.cardIndex);
  if (difficulty <= 1) return randomItem(candidates.slice(0, 3), random);
  return candidates[0];
}

export function getPlayerRegen() {
  return 1;
}

export function getSarcasticNews(isWin, random = Math.random) {
  const pool = isWin ? NEWS_DATA.win : NEWS_DATA.lose;
  return randomItem(pool, random);
}

export function getSellValue(card) {
  if (!card) return 0;
  if (card.type === 'effect') {
    const cost = getTacticCost(card);
    if (cost >= 3) return 100;
    if (cost === 2) return 50;
    return 25;
  }
  if (card.type === 'apex' || card.type === 'legacy') return 200;
  const gti = card.gti || 0;
  if (gti >= 96) return 200;
  if (gti >= 90) return 100;
  if (gti >= 80) return 50;
  return 25;
}

const NEWS_DATA = {
  win: [
    { text: 'MACHTGLEICHGEWICHT VERSCHOBEN: Analysten nennen den Sieg „völlig unvermeidlich“.' },
    { text: 'NETZWERK ÜBERNOMMEN: Sechs Machtachsen, ein klarer Gewinner.' },
    { text: 'OPERATION BEENDET: Die Konkurrenz dementiert weiterhin ihre Niederlage.' },
  ],
  lose: [
    { text: 'KONTROLLE VERLOREN: Kapital, Einfluss und gute Ausreden sind aufgebraucht.' },
    { text: 'NETZABSTURZ: Die Gegenseite nennt es eine „planmäßige Machtübergabe“.' },
  ],
};
