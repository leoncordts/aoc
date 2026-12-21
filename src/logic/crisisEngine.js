import { getTacticBonus, hasEffectSynergy, normalizeStat } from './combatEngine.js';

export const CRISIS_EVENTS = Object.freeze([
  Object.freeze({ id: 'TECH_SURGE', name: 'SYSTEMAUSFALL', stat: 'tech', kind: 'value-penalty', value: 5,
    desc: 'Tech-Karten verlieren 5 Punkte. Halte Tech zurück und wechsle die Angriffsachse.' }),
  Object.freeze({ id: 'CAPITAL_RUN', name: 'LIQUIDITÄTSSCHOCK', stat: 'capital', kind: 'tactic-surcharge', value: 1,
    desc: 'Kapital-Taktiken kosten 1 EP mehr. Greife ohne Taktik an oder wechsle die Achse.' }),
  Object.freeze({ id: 'INFLUENCE_WAR', name: 'NARRATIVSTURM', stat: 'influence', kind: 'signature-lock', value: 0,
    desc: 'Einfluss-Taktiken verlieren 2 Punkte und ihren Signaturbonus. Setze sie gezielt ein oder wechsle die Achse.' }),
  Object.freeze({ id: 'SHADOW_LEAK', name: 'VERDECKTE ERMITTLUNG', stat: 'intrigue', kind: 'value-penalty', value: 5,
    desc: 'Intrige-Angriffe verlieren 5 Punkte und enthüllen die aktive gegnerische Taktik.' }),
  Object.freeze({ id: 'SYSTEM_FRACTURE', name: 'NETZWERKRAUSCHEN', stat: 'sabotage', kind: 'one-time-tactic-surcharge', value: 2,
    desc: 'Die erste Sabotage-Taktik kostet 2 EP mehr. Danach klingt das Rauschen ab.' }),
  Object.freeze({ id: 'ESCALATION', name: 'MACHTWECHSEL', stat: 'force', kind: 'axis-lock', value: 0,
    desc: 'Die zuletzt benutzte Achse ist für beide Seiten gesperrt. Wähle eine andere Achse.' }),
]);

const crisisById = new Map(CRISIS_EVENTS.map(event => [event.id, event]));

export function getCrisisEventForStat(stat) {
  const normalized = normalizeStat(stat);
  return CRISIS_EVENTS.find(event => event.stat === normalized) || null;
}

export function isCrisisStatLocked(activeCrisis, stat) {
  return activeCrisis?.kind === 'axis-lock'
    && normalizeStat(activeCrisis.forbiddenStat) === normalizeStat(stat);
}

export function getCrisisActionCost({ activeCrisis, category, effect = null, baseCost = 0 }) {
  const event = crisisById.get(activeCrisis?.id);
  if (!event || !effect || normalizeStat(category) !== event.stat || !['tactic-surcharge', 'one-time-tactic-surcharge'].includes(event.kind)) return baseCost;
  return baseCost + event.value;
}

export function getCrisisAdjustedValue({ value, category, effect = null, card = null, isAttacker = false, activeCrisis = null }) {
  const event = crisisById.get(activeCrisis?.id);
  if (!event || normalizeStat(category) !== event.stat) return value;
  if (event.kind === 'value-penalty' && (event.id !== 'SHADOW_LEAK' || isAttacker)) return Math.max(0, value - event.value);
  if (event.kind === 'signature-lock' && effect && normalizeStat(effect.targetStat ?? effect.stat) === event.stat) {
    const signatureBonus = hasEffectSynergy(effect, card)
      ? getTacticBonus(effect, card) - Number(effect.bonus || 0) - ((Math.max(1, Number(effect.level) || 1) - 1) * 2)
      : 0;
    return Math.max(0, value - 2 - signatureBonus);
  }
  return value;
}
