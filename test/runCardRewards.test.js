import test from 'node:test';
import assert from 'node:assert/strict';
import { upgradeExistingRunCard } from '../src/logic/runCardRewards.js';

test('a Shadow Broker reward upgrades the matching squad card without adding a copy', () => {
  const run = { runDeck: { chars: [{ id: 44, name: 'Legacy Agent', level: 2 }], effs: [] }, bank: [] };
  const result = upgradeExistingRunCard(run, { id: '44', name: 'Legacy Agent', level: 1 });

  assert.equal(result.upgraded, true);
  assert.equal(result.location, 'squad');
  assert.equal(result.card.level, 3);
  assert.equal(result.run.runDeck.chars.length, 1);
  assert.equal(run.runDeck.chars[0].level, 2);
});

test('a matching card in the vault upgrades there without a duplicate', () => {
  const run = { runDeck: { chars: [], effs: [] }, bank: [{ id: 12, name: 'Vault Legacy', level: 1 }] };
  const result = upgradeExistingRunCard(run, { id: 12, name: 'Vault Legacy', type: 'legacy' });

  assert.equal(result.location, 'vault');
  assert.equal(result.run.bank[0].level, 2);
  assert.equal(result.run.bank.length, 1);
});

test('a new Shadow Broker reward stays a level-one card for the existing placement choices', () => {
  const run = { runDeck: { chars: [], effs: [] }, bank: [] };
  const result = upgradeExistingRunCard(run, { id: 77, name: 'New Legacy', type: 'legacy' });

  assert.equal(result.upgraded, false);
  assert.equal(result.card.level, 1);
  assert.equal(result.run.bank.length, 0);
});
