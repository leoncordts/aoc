export function getRoguelikeCardSlotType(card) {
  return card && (
    card.type === 'effect'
    || card.buff !== undefined
    || card.bonus !== undefined
    || card.energyCost !== undefined
  ) ? 'effs' : 'chars';
}

const validIndex = index => Number.isInteger(index) && index >= 0;

/** Moves a run card between hand and vault, or reorders it inside its current row. */
export function moveRoguelikeCard({ runDeck, bank = [], source, target, vaultSize = 2 }) {
  if (!source || !target || source.locked || target.locked) return { ok: false, reason: 'locked' };
  if (!['deck', 'bank'].includes(source.loc) || !['deck', 'bank'].includes(target.loc)) {
    return { ok: false, reason: 'invalid-location' };
  }
  if (!validIndex(source.idx) || !validIndex(target.idx)) return { ok: false, reason: 'invalid-index' };
  if (source.loc === 'deck' && !['chars', 'effs'].includes(source.type)) return { ok: false, reason: 'invalid-type' };
  if (target.loc === 'deck' && !['chars', 'effs'].includes(target.type)) return { ok: false, reason: 'invalid-type' };
  if (target.loc === 'bank' && target.idx >= vaultSize) return { ok: false, reason: 'vault-full' };

  const nextDeck = {
    chars: [...(runDeck?.chars || [])].filter(Boolean),
    effs: [...(runDeck?.effs || [])].filter(Boolean),
  };
  const nextBank = [...bank].filter(Boolean);
  const collectionFor = (loc, type) => loc === 'bank' ? nextBank : nextDeck[type];
  const sourceCollection = collectionFor(source.loc, source.type);
  const targetCollection = collectionFor(target.loc, target.type);
  const sourceCard = sourceCollection[source.idx];
  if (!sourceCard) return { ok: false, reason: 'empty-source' };

  const sourceType = getRoguelikeCardSlotType(sourceCard);
  if (source.loc === 'deck' && source.type !== sourceType) return { ok: false, reason: 'source-type-mismatch' };
  if (target.loc === 'deck' && target.type !== sourceType) return { ok: false, reason: 'target-type-mismatch' };
  if (target.loc === 'bank' && target.idx > nextBank.length) return { ok: false, reason: 'vault-gap' };

  const targetCard = targetCollection[target.idx] || null;
  if (target.loc === 'bank' && targetCard && getRoguelikeCardSlotType(targetCard) !== sourceType) {
    return { ok: false, reason: 'target-type-mismatch' };
  }
  if (source.loc === target.loc && (source.loc === 'bank' || source.type === target.type) && source.idx === target.idx) {
    return { ok: false, reason: 'same-slot' };
  }

  const sameCollection = sourceCollection === targetCollection;
  if (sameCollection && targetCard) {
    sourceCollection[source.idx] = targetCard;
    sourceCollection[target.idx] = sourceCard;
  } else {
    sourceCollection.splice(source.idx, 1);
    if (targetCard) {
      targetCollection.splice(target.idx, 1, sourceCard);
      sourceCollection.splice(Math.min(source.idx, sourceCollection.length), 0, targetCard);
    } else {
      targetCollection.splice(Math.min(target.idx, targetCollection.length), 0, sourceCard);
    }
  }

  return {
    ok: true,
    runDeck: nextDeck,
    bank: nextBank,
    sourceCard,
    targetCard,
  };
}
