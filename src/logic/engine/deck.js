// src/logic/engine/deck.js
// Hand, Nachziehstapel und Taktik-Stapel.
import { shuffle } from './rng.js';

export const HAND_SIZE = 3;
export const TACTIC_HAND_SIZE = 1;

/** Teilt einen (bereits gemischten) Stapel in Hand + Rest. */
export function deal(cards, handSize) {
  const list = Array.isArray(cards) ? cards : [];
  return { hand: list.slice(0, handSize), deck: list.slice(handSize) };
}

/**
 * Spielt die Karte an handIndex aus und füllt die Hand wieder auf HAND_SIZE auf.
 * Ist der Stapel leer, kommen alle Karten aus pool zurück, die nicht gerade auf der Hand sind
 * (gemischt, außer shuffleRecycled = false – online, damit alle Clients denselben Stapel haben).
 *
 * @returns { hand, deck, drawnAt } – drawnAt ist der Index der ersten neu gezogenen Karte (fürs Aufblitzen)
 */
export function playAndRefill({ hand, deck, handIndex, pool, handSize = HAND_SIZE, shuffleRecycled = true, rng = Math.random }) {
  const nextHand = [...hand];
  if (handIndex !== -1 && handIndex != null) nextHand.splice(handIndex, 1);

  let nextDeck = [...deck];
  if (nextDeck.length === 0) {
    const recycled = (pool || []).filter(c => !nextHand.some(h => h && h.name === c.name));
    nextDeck = shuffleRecycled ? shuffle(recycled, rng) : recycled;
  }

  let drawnAt = null;
  while (nextDeck.length > 0 && nextHand.length < handSize) {
    nextHand.push(nextDeck[0]);
    nextDeck = nextDeck.slice(1);
    if (drawnAt === null) drawnAt = nextHand.length - 1;
  }
  return { hand: nextHand, deck: nextDeck, drawnAt };
}

/**
 * Taktik-Karte nach Benutzung verbrauchen. Ist die Hand danach leer, wird die nächste gezogen.
 * @returns { effHand, effDeck, consumed }
 */
export function consumeTactic(effHand, effDeck, tacticName) {
  const idx = effHand.findIndex(e => e && e.name === tacticName);
  if (idx === -1) return { effHand, effDeck, consumed: false };
  const nextHand = [...effHand];
  nextHand.splice(idx, 1);
  let nextDeck = effDeck;
  if (nextHand.length === 0 && effDeck.length > 0) {
    nextHand.push(effDeck[0]);
    nextDeck = effDeck.slice(1);
  }
  return { effHand: nextHand, effDeck: nextDeck, consumed: true };
}
