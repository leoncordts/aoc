const getCardKey = card => {
  if (card?.id !== undefined && card?.id !== null && String(card.id).trim() !== '') return `id:${String(card.id)}`;
  const name = String(card?.name || '').trim().toLowerCase();
  return name ? `name:${name}` : '';
};

const isTactic = card => card?.type === 'effect' || card?.buff !== undefined;

/** Upgrade a matching card already in the run deck or vault instead of adding a duplicate. */
export function upgradeExistingRunCard(run, rewardCard) {
  if (!run || !rewardCard) return { run, upgraded: false, location: null, card: rewardCard };

  const nextRun = {
    ...run,
    runDeck: {
      chars: [...(run.runDeck?.chars || [])],
      effs: [...(run.runDeck?.effs || [])],
    },
    bank: [...(run.bank || [])],
  };
  const key = getCardKey(rewardCard);
  if (!key) return { run: nextRun, upgraded: false, location: null, card: { ...rewardCard, level: 1 } };

  const deckKey = isTactic(rewardCard) ? 'effs' : 'chars';
  const deck = nextRun.runDeck[deckKey];
  const deckIndex = deck.findIndex(card => getCardKey(card) === key);
  if (deckIndex >= 0) {
    const existing = deck[deckIndex];
    const card = { ...existing, level: Math.max(1, Number(existing.level) || 1) + 1 };
    deck[deckIndex] = card;
    return { run: nextRun, upgraded: true, location: 'squad', card };
  }

  const bankIndex = nextRun.bank.findIndex(card => getCardKey(card) === key);
  if (bankIndex >= 0) {
    const existing = nextRun.bank[bankIndex];
    const card = { ...existing, level: Math.max(1, Number(existing.level) || 1) + 1 };
    nextRun.bank[bankIndex] = card;
    return { run: nextRun, upgraded: true, location: 'vault', card };
  }

  return { run: nextRun, upgraded: false, location: null, card: { ...rewardCard, level: 1 } };
}
