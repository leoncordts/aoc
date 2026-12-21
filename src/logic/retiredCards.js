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

// Unlike deck slots, inventory copies are upgrade materials. Only merge a retired
// identity into its replacement. A deck may still contain a missing or higher level.
export function restoreInventory(saved, decks, restore) {
  const inventory = [];
  const strongest = new Map();
  const retired = [];
  function keep(card, allowCopy) {
    if (!card) return;
    const index = strongest.get(card.name);
    if (index === undefined || allowCopy) {
      if (index === undefined || (card.level || 1) > (inventory[index].level || 1)) {
        strongest.set(card.name, inventory.length);
      }
      inventory.push(card);
    } else if ((card.level || 1) > (inventory[index].level || 1)) {
      inventory[index] = { ...card, isNew: inventory[index].isNew };
    }
  }
  for (const card of saved) {
    if (!card) continue;
    if (RETIRED_CARD_IDS.has(String(card.id)) || RETIRED_CARD_NAMES.has(card.name)) {
      retired.push(restore(card));
    } else {
      keep(restore(card), true);
    }
  }
  for (const card of retired) keep(card, false);
  for (const deck of decks) {
    for (const item of [...(deck?.chars || []), ...(deck?.effs || [])]) {
      const card = restore(item);
      if (card) keep({ ...card, isNew: false }, false);
    }
  }
  return inventory;
}
