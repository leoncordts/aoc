// src/logic/engine/factions.js
// Fraktions-Boni. Eine Fraktion ist "aktiv", wenn mindestens 3 Charaktere im Deck zu ihr gehören;
// dann bekommen alle Karten dieser Fraktion die Boni unten.

export const FACTION_MIN_CARDS = 3;

export const FACTION_BUFFS = {
  'hegemony':               { legitimacy: 20, arsenal: 15 },
  'tech cartel':            { tech: 20, system: 15 },
  'finance elite':          { finance: 20, kingmaking: 15 },
  'narrative matrix':       { manipulation: 20, legitimacy: 15 },
  'fanatics':               { erosion: 20, manipulation: 15 },
  'shadow power':           { arsenal: 20, erosion: 15 },
  'intelligence syndicate': { system: 20, tech: 15 },
  'bureaucracy apparatus':  { kingmaking: 20, finance: 15 },
  'energy oligarchs':       { finance: 20, tech: 15 },
  'megaminds':              { tech: 20, system: 15 },
};

// Unbekannte Fraktionen (Tippfehler im Sheet) bekommen diesen Bonus – updateCards.js warnt davor.
const FALLBACK_BUFFS = { tech: 10, system: 10 };

/** Boni einer Fraktion, Groß-/Kleinschreibung egal. */
export function getFactionBuffs(faction) {
  if (!faction) return {};
  return FACTION_BUFFS[String(faction).trim().toLowerCase()] || FALLBACK_BUFFS;
}

/** Fraktionen einer Karte als Liste (im Sheet kann "A, B" stehen). */
export function getCardFactions(card) {
  const f = card?.faction;
  if (!f) return [];
  const list = Array.isArray(f) ? f : String(f).split(',');
  return list.map(s => String(s).trim()).filter(Boolean);
}

/** Aktive Fraktionen eines Decks, in GROSSBUCHSTABEN (so speichert sie das Spiel). */
export function getActiveFactions(deck, minCards = FACTION_MIN_CARDS) {
  const counts = {};
  for (const c of deck || []) {
    if (!c || c.type === 'effect') continue;
    for (const f of getCardFactions(c)) {
      const key = f.toUpperCase();
      counts[key] = (counts[key] || 0) + 1;
    }
  }
  return Object.keys(counts).filter(f => counts[f] >= minCards);
}
