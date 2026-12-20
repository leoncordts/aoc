import { createSeededRandom } from './random.js';

export const COMBAT_VERSION = 3;

export const STAT_KEYS = Object.freeze([
  'tech',
  'capital',
  'influence',
  'intrigue',
  'sabotage',
  'force',
]);

export const ACTION_COSTS = Object.freeze({
  erholen: 0,
  block: 0,
  std: 2,
  konter: 2,
  allin: 5,
});

export const STARTING_ENERGY = 6;
export const MAX_ENERGY = 10;
export const END_PHASE_REGEN = 1;
export const RECOVER_BONUS = 3;
export const RECOVER_TOTAL_ENERGY = END_PHASE_REGEN + RECOVER_BONUS;
export const TACTIC_RECYCLE_COST = 5;

const STAT_ALIASES = Object.freeze({
  tech: 'tech',
  technologie: 'tech',
  'tech-hebel': 'tech',
  capital: 'capital',
  kapital: 'capital',
  finance: 'capital',
  finanzmacht: 'capital',
  influence: 'influence',
  einfluss: 'influence',
  manipulation: 'influence',
  legitimitat: 'influence',
  legitimität: 'influence',
  intrigue: 'intrigue',
  intrige: 'intrigue',
  kingmaking: 'intrigue',
  schattenmacht: 'intrigue',
  schatten: 'intrigue',
  sabotage: 'sabotage',
  erosion: 'sabotage',
  system: 'sabotage',
  systemrisiko: 'sabotage',
  force: 'force',
  gewalt: 'force',
  arsenal: 'force',
});

export const FACTION_PROFILES = Object.freeze({
  hegemony: { influence: 8, force: 4 },
  'tech cartel': { tech: 8, sabotage: 4 },
  'finance elite': { capital: 8, intrigue: 4 },
  'narrative matrix': { influence: 8, sabotage: 4 },
  fanatics: { sabotage: 8, influence: 4 },
  'shadow power': { intrigue: 8, force: 4 },
  'intelligence syndicate': { intrigue: 8, tech: 4 },
  'bureaucracy apparatus': { intrigue: 8, capital: 4 },
  'energy oligarchs': { capital: 8, force: 4 },
  megaminds: { tech: 8, influence: 4 },
});

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function normalizeStat(stat) {
  const normalized = String(stat || '')
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return STAT_ALIASES[normalized] || normalized;
}

export function isStatKey(stat) {
  return STAT_KEYS.includes(normalizeStat(stat));
}

export function getFactionBuffs(faction) {
  const normalized = String(faction || '').trim().toLowerCase();
  return FACTION_PROFILES[normalized] || {};
}

export function getFactionProfile(faction) {
  const normalized = String(faction || '').trim().toLowerCase();
  const buffs = FACTION_PROFILES[normalized];
  if (!buffs) return null;
  return { id: normalized, name: String(faction || ''), buffs: { ...buffs } };
}

function normalizeList(value) {
  if (Array.isArray(value)) return value.filter(Boolean);
  if (typeof value === 'string') return value.split(',').map(item => item.trim()).filter(Boolean);
  return value ? [value] : [];
}

export function hasEffectSynergy(effect, card) {
  const cardName = String(card?.name || '').toLowerCase().trim();
  if (!cardName) return false;
  return normalizeList(effect?.syn).some(candidate => {
    const name = String(candidate).toLowerCase().trim();
    return name && (cardName.includes(name) || name.includes(cardName));
  });
}

export function getTacticStat(effect) {
  return normalizeStat(effect?.targetStat ?? effect?.stat);
}

export function getTacticCost(effect) {
  return Math.max(0, Number(effect?.energyCost ?? effect?.cost) || 0);
}

export function getTacticBonus(effect, card) {
  if (!effect) return 0;
  const level = Math.max(1, Number(effect.level) || 1);
  const base = Number(effect.bonus) || 0;
  const synergy = hasEffectSynergy(effect, card)
    ? Number(effect.synergyBonus ?? 6) || 0
    : 0;
  return base + synergy + ((level - 1) * 2);
}

function getPassiveValue(passiveBuffs, category) {
  const key = Object.keys(passiveBuffs || {}).find(
    passiveKey => normalizeStat(passiveKey) === category,
  );
  if (!key) return 0;
  const entry = passiveBuffs[key];
  return Number(typeof entry === 'number' ? entry : entry?.val) || 0;
}

// Apex-/Anomaly-Aura: +Wert auf eine Achse für alle eigenen Handkarten, solange die Karte
// auf der Hand liegt. +2 je Kartenlevel, höchstens AURA_CAP. Gleiche Achsen addieren sich
// nicht – es zählt die stärkste Aura.
export const AURA_CAP = 15;

export function getAuraValue(card) {
  const base = Math.max(0, Number(card?.passiveBuff?.val) || 0);
  const level = Math.max(1, Number(card?.level) || 1);
  return Math.min(AURA_CAP, base + ((level - 1) * 2));
}

export function collectPassiveBuffs(cards, extraBuffs = []) {
  const buffs = {};
  for (const card of cards || []) {
    if (!['apex', 'anomaly'].includes(card?.type) || !card.passiveBuff) continue;
    const stat = normalizeStat(card.passiveBuff.stat);
    if (!STAT_KEYS.includes(stat)) continue;
    const val = getAuraValue(card);
    if (val > (buffs[stat]?.val || 0)) buffs[stat] = { val, sources: [{ name: `Aura ${card.name || ''}`.trim(), val }] };
  }
  for (const buff of extraBuffs || []) {
    if (buff?.type !== 'stat') continue;
    const stat = normalizeStat(buff.stat);
    if (!STAT_KEYS.includes(stat)) continue;
    const val = Number(buff.val) || 0;
    if (val > (buffs[stat]?.val || 0)) buffs[stat] = { val, sources: [{ name: buff.name || 'Augment', val }] };
  }
  return buffs;
}

/**
 * Kampfwert mit Aufschlüsselung – die einzige Stelle, an der ein Wert berechnet wird.
 * parts: { kind: 'level' | 'aura' | 'faction' | 'tactic' | 'cap', label, value }
 * bonus: alles, was im Kampf dazukommt (Aura/Sektor, Fraktion, Taktik) – ohne Kartenlevel.
 */
export function getCombatValueBreakdown({
  card,
  category,
  effect = null,
  activeFactions = [],
  passiveBuffs = {},
}) {
  const stat = normalizeStat(category);
  if (!card || !STAT_KEYS.includes(stat)) return { stat, base: 0, total: 0, bonus: 0, parts: [] };

  const base = Number(card.stats?.[stat] ?? card[stat] ?? 0);
  const parts = [];

  const level = Math.max(1, Number(card.level) || 1);
  if (level > 1) parts.push({ kind: 'level', label: `Level ${level}`, value: (level - 1) * 2 });

  const passive = getPassiveValue(passiveBuffs, stat);
  if (passive) {
    const key = Object.keys(passiveBuffs || {}).find(passiveKey => normalizeStat(passiveKey) === stat);
    const sources = passiveBuffs?.[key]?.sources;
    const label = sources?.length ? sources.map(source => source.name).join(', ') : 'Aura';
    parts.push({ kind: 'aura', label, value: passive });
  }

  const enabledFactions = new Set(
    normalizeList(activeFactions).map(faction => String(faction).trim().toUpperCase()),
  );
  let factionBonus = 0;
  const factionNames = [];
  for (const faction of normalizeList(card.faction)) {
    if (!enabledFactions.has(String(faction).trim().toUpperCase())) continue;
    const value = Number(getFactionBuffs(faction)[stat]) || 0;
    if (!value) continue;
    factionBonus += value;
    factionNames.push(String(faction).trim());
  }
  if (factionBonus) parts.push({ kind: 'faction', label: `Fraktion ${factionNames.join(' + ')}`, value: Math.min(12, factionBonus) });

  if (effect && getTacticStat(effect) === stat) {
    const value = getTacticBonus(effect, card);
    if (value) parts.push({ kind: 'tactic', label: `Taktik ${effect.name || ''}${hasEffectSynergy(effect, card) ? ' (Signatur)' : ''}`.trim(), value });
  }

  const raw = base + parts.reduce((sum, part) => sum + part.value, 0);
  const total = clamp(Math.round(raw), 0, 130);
  if (total !== raw) parts.push({ kind: 'cap', label: total === 130 ? 'Obergrenze 130' : 'Untergrenze 0', value: total - raw });

  const bonus = parts
    .filter(part => part.kind === 'aura' || part.kind === 'faction' || part.kind === 'tactic')
    .reduce((sum, part) => sum + part.value, 0);
  return { stat, base, total, bonus, parts };
}

export function calculateCombatValue(options) {
  return getCombatValueBreakdown(options).total;
}

export function getActionCost({ action, category, effect = null, sectorFaction = null }) {
  let baseCost = ACTION_COSTS[action] ?? 0;
  if (sectorFaction?.id === 'HEGEMONY' && action === 'allin') baseCost += 1;

  let effectCost = effect && getTacticStat(effect) === normalizeStat(category)
    ? getTacticCost(effect)
    : 0;
  if (sectorFaction?.id === 'TECH' && effectCost > 0) effectCost -= 1;

  return Math.max(0, baseCost + effectCost);
}

export function getLegalActions({ isAttacker, energy, category, effect = null, sectorFaction = null, lastAttackStat = null }) {
  const actions = isAttacker ? ['erholen', 'std', 'allin'] : ['block', 'konter'];
  return actions.filter(action => (
    action === 'erholen' || (
      isStatAvailable(category, lastAttackStat, isAttacker)
      &&
      Boolean(category) && energy >= getActionCost({ action, category, effect, sectorFaction })
    )
  ));
}

export function isStatAvailable(category, lastAttackStat, isAttacker = true) {
  if (!isStatKey(category)) return false;
  return !isAttacker || normalizeStat(category) !== normalizeStat(lastAttackStat);
}

export function getEnergyAfterPhase({ energy, spent = 0, recovered = false, maxEnergy = MAX_ENERGY }) {
  const gain = END_PHASE_REGEN + (recovered ? RECOVER_BONUS : 0);
  return clamp((Number(energy) || 0) - (Number(spent) || 0) + gain, 0, maxEnergy);
}

export function isCrisisVolatile(activeCrisis, category) {
  if (!activeCrisis) return false;
  return normalizeStat(activeCrisis.stat ?? activeCrisis.category) === normalizeStat(category);
}

export function createCrisisPlan({ seed = 0, chance = 0, enabled = true }) {
  const random = createSeededRandom(seed, 'combat-crisis');
  const shouldTrigger = Boolean(enabled) && random() < clamp(Number(chance) || 0, 0, 1);
  return {
    enabled: shouldTrigger,
    triggerAt: 3 + Math.floor(random() * 4),
    stat: STAT_KEYS[Math.floor(random() * STAT_KEYS.length)],
  };
}

export function advanceCrisisState({
  activeCrisis = null,
  plan,
  triggered = false,
  completedClashes = 0,
  phaseWasRecovery = false,
}) {
  if (activeCrisis && !phaseWasRecovery) {
    const turnsLeft = Math.max(0, (Number(activeCrisis.turnsLeft) || 0) - 1);
    return {
      activeCrisis: turnsLeft > 0 ? { ...activeCrisis, turnsLeft } : null,
      triggered: true,
      started: false,
      progress: 100,
    };
  }
  if (activeCrisis) return { activeCrisis, triggered: true, started: false, progress: 100 };
  if (plan?.enabled && !triggered && completedClashes >= plan.triggerAt) {
    return {
      activeCrisis: { stat: plan.stat, turnsLeft: 2, maxTurns: 2 },
      triggered: true,
      started: true,
      progress: 100,
    };
  }
  return {
    activeCrisis: null,
    triggered,
    started: false,
    progress: plan?.enabled && !triggered
      ? Math.min(99, Math.round((completedClashes / plan.triggerAt) * 100))
      : 0,
  };
}

// Schadenssystem "A · Verlierer zahlt die Differenz":
//   Der höhere Wert gewinnt den Clash, der Verlierer bekommt 20 + Differenz (max. 40).
//   Gleichstand: nichts passiert.
//   All-In verdoppelt den Schaden in beide Richtungen.
//   Blocken (gratis): gewinnt der Verteidiger, passiert nichts; verliert er, fängt der Block 10 ab.
//   Kontern (2 Energie): wie Blocken, aber gewinnt der Verteidiger, bekommt der Angreifer den Schaden.
//   Krise x1,5. Kein Treffer macht mehr als 80 (120 HP sind nie mit einem Schlag weg).
// Werte per Simulation (scripts/simulate-combat.mjs) auf ~8 Clashes pro Kampf abgestimmt.
export const DAMAGE_RULES = Object.freeze({
  base: 20,
  cap: 40,
  allinFactor: 2,
  blockReduction: 10,
  maxHit: 80,
});

/** Grundschaden eines Clashs: 20 + Differenz, max. 40, bei Gleichstand 0. */
export function getClashBaseDamage(attackerValue, defenderValue) {
  const difference = Math.abs(Math.round((Number(attackerValue) || 0) - (Number(defenderValue) || 0)));
  if (difference === 0) return 0;
  return Math.min(DAMAGE_RULES.cap, DAMAGE_RULES.base + difference);
}

export function resolveClashDamage({
  attackerValue,
  defenderValue,
  attackerAction,
  defenderAction,
  damageMultiplier = 1,
}) {
  if (attackerAction === 'erholen') {
    return { damageToDefender: 0, damageToAttacker: 0, energyRefund: 0 };
  }

  const margin = Math.round((Number(attackerValue) || 0) - (Number(defenderValue) || 0));
  const multiplier = Math.max(0, Number(damageMultiplier) || 1);
  const allin = attackerAction === 'allin' ? DAMAGE_RULES.allinFactor : 1;
  const hit = Math.min(DAMAGE_RULES.maxHit, Math.round(getClashBaseDamage(attackerValue, defenderValue) * allin * multiplier));

  let damageToDefender = 0;
  let damageToAttacker = 0;

  if (margin > 0) {
    // Angreifer gewinnt: Block und Konter fangen beide 10 ab.
    damageToDefender = Math.max(0, hit - DAMAGE_RULES.blockReduction);
  } else if (margin < 0 && defenderAction === 'konter') {
    // Verteidiger gewinnt mit Konter: der Angreifer wird getroffen.
    damageToAttacker = hit;
  }

  return { damageToDefender, damageToAttacker, energyRefund: 0 };
}

/** Rechenschritte als kurze Liste, z. B. ["20 + 10 Differenz = 30", "Block −10"]. */
export function getClashDamageSteps({ attackerValue, defenderValue, attackerAction, defenderAction, damageMultiplier = 1 }) {
  if (attackerAction === 'erholen') return ['Erholen: kein Clash'];
  const a = Math.round(Number(attackerValue) || 0);
  const d = Math.round(Number(defenderValue) || 0);
  const difference = Math.abs(a - d);
  if (difference === 0) return ['Gleichstand'];
  const raw = DAMAGE_RULES.base + difference;
  const steps = [raw > DAMAGE_RULES.cap
    ? `${DAMAGE_RULES.base} + ${difference} Differenz → max. ${DAMAGE_RULES.cap}`
    : `${DAMAGE_RULES.base} + ${difference} Differenz = ${raw}`];
  if (a < d && defenderAction !== 'konter') return [...steps, 'Block hält'];
  if (attackerAction === 'allin') steps.push('All-In ×2');
  if (Number(damageMultiplier) > 1) steps.push(`Krise ×${String(damageMultiplier).replace('.', ',')}`);
  if (a > d) steps.push(`${defenderAction === 'konter' ? 'Konter' : 'Block'} −${DAMAGE_RULES.blockReduction}`);
  else steps.push('Konter trifft den Angreifer');
  return steps;
}

/** Rechenweg für die Anzeige, z. B. "88 gegen 84 → 20 + 4 = 24 → Block −10 → 14 Schaden". */
export function explainClashDamage({ attackerValue, defenderValue, attackerAction, defenderAction, damageMultiplier = 1 }) {
  if (attackerAction === 'erholen') return 'Erholen: kein Clash, kein Schaden.';
  const a = Math.round(Number(attackerValue) || 0);
  const d = Math.round(Number(defenderValue) || 0);
  const difference = Math.abs(a - d);
  if (difference === 0) return `${a} gegen ${d}: Gleichstand, kein Schaden.`;
  const base = getClashBaseDamage(a, d);
  const raw = DAMAGE_RULES.base + difference;
  const parts = [`${a} gegen ${d}`, raw > DAMAGE_RULES.cap ? `${DAMAGE_RULES.base} + ${difference} → max. ${DAMAGE_RULES.cap}` : `${DAMAGE_RULES.base} + ${difference} = ${base}`];
  if (a < d && defenderAction !== 'konter') return `${parts.join(' → ')} → Block gewonnen, kein Schaden.`;
  if (attackerAction === 'allin') parts.push(`All-In ×2`);
  if (a > d) parts.push(`${defenderAction === 'konter' ? 'Konter' : 'Block'} −${DAMAGE_RULES.blockReduction}`);
  if (a < d) parts.push('Konter trifft den Angreifer');
  if (Number(damageMultiplier) > 1) parts.push(`Krise ×${String(damageMultiplier).replace('.', ',')}`);
  const result = resolveClashDamage({ attackerValue: a, defenderValue: d, attackerAction, defenderAction, damageMultiplier });
  parts.push(`${result.damageToDefender || result.damageToAttacker} Schaden`);
  return parts.join(' → ');
}

export function getCombatReference() {
  return {
    version: COMBAT_VERSION,
    energy: {
      start: STARTING_ENERGY,
      max: MAX_ENERGY,
      phaseRegen: END_PHASE_REGEN,
      recoverTotal: RECOVER_TOTAL_ENERGY,
      tacticRecycle: TACTIC_RECYCLE_COST,
    },
    actionCosts: { ...ACTION_COSTS },
    factionThreshold: 3,
    factionCap: 12,
    auraCap: AURA_CAP,
    valueCap: 130,
    crisisMultiplier: 1.5,
    damage: { ...DAMAGE_RULES },
  };
}

export function getDamagePreview({
  attackerValue,
  defenderValue,
  attackerAction,
  activeCrisis = null,
  category,
}) {
  const damageMultiplier = isCrisisVolatile(activeCrisis, category) ? 1.5 : 1;
  return Object.fromEntries(['block', 'konter'].map(defenderAction => [
    defenderAction,
    resolveClashDamage({ attackerValue, defenderValue, attackerAction, defenderAction, damageMultiplier }),
  ]));
}

export function resolveCombatClash({
  player,
  enemy,
  category,
  isPlayerAttacker,
  activeCrisis = null,
}) {
  const playerValue = calculateCombatValue({ ...player, category });
  const enemyValue = calculateCombatValue({ ...enemy, category });
  const attacker = isPlayerAttacker ? player : enemy;
  const defender = isPlayerAttacker ? enemy : player;
  const damage = resolveClashDamage({
    attackerValue: isPlayerAttacker ? playerValue : enemyValue,
    defenderValue: isPlayerAttacker ? enemyValue : playerValue,
    attackerAction: attacker.action,
    defenderAction: defender.action,
    damageMultiplier: isCrisisVolatile(activeCrisis, category) ? 1.5 : 1,
  });

  return {
    playerValue,
    enemyValue,
    damageToPlayer: isPlayerAttacker ? damage.damageToAttacker : damage.damageToDefender,
    damageToEnemy: isPlayerAttacker ? damage.damageToDefender : damage.damageToAttacker,
    energyRefund: 0,
  };
}
