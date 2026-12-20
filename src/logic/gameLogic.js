// src/logic/gameLogic.js
// KI-Entscheidungen und kleine Hilfsfunktionen. Die eigentlichen Regeln (Stats, Schaden, Kosten,
// Krisen) stehen in ./engine – hier wird nur entschieden, WAS die KI damit macht.
//
// Alle KI-Funktionen nehmen optional ein rng (siehe engine/rng.js), damit Simulationen
// reproduzierbar sind. Ohne Angabe wird Math.random benutzt.
import {
  getFactionBuffs, computeStatValue, normalizeStat, STAT_KEYS, ACTIONS,
  actionBaseCost, affordableAttack, affordableDefense, tacticAppliesTo, crisisZeroesStat,
} from './engine/index.js';

export { getFactionBuffs };

// ─────────────────────────────────────────────────────────────────────────────
// KI: VERTEIDIGUNG
// ─────────────────────────────────────────────────────────────────────────────

export function getAIDefenseAction({ aVal, pVal, aEP, difficulty = 1, pHP = 100, aHP = 100, aiMemory = { apexSeen: false }, rng = Math.random }) {
  if (aEP < 6) return 'block';
  if (difficulty >= 2 && pVal > aVal + 20) return 'block';

  // Level 4 Paranoia: Solange die Apex-Karte des Spielers fehlt, Energie für Konter sparen
  if (difficulty === 4 && !aiMemory.apexSeen && pVal < aVal + 10 && aEP < 12) return 'block';

  // Level 3+: Kontern, wenn der Rückstoß den Spieler sicher tötet
  if (difficulty >= 3 && aVal >= pVal && (aVal - pVal) * 1.5 >= pHP) return 'konter';

  // Level 4: Nicht kontern, wenn ein fehlgeschlagener Konter die KI selbst tötet
  if (difficulty === 4 && aVal < pVal && (pVal - aVal) * 2 >= aHP) return 'block';

  return aVal >= pVal - 10 && rng() > 0.4 ? 'konter' : 'block';
}

// ─────────────────────────────────────────────────────────────────────────────
// KI: ANGRIFF
// ─────────────────────────────────────────────────────────────────────────────

export function getAIAttackAction({ aEP, difficulty = 1, pEP = 10, pHP = 100, aHP = 100, maxAHP = 100, rng = Math.random }) {
  if (aEP < 2) return 'erholen';

  if (difficulty >= 3) {
    // Finisher: Spieler fast tot
    if (pHP <= 30 && aEP >= 8) {
      if (difficulty === 4) return 'allin';
      if (rng() > 0.3) return 'allin';
    }
    // Verzweiflung: KI fast tot
    if (aHP <= maxAHP * 0.25 && aEP >= 8) {
      if (difficulty === 4) return 'allin';
      if (rng() > 0.5) return 'allin';
    }
    if (pEP < 2 && aEP >= 8) return 'allin';
    if (aEP < 10) return 'std';
  }
  return aEP >= 8 && rng() > 0.5 ? 'allin' : 'std';
}

// ─────────────────────────────────────────────────────────────────────────────
// KI: KARTE + KATEGORIE WÄHLEN
// ─────────────────────────────────────────────────────────────────────────────

export function getAIBestMove(aHand, aEffHand, activeCrisis = null, difficulty = 1, aiMemory = { factions: [], apexSeen: false, highestGTI: 0 }, aEP = 10, lastAIAttackStat = null, aActiveFactions = [], pHP = 100, aHP = 100, maxAHP = 100, rng = Math.random) {
  // Grundwert + Level + Fraktionsbonus (ohne Apex/Taktik/Krise – die bewertet die KI separat)
  const statWithSynergy = (card, stat) => computeStatValue({ card, stat, activeFactions: aActiveFactions });

  // Level 4 "Architect Bait": Mit wenig Energie in die von der Krise gesperrte Kategorie locken
  if (difficulty === 4 && activeCrisis && aEP < 6 && rng() < 0.7) {
    const baitCat = activeCrisis.id === 'HYPERINFLATION' ? 'finance' : (activeCrisis.id === 'BLACKOUT' ? 'tech' : null);
    if (baitCat && baitCat !== lastAIAttackStat) {
      let lowest = 999, idx = 0;
      aHand.forEach((c, i) => {
        if (c && statWithSynergy(c, baitCat) < lowest) { lowest = statWithSynergy(c, baitCat); idx = i; }
      });
      return { cardIndex: idx, category: baitCat };
    }
  }

  let bestScore = -9999;
  let bestMove = { cardIndex: 0, category: 'tech' };

  aHand.forEach((card, cardIndex) => {
    if (!card) return;
    for (const cat of STAT_KEYS) {
      if (cat === lastAIAttackStat) continue;
      let score = statWithSynergy(card, cat);

      if (activeCrisis) {
        if ((activeCrisis.id === 'HYPERINFLATION' && cat === 'finance') || (activeCrisis.id === 'BLACKOUT' && cat === 'tech')) {
          score = -999;
        } else if (difficulty >= 3) {
          const boosted = (activeCrisis.id === 'NUCLEAR_WAR' && cat === 'arsenal') ||
                          (activeCrisis.id === 'ANARCHY' && cat === 'erosion') ||
                          (activeCrisis.id === 'NWO' && cat === 'kingmaking');
          if (boosted && score < 90) score -= 35; // verstärkte Kategorie nur mit wirklich starken Karten
        }
      }

      // Level 3+: Kategorien meiden, in denen die Fraktionen des Spielers Boni haben
      if (difficulty >= 3 && aiMemory?.factions?.length) {
        for (const playerFac of aiMemory.factions) {
          const buffs = getFactionBuffs(playerFac);
          if (Object.keys(buffs).some(x => normalizeStat(x) === cat)) score -= difficulty === 4 ? 25 : 10;
        }
      }

      // Level 4: defensiver, solange die Apex-Karte des Spielers noch nicht gesehen wurde
      if (difficulty === 4 && !aiMemory.apexSeen && aEP < 8) score -= 15;

      // Level 3+: Kurz vor Spielende zählt rohe Stärke mehr
      if (difficulty >= 3 && (aHP <= maxAHP * 0.25 || pHP <= 30)) {
        score = Math.floor(score * (difficulty === 4 ? 1.8 : 1.3));
      }

      // Taktik-Karte einplanen (Hinweis: liest tactic.buff/synBuff, die es im Sheet nicht gibt → bisher immer 0)
      let tacticBonus = 0;
      const tactic = aEffHand?.[0];
      if (difficulty >= 3 && tactic && normalizeStat(tactic.stat) === cat && aEP >= tactic.cost + 2) {
        tacticBonus += parseInt(tactic.buff || 0, 10) || 0;
        const synList = Array.isArray(tactic.syn) ? tactic.syn : [tactic.syn];
        if (synList.some(n => n && (card.name || '').includes(n))) tacticBonus += parseInt(tactic.synBuff || 0, 10) || 0;
      }

      if (score + tacticBonus > bestScore) {
        bestScore = score + tacticBonus;
        bestMove = { cardIndex, category: cat };
      }
    }
  });

  // Level 3+ "Anti-Derp": Wenn alles schlecht aussieht, einfach den höchsten Wert nehmen
  if (difficulty >= 3 && bestScore < 60 && bestScore > -50) {
    let max = -1;
    aHand.forEach((c, idx) => {
      if (!c) return;
      for (const cat of STAT_KEYS) {
        if (cat === lastAIAttackStat) continue;
        const v = statWithSynergy(c, cat);
        if (v > max) { max = v; bestMove = { cardIndex: idx, category: cat }; }
      }
    });
  }

  return bestMove;
}

/** Wahrscheinlichkeit, dass die KI ihre passende Taktik-Karte einsetzt. */
export function aiTacticChance(difficulty) {
  return difficulty === 1 ? 0.2 : difficulty === 2 ? 0.4 : difficulty === 3 ? 0.7 : 0.9;
}

/**
 * Komplette KI-Antwort auf einen Zug im Solo-Spiel: welche Aktion, und ob sie ihre Taktik-Karte spielt.
 * aiDefends = true → Spieler greift an, KI verteidigt (block/konter); sonst greift die KI an.
 * Die Werte, die die KI "sieht", sind Grundwert + Level + Fraktion (ohne Apex, Taktik, Krise).
 */
export function decideAIAction({
  aiDefends, stat, aiCard, playerCard, aiTactic = null,
  aEP, pEP, pHP, aHP, maxAHP, difficulty, aiMemory,
  activeCrisis = null, aActiveFactions = [], pActiveFactions = [],
  rng = Math.random,
}) {
  let action;
  if (aiDefends) {
    const aVal = computeStatValue({ card: aiCard, stat, activeFactions: aActiveFactions });
    const pVal = computeStatValue({ card: playerCard, stat, activeFactions: pActiveFactions });
    action = getAIDefenseAction({ aVal, pVal, aEP, difficulty, pHP, aHP, aiMemory, rng });
  } else if (difficulty === 4 && activeCrisis && aEP < 6 && crisisZeroesStat(activeCrisis, stat)) {
    action = ACTIONS.REST; // "Architect Bait": Köder-Kategorie, KI erholt sich
  } else {
    action = getAIAttackAction({ aEP, difficulty, pEP, pHP, aHP, maxAHP, rng });
  }
  action = aiDefends ? affordableDefense(action, aEP) : affordableAttack(action, aEP);

  let tactic = null;
  if (aiTactic && action !== ACTIONS.REST && tacticAppliesTo(aiTactic, stat) && aEP >= aiTactic.cost + actionBaseCost(action)) {
    if (rng() <= aiTacticChance(difficulty)) tactic = aiTactic;
  }
  return { action, tactic };
}

// ─────────────────────────────────────────────────────────────────────────────
// SONSTIGES
// ─────────────────────────────────────────────────────────────────────────────

const NEWS_DATA = {
  win: [
    { text: 'WELTWIRTSCHAFT STABILISIERT: Experten warnen: "Nur temporär, totale Pleite folgt."' },
    { text: 'ALGORITHMEN GEZÄHMT: Neuer globaler Standard verbietet KI-Sarkasmus offiziell.' },
    { text: 'KARTENHAUS STEHT NOCH: Erosion gestoppt, Umweltkrise auf 2035 vertagt.' },
  ],
  lose: [
    { text: 'MARKTKOLLAPS: Finanzmacht-Stat explodiert, Brot kostet jetzt 1 Mio. Energie.' },
    { text: 'NETZABSTURZ: KI übernimmt Kontrolle, Menschen müssen wieder draußen spielen.' },
  ],
};

export function getSarcasticNews(isWin, rng = Math.random) {
  const pool = isWin ? NEWS_DATA.win : NEWS_DATA.lose;
  return pool[Math.floor(rng() * pool.length)];
}

export function getSellValue(card) {
  if (!card) return 0;
  if (card.type === 'effect') {
    if (card.cost >= 3) return 100;
    if (card.cost === 2) return 50;
    return 25;
  }
  if (card.type === 'apex' || card.type === 'legacy') return 200;
  const gti = card.gti || 0;
  if (gti >= 96) return 200;
  if (gti >= 90) return 100;
  if (gti >= 80) return 50;
  return 25;
}
