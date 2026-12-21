import assert from 'node:assert/strict';
import test from 'node:test';

import { findPendingEncounterNodeId } from '../src/logic/roguelikeMapNavigation.js';

const column = [
  { id: '6-2-1', step: 2, type: 'standard', target: 'Firewall' },
  { id: '6-2-2', step: 2, type: 'safehouse', target: 'System Backup' },
];

test('interrupted encounters retain the exact matching map node', () => {
  assert.equal(findPendingEncounterNodeId(column, {
    id: '6-2-2', step: 2, type: 'safehouse', target: 'System Backup',
  }), '6-2-2');
});

test('stale node IDs recover by node identity after a map regeneration', () => {
  assert.equal(findPendingEncounterNodeId(column, {
    id: 'legacy-id', step: 2, type: 'safehouse', target: 'System Backup',
  }), '6-2-2');
});

test('legacy nodes without a stable target recover when their type is unique', () => {
  assert.equal(findPendingEncounterNodeId(column, {
    id: 'legacy-id', step: 2, type: 'safehouse',
  }), '6-2-2');
});

test('a stale encounter from another step is not attached to this map column', () => {
  assert.equal(findPendingEncounterNodeId(column, {
    id: '5-7-1', step: 7, type: 'boss', target: '[BOSS] Tower',
  }), null);
});
