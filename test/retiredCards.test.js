import test from 'node:test';
import assert from 'node:assert/strict';
import { RETIRED_CARD_IDS, RETIRED_CARD_NAMES, uniqueCards } from '../src/logic/retiredCards.js';

test('the retired Satoshi base card resolves to the 2009 Apex moment', () => {
  assert.equal(RETIRED_CARD_IDS.get('98'), '303');
  assert.equal(RETIRED_CARD_NAMES.get('Satoshi Nakamoto'), '303');
});

test('inventory and deck migration keep one card and preserve its highest level', () => {
  const cards = uniqueCards([
    { id: 303, name: 'Satoshi Nakamoto ’09', level: 1 },
    { id: 303, name: 'Satoshi Nakamoto ’09', level: 4, sp: 2 },
  ]);
  assert.equal(cards.length, 1);
  assert.equal(cards[0].level, 4);
});
