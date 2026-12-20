// src/logic/engine/clash.js
// Aktionen, Energiekosten und die Schadensformel eines Clashs.
import { normalizeStat } from './stats.js';

export const ACTIONS = {
  STD: 'std',         // Angriff
  ALLIN: 'allin',     // Angriff, teuer, mehr Schaden
  REST: 'erholen',    // Angreifer setzt aus
  BLOCK: 'block',     // Verteidigung, kostenlos
  COUNTER: 'konter',  // Verteidigung, teuer, kann zurückschlagen
};

export const EP = {
  START: 10,
  START_COOP: 20,
  MAX: 18,
  MAX_COOP: 25,
  REGEN: 2,            // pro Clash für beide Seiten
  COUNTER_REFUND: 6,   // Verteidiger bekommt den Konter zurück, wenn der Angreifer sich erholt
  TACTIC_RELOAD: 8,    // Spieler: Taktik-Stapel neu mischen
  AI_TACTIC_BUYBACK: 10,
};

const BASE_COST = { std: 2, allin: 8, konter: 6, block: 0, erholen: 0 };

/** Energiekosten der Aktion selbst (ohne Taktik-Karte). */
export function actionBaseCost(action, { sectorFaction = null } = {}) {
  if (action === ACTIONS.ALLIN && sectorFaction?.id === 'HEGEMONY') return 10;
  return BASE_COST[action] ?? 0;
}

/** Energiekosten der Taktik-Karte, falls sie auf diesen Stat wirkt (Sektor TECH: 1 billiger). */
export function tacticCost(effect, stat, { sectorFaction = null } = {}) {
  if (!effect || normalizeStat(effect.stat) !== normalizeStat(stat)) return 0;
  const cost = parseInt(effect.cost ?? 0, 10) || 0;
  return sectorFaction?.id === 'TECH' && cost > 0 ? Math.max(0, cost - 1) : cost;
}

/** Gesamtkosten einer Aktion mit optionaler Taktik-Karte. */
export function totalActionCost(action, effect, stat, opts = {}) {
  return actionBaseCost(action, opts) + tacticCost(effect, stat, opts);
}

/** Maximale Energie (Coop hat einen größeren Tank). */
export function epLimit({ isOnline = false, isCoop = false } = {}) {
  return isOnline && isCoop ? EP.MAX_COOP : EP.MAX;
}

/**
 * Schaden eines Clashs aus Sicht von Angreifer/Verteidiger.
 *
 *   Verteidiger erholt sich:   Angreifer macht Differenz ×2 (All-In ×3)
 *   Angreifer erholt sich:     Angreifer bekommt Rückstoß: (Verteidiger − Angreifer) ×1.5;
 *                              kontert der Verteidiger, bekommt er seine 6 Energie zurück
 *   Konter, Angreifer ≥ Vert.: Verteidiger bekommt Differenz ×1.5 (All-In ×4)
 *   Konter, Angreifer < Vert.: Angreifer bekommt Rückstoß ×2 (All-In ×5)
 *   Block,  Angreifer > Vert.: Verteidiger bekommt Differenz ×1.5 (All-In ×3)
 *   Block,  sonst:             kein Schaden
 *
 * @returns { dmgOnDef, dmgOnAtk, defenderEpRefund }
 */
export function resolveClashDamage({ atkVal, defVal, atkAction, defAction }) {
  const diff = Math.max(0, atkVal - defVal);
  const recoil = Math.max(0, defVal - atkVal);
  const allin = atkAction === ACTIONS.ALLIN;
  let dmgOnDef = 0, dmgOnAtk = 0, defenderEpRefund = 0;

  if (defAction === ACTIONS.REST) {
    if (atkAction === ACTIONS.COUNTER) defenderEpRefund = EP.COUNTER_REFUND; // kommt im Spiel nicht vor
    else dmgOnDef = Math.floor(diff * (allin ? 3.0 : 2.0));
  } else if (atkAction === ACTIONS.REST) {
    dmgOnAtk = Math.floor(recoil * 1.5);
    if (defAction === ACTIONS.COUNTER) defenderEpRefund = EP.COUNTER_REFUND;
  } else if (defAction === ACTIONS.COUNTER) {
    if (atkVal >= defVal) dmgOnDef = Math.floor(diff * (allin ? 4.0 : 1.5));
    else dmgOnAtk = Math.floor(recoil * (allin ? 5.0 : 2.0));
  } else if (defAction === ACTIONS.BLOCK) {
    if (atkVal > defVal) dmgOnDef = Math.floor(diff * (allin ? 3.0 : 1.5));
  }

  return { dmgOnDef, dmgOnAtk, defenderEpRefund };
}

/** Kann sich die Seite die Aktion leisten? Sonst fällt die KI auf die nächstbilligere zurück. */
export function affordableAttack(action, ep) {
  if (action === ACTIONS.ALLIN && ep < BASE_COST.allin) action = ACTIONS.STD;
  if (action === ACTIONS.STD && ep < BASE_COST.std) action = ACTIONS.REST;
  return action;
}

export function affordableDefense(action, ep) {
  return action === ACTIONS.COUNTER && ep < BASE_COST.konter ? ACTIONS.BLOCK : action;
}

/** Energie der KI nach dem Clash: Kosten abziehen, +2 Regeneration, gedeckelt. */
export function aiEpAfterClash(aEP, aiAction, aiEffect, limit = EP.MAX) {
  const cost = actionBaseCost(aiAction) + (aiEffect ? (parseInt(aiEffect.cost ?? 0, 10) || 0) : 0);
  return Math.max(0, Math.min(limit, aEP - cost + EP.REGEN));
}
