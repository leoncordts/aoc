import assert from 'node:assert/strict';
import test from 'node:test';

import { getRoguelikeCardSlotType, moveRoguelikeCard } from '../src/logic/roguelikeDeckMovement.js';

const agent = name => ({ name, type: 'character' });
const tactic = name => ({ name, type: 'effect', energyCost: 1 });

test('moves an agent from the run hand into an empty vault slot', () => {
  const result = moveRoguelikeCard({
    runDeck: { chars: [agent('Avatar'), agent('Jack')], effs: [tactic('Bribe')] },
    bank: [],
    source: { loc: 'deck', type: 'chars', idx: 1 },
    target: { loc: 'bank', type: 'chars', idx: 0 },
    vaultSize: 2,
  });

  assert.equal(result.ok, true);
  assert.deepEqual(result.runDeck.chars.map(card => card.name), ['Avatar']);
  assert.deepEqual(result.bank.map(card => card.name), ['Jack']);
});

test('moves a tactic from the vault back into an empty tactic slot', () => {
  const result = moveRoguelikeCard({
    runDeck: { chars: [agent('Avatar')], effs: [tactic('Threat') ] },
    bank: [tactic('Bribe')],
    source: { loc: 'bank', type: 'effs', idx: 0 },
    target: { loc: 'deck', type: 'effs', idx: 1 },
    vaultSize: 2,
  });

  assert.equal(result.ok, true);
  assert.deepEqual(result.runDeck.effs.map(card => card.name), ['Threat', 'Bribe']);
  assert.deepEqual(result.bank, []);
});

test('reorders cards within a hand row by swapping occupied slots', () => {
  const result = moveRoguelikeCard({
    runDeck: { chars: [agent('Avatar'), agent('Jack'), agent('Charles')], effs: [] },
    bank: [],
    source: { loc: 'deck', type: 'chars', idx: 1 },
    target: { loc: 'deck', type: 'chars', idx: 2 },
  });

  assert.equal(result.ok, true);
  assert.deepEqual(result.runDeck.chars.map(card => card.name), ['Avatar', 'Charles', 'Jack']);
});

test('moves within the same row into an empty trailing slot', () => {
  const result = moveRoguelikeCard({
    runDeck: { chars: [agent('Avatar'), agent('Jack'), agent('Charles')], effs: [] },
    bank: [],
    source: { loc: 'deck', type: 'chars', idx: 1 },
    target: { loc: 'deck', type: 'chars', idx: 5 },
  });

  assert.equal(result.ok, true);
  assert.deepEqual(result.runDeck.chars.map(card => card.name), ['Avatar', 'Charles', 'Jack']);
});

test('swaps compatible hand and vault cards', () => {
  const result = moveRoguelikeCard({
    runDeck: { chars: [agent('Avatar'), agent('Jack')], effs: [] },
    bank: [agent('Charles')],
    source: { loc: 'deck', type: 'chars', idx: 1 },
    target: { loc: 'bank', type: 'chars', idx: 0 },
    vaultSize: 2,
  });

  assert.equal(result.ok, true);
  assert.equal(result.runDeck.chars[1].name, 'Charles');
  assert.equal(result.bank[0].name, 'Jack');
});

test('rejects moving an agent into a tactic slot and keeps the deck unchanged', () => {
  const runDeck = { chars: [agent('Avatar'), agent('Jack')], effs: [tactic('Bribe')] };
  const result = moveRoguelikeCard({
    runDeck,
    bank: [],
    source: { loc: 'deck', type: 'chars', idx: 1 },
    target: { loc: 'deck', type: 'effs', idx: 0 },
  });

  assert.equal(result.ok, false);
  assert.equal(result.reason, 'target-type-mismatch');
  assert.deepEqual(runDeck.chars.map(card => card.name), ['Avatar', 'Jack']);
});

test('locked avatar slots and out-of-capacity vault slots reject drops', () => {
  const runDeck = { chars: [agent('Avatar'), agent('Jack')], effs: [] };
  const lockedTarget = moveRoguelikeCard({
    runDeck,
    source: { loc: 'deck', type: 'chars', idx: 1 },
    target: { loc: 'deck', type: 'chars', idx: 0, locked: true },
  });
  const vaultOverflow = moveRoguelikeCard({
    runDeck,
    source: { loc: 'deck', type: 'chars', idx: 1 },
    target: { loc: 'bank', type: 'chars', idx: 2 },
    vaultSize: 2,
  });

  assert.equal(lockedTarget.ok, false);
  assert.equal(vaultOverflow.ok, false);
  assert.equal(vaultOverflow.reason, 'vault-full');
});

test('vault drops cannot skip the first open slot', () => {
  const result = moveRoguelikeCard({
    runDeck: { chars: [agent('Avatar'), agent('Jack')], effs: [] },
    bank: [],
    source: { loc: 'deck', type: 'chars', idx: 1 },
    target: { loc: 'bank', type: 'chars', idx: 1 },
    vaultSize: 2,
  });

  assert.equal(result.ok, false);
  assert.equal(result.reason, 'vault-gap');
});

test('recognizes tactics by all supported card markers', () => {
  assert.equal(getRoguelikeCardSlotType({ type: 'effect' }), 'effs');
  assert.equal(getRoguelikeCardSlotType({ bonus: 3 }), 'effs');
  assert.equal(getRoguelikeCardSlotType({ energyCost: 1 }), 'effs');
});
