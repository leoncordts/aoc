import {
  ACTION_COSTS,
  STAT_KEYS,
  calculateCombatValue,
  collectPassiveBuffs,
  getTacticBonus,
  getTacticCost,
  getTacticStat,
  isCrisisVolatile,
  resolveClashDamage,
} from './combatEngine.js';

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

/** Choose a legal response by comparing the exact engine outcomes. */
export function getAIDefenseAction({
  aVal,
  pVal,
  aEP,
  difficulty = 1,
  attackerAction = 'std',
  pHP = 120,
  aHP = 120,
  random = Math.random,
}) {
  if (aEP < ACTION_COSTS.konter) return 'block';

  const blockResult = resolveClashDamage({
    attackerValue: pVal,
    defenderValue: aVal,
    attackerAction,
    defenderAction: 'block',
  });
  const candidates = ['block', 'konter'].map(action => {
    const result = resolveClashDamage({
      attackerValue: pVal,
      defenderValue: aVal,
      attackerAction,
      defenderAction: action,
    });
    const prevented = Math.max(0, blockResult.damageToDefender - result.damageToDefender);
    const lethalBonus = result.damageToAttacker >= pHP ? 100 : 0;
    const selfLethalPenalty = result.damageToDefender >= aHP ? 150 : 0;
    return {
      action,
      score: result.damageToAttacker - result.damageToDefender + (prevented * 0.3)
        + lethalBonus - selfLethalPenalty - (action === 'konter' ? ACTION_COSTS.konter * 1.5 : 0),
    };
  }).sort((left, right) => right.score - left.score);

  if (difficulty <= 1) return randomItem(candidates, random).action;
  return candidates[0].action;
}

export function getAIAttackAction({
  aEP,
  difficulty = 1,
  pEP = 6,
  pHP = 120,
  aHP = 120,
  maxAHP = 120,
  random = Math.random,
}) {
  if (aEP < ACTION_COSTS.std) return 'erholen';
  if (aEP < ACTION_COSTS.allin) return 'std';

  if (difficulty <= 1) return random() < 0.35 ? 'allin' : 'std';
  if (pHP <= 40 || aHP <= maxAHP * 0.25 || pEP < ACTION_COSTS.konter) return 'allin';
  if (difficulty >= 3 && aEP <= ACTION_COSTS.allin + 1) return 'std';
  return random() < (difficulty >= 4 ? 0.5 : 0.3) ? 'allin' : 'std';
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
      const canUseTactic = tactic
        && getTacticStat(tactic) === category
        && aEP >= ACTION_COSTS.std + getTacticCost(tactic);
      const value = calculateCombatValue({
        card,
        category,
        effect: canUseTactic ? tactic : null,
        activeFactions: aActiveFactions,
        passiveBuffs,
      });
      let score = value;

      if (difficulty >= 3) {
        const nextBest = STAT_KEYS
          .filter(stat => stat !== category)
          .reduce((best, stat) => Math.max(best, calculateCombatValue({
            card,
            category: stat,
            activeFactions: aActiveFactions,
            passiveBuffs,
          })), 0);
        score += nextBest * 0.18;
        if (canUseTactic && aEP - ACTION_COSTS.std - getTacticCost(tactic) < ACTION_COSTS.konter) score -= 8;
      }

      if (difficulty >= 4) {
        if (isCrisisVolatile(activeCrisis, category)) score += value * 0.5;
        if (canUseTactic && getTacticBonus(tactic, card) >= 16) score += 4;
      }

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
