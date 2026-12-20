// src/logic/engine/stats.js
// Wie aus einer Karte der Wert für einen Clash wird. Reihenfolge:
//   1. Grundwert aus dem Sheet + 2 pro Kartenlevel über 1
//   2. + Apex/Anomaly-Passivboni der Hand (+ Augments, Sektor-Regel)
//   3. + Fraktionsbonus, wenn die Fraktion der Karte im Deck aktiv ist
//   4. + Taktik-Karte in Prozent (verdoppelt bei Synergie)
//   5. Krise: Stat fällt auf 0 oder wird ×1.5
import { getCardFactions, getFactionBuffs } from './factions.js';
import { crisisMultiplier, crisisZeroesStat } from './crisis.js';

export const STAT_KEYS = ['tech', 'finance', 'manipulation', 'erosion', 'kingmaking', 'system', 'arsenal', 'legitimacy'];

// Deutsche Anzeigenamen, die in alten Daten als Stat-Schlüssel auftauchen können.
const STAT_ALIASES = {
  'tech-hebel': 'tech',
  'finanzmacht': 'finance',
  'schattenmacht': 'kingmaking',
  'schatten': 'kingmaking',
  'systemrisiko': 'system',
  'legitimität': 'legitimacy',
};

export function normalizeStat(s) {
  const raw = String(s ?? '').toLowerCase().trim();
  return STAT_ALIASES[raw] || raw;
}

const toInt = (v) => parseInt(v ?? 0, 10) || 0;

/** +2 pro Level über 1. */
export function levelBonus(card) {
  return (toInt(card?.level || 1) - 1) * 2;
}

/** Grundwert + Levelbonus. */
export function baseStat(card, stat) {
  if (!card) return 0;
  return toInt(card[stat] ?? card.stats?.[stat]) + levelBonus(card);
}

/**
 * Passive Boni aus der Hand (Apex/Anomaly), plus Augments (nur Spieler) und Sektor-Regel.
 * Ergebnis: { [stat]: { val, sources: [{ val, name }] } } – sources nutzt das UI für Tooltips.
 */
export function getApexBuffs(hand, { isPlayer = false, augments = [], sectorFaction = null } = {}) {
  const buffs = {};
  const add = (stat, val, name) => {
    if (!buffs[stat]) buffs[stat] = { val: 0, sources: [] };
    buffs[stat].val += val;
    buffs[stat].sources.push({ val, name });
  };

  for (const c of hand || []) {
    if ((c?.type === 'apex' || c?.type === 'anomaly') && c.passiveBuff) {
      const val = toInt(c.passiveBuff.val) + levelBonus(c);
      add(c.passiveBuff.stat, val, c.type === 'anomaly' ? 'System Anomaly' : 'Apex Einheit');
    }
  }
  if (isPlayer) {
    for (const a of augments.filter(x => x.type === 'stat')) add(a.stat, a.val, 'System-Augment');
  }
  if (sectorFaction?.id === 'HEGEMONY') add('legitimacy', 10, 'Sektor-Regel');
  return buffs;
}

/** Passt die Taktik-Karte zum Charakter (Namensliste "Syn" aus dem Sheet)? */
export function hasTacticSynergy(effect, card) {
  if (!effect || !card) return false;
  const cardName = String(card.name || '').toLowerCase().trim();
  if (!cardName) return false;
  const synList = Array.isArray(effect.syn) ? effect.syn : (effect.syn ? [effect.syn] : []);
  return synList.some(n => {
    const name = String(n).toLowerCase().trim();
    return name && (cardName.includes(name) || name.includes(cardName));
  });
}

/** Prozent-Bonus einer Taktik-Karte für diesen Charakter: Grundwert + 2 % pro Level, ×2 bei Synergie. */
export function tacticPercent(effect, card) {
  const pct = (Number(effect?.buffPercent) || 0) + (toInt(effect?.level || 1) - 1) * 2;
  return hasTacticSynergy(effect, card) ? pct * 2 : pct;
}

/** Wirkt die Taktik-Karte auf diesen Stat? */
export function tacticAppliesTo(effect, stat) {
  return !!effect && normalizeStat(effect.stat) === normalizeStat(stat);
}

/**
 * Der Clash-Wert einer Karte in einem Stat. Einzige Stelle, an der das berechnet wird.
 * @param activeFactions Liste in GROSSBUCHSTABEN (siehe getActiveFactions)
 */
export function computeStatValue({ card, stat, effect = null, apexBuffs = {}, activeFactions = [], crisis = null }) {
  if (!card) return 0;
  const key = normalizeStat(stat);
  let v = baseStat(card, key);

  const apexKey = Object.keys(apexBuffs || {}).find(k => normalizeStat(k) === key);
  if (apexKey) v += toInt(apexBuffs[apexKey].val);

  for (const fac of getCardFactions(card)) {
    if (activeFactions.includes(fac.toUpperCase())) {
      const buffs = getFactionBuffs(fac);
      const buffKey = Object.keys(buffs).find(k => normalizeStat(k) === key);
      if (buffKey) v += toInt(buffs[buffKey]);
    }
  }

  if (tacticAppliesTo(effect, key)) {
    v += Math.floor(v * (tacticPercent(effect, card) / 100));
  }

  if (crisisZeroesStat(crisis, key)) v = 0;
  return Math.floor(v * crisisMultiplier(crisis, key));
}
