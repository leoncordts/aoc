// Die frühere Satoshi-Basiskarte geht in der Moment-Karte auf.
export const RETIRED_CARD_IDS = new Map([['98', '303']]);
export const RETIRED_CARD_NAMES = new Map([['Satoshi Nakamoto', '303']]);

export function uniqueCards(cards) {
  const result = new Map();
  for (const card of cards.filter(Boolean)) {
    const key = String(card.id ?? card.name);
    const previous = result.get(key);
    if (!previous || (card.level || 1) > (previous.level || 1)) result.set(key, card);
  }
  return [...result.values()];
}
