// src/logic/engine/crisis.js
// Krisen: Nach jedem Clash steigt das Krisen-Risiko. Ein Wurf darunter löst eine zufällige Krise aus,
// die einige Runden lang einen Stat ausschaltet oder verstärkt.

export const CRISIS_EVENTS = [
  { id: 'HYPERINFLATION', name: 'HYPERINFLATION',          desc: 'Finanzmacht fällt auf 0.' },
  { id: 'BLACKOUT',       name: 'GLOBALER BLACKOUT',       desc: 'Tech-Hebel fällt auf 0.' },
  { id: 'NUCLEAR_WAR',    name: 'NUKLEARER SCHLAGABTAUSCH', desc: 'Arsenal verursacht 1.5x Schaden.' },
  { id: 'ANARCHY',        name: 'GLOBALE ANARCHIE',        desc: 'Erosion verursacht 1.5x Schaden.' },
  { id: 'NWO',            name: 'NEUE WELTORDNUNG',        desc: 'Schattenmacht verursacht 1.5x Schaden.' },
];

/** Welcher Stat wird von welcher Krise wie verändert. */
export const CRISIS_EFFECTS = {
  HYPERINFLATION: { stat: 'finance',    zero: true },
  BLACKOUT:       { stat: 'tech',       zero: true },
  NUCLEAR_WAR:    { stat: 'arsenal',    mult: 1.5 },
  ANARCHY:        { stat: 'erosion',    mult: 1.5 },
  NWO:            { stat: 'kingmaking', mult: 1.5 },
};

export const CRISIS_DURATION = 6;              // Runden
export const CRISIS_DURATION_WITH_ANCHOR = 5;  // Ghost-Modul "crisis_anchor"

/** Risiko-Zuwachs pro Clash: 5 % vor der ersten Krise, dann 10 %, danach 20 %. */
export function crisisRiskIncrement(crisisLevel) {
  if (crisisLevel === 0) return 5;
  if (crisisLevel === 1) return 10;
  return 20;
}

/** true, wenn die Krise den Stat auf 0 setzt (dann ist er auch für die KI tabu). */
export function crisisZeroesStat(crisis, stat) {
  const e = crisis && CRISIS_EFFECTS[crisis.id];
  return !!(e && e.zero && e.stat === stat);
}

/** Multiplikator der Krise für diesen Stat (1 = keine Wirkung). */
export function crisisMultiplier(crisis, stat) {
  const e = crisis && CRISIS_EFFECTS[crisis.id];
  return e && e.mult && e.stat === stat ? e.mult : 1;
}

/**
 * Krisen-Zustand nach einem Clash weiterschalten.
 * @param state   { activeCrisis, crisisRisk, crisisLevel }
 * @param opts    { roll (0–100), eventIndex, hasAnchor } – roll/eventIndex kommen online vom Host,
 *                sonst aus rng.
 * @returns neuer Zustand + started (die neu ausgelöste Krise oder null)
 */
export function advanceCrisis(state, { roll, eventIndex, hasAnchor = false, rng = Math.random } = {}) {
  const { activeCrisis, crisisRisk, crisisLevel } = state;
  const increment = crisisRiskIncrement(crisisLevel);

  if (activeCrisis) {
    const turnsLeft = activeCrisis.turnsLeft - 1;
    return {
      activeCrisis: turnsLeft <= 0 ? null : { ...activeCrisis, turnsLeft },
      crisisRisk: Math.min(100, crisisRisk + increment),
      crisisLevel,
      started: null,
    };
  }

  const r = roll ?? rng() * 100;
  if (r < crisisRisk) {
    const idx = eventIndex ?? Math.floor(rng() * CRISIS_EVENTS.length);
    const maxTurns = hasAnchor ? CRISIS_DURATION_WITH_ANCHOR : CRISIS_DURATION;
    const crisis = { ...CRISIS_EVENTS[idx], turnsLeft: maxTurns, maxTurns };
    return { activeCrisis: crisis, crisisRisk: 0, crisisLevel: crisisLevel + 1, started: crisis };
  }

  return { activeCrisis: null, crisisRisk: Math.min(100, crisisRisk + increment), crisisLevel, started: null };
}
