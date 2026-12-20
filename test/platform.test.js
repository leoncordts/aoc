import test from 'node:test';
import assert from 'node:assert/strict';

import { getSmartImageName } from '../src/logic/imageNames.js';
import { isClientMessageAllowed, stampNetworkMessage, validateNetworkMessage } from '../src/logic/networkProtocol.js';
import { createSeededRandom, seededShuffle } from '../src/logic/random.js';
import {
  advanceRoguelikeRun,
  createRoguelikeRun,
  getDailyRunIdentity,
  getRogueEnemyHP,
  getRogueLevel,
  getRunMaxHP,
} from '../src/logic/roguelikeEngine.js';
import { migrateAllRuns, safeParseJSON, SAVE_SCHEMA_VERSION } from '../src/logic/saveSchema.js';

test('seeded random streams and shuffles are reproducible', () => {
  const first = createSeededRandom(42, 'draft');
  const second = createSeededRandom(42, 'draft');
  assert.deepEqual([first(), first(), first()], [second(), second(), second()]);
  assert.deepEqual(seededShuffle([1, 2, 3, 4], 42, 'deck'), seededShuffle([1, 2, 3, 4], 42, 'deck'));
});

test('run creation and sector advancement preserve a deterministic seed', () => {
  const run = createRoguelikeRun({ chars: [{ name: 'A' }], effs: [], maxHP: 500, seed: 123 });
  const result = advanceRoguelikeRun({ ...run, sector: 1, node: 7, currentHP: 300 });
  assert.equal(result.sectorAdvanced, true);
  assert.equal(result.run.sector, 2);
  assert.equal(result.run.node, 1);
  assert.equal(result.run.currentHP, 400);
  assert.equal(result.run.seed, 123);
});

test('rogue level curve exposes stable thresholds', () => {
  assert.deepEqual(getRogueLevel(0), { level: 1, xp: 0, currentFloor: 0, nextFloor: 100, progress: 0 });
  assert.equal(getRogueLevel(400).level, 3);
});

test('daily breach identity is identical for the same UTC day', () => {
  const first = getDailyRunIdentity(new Date('2026-10-20T00:01:00Z'));
  const second = getDailyRunIdentity(new Date('2026-10-20T23:59:00Z'));
  assert.deepEqual(first, second);
  assert.equal(first.day, '2026-10-20');
});

test('roguelike HP curves and co-op scaling are canonical', () => {
  assert.deepEqual(
    [1, 2, 3, 4, 5].map(sector => getRogueEnemyHP({ sector, nodeType: 'standard' })),
    [100, 115, 130, 145, 160],
  );
  assert.deepEqual(
    [1, 2, 3, 4, 5].map(sector => getRogueEnemyHP({ sector, nodeType: 'elite' })),
    [140, 165, 190, 220, 250],
  );
  assert.deepEqual(
    [1, 2, 3, 4, 5].map(sector => getRogueEnemyHP({ sector, nodeType: 'boss' })),
    [190, 230, 280, 340, 410],
  );
  assert.equal(getRogueEnemyHP({ sector: 1, players: 2 }), 180);
  assert.equal(getRogueEnemyHP({ sector: 1, players: 3 }), 260);
  assert.equal(getRunMaxHP({ players: 3 }), 1500);
  assert.equal(getRunMaxHP({ players: 3, failsafeUnlocked: true }), 1575);
});

test('save migration rejects pre-V3 runs and normalizes V3 data', () => {
  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    assert.deepEqual(safeParseJSON('{broken', { fallback: true }), { fallback: true });
  } finally {
    console.warn = originalWarn;
  }
  assert.deepEqual(migrateAllRuns({ solo: { schemaVersion: 2, currentHP: 250, maxHP: 500 } }), { solo: null });
  const migrated = migrateAllRuns({ solo: { schemaVersion: 3, currentHP: 250, maxHP: 500, seed: 0.5, runDeck: {} } });
  assert.equal(migrated.solo.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.deepEqual(migrated.solo.runDeck, { chars: [], effs: [] });
});

test('network protocol rejects malformed and oversized messages', () => {
  assert.equal(validateNetworkMessage({ nope: true }), null);
  assert.equal(validateNetworkMessage({ type: 'chat message' }), null);
  assert.equal(validateNetworkMessage({ type: 'SYNC', blob: 'x'.repeat(300_000) }), null);
  assert.equal(validateNetworkMessage({ type: 'READY' }).type, 'READY');
  const chat = validateNetworkMessage(stampNetworkMessage({ type: 'CHAT_MESSAGE', payload: { text: `ok\u0000${'x'.repeat(600)}` } }));
  assert.equal(chat.payload.text.length, 500);
  assert.equal(isClientMessageAllowed({ type: 'DECK_SYNC' }), true);
  assert.equal(isClientMessageAllowed({ type: 'SYNC_RUN_STATE' }), false);
  assert.equal(isClientMessageAllowed({ type: 'COOP_AI_DAMAGE' }), false);
  assert.equal(validateNetworkMessage({ type: 'ACTION', action: 'allin', category: 'tech', cardId: 1, tacticId: null }).type, 'ACTION');
  assert.equal(validateNetworkMessage({ type: 'ACTION', action: 'allin', category: 'finance', cardId: 1 }), null);
  assert.equal(validateNetworkMessage({ type: 'ACTION', action: 'allin', category: 'tech', card: { name: 'A' }, cardId: 1 }), null);
  assert.equal(validateNetworkMessage({ type: 'ACTION', action: 'instant-win', category: 'tech', cardId: 1 }), null);
  assert.equal(validateNetworkMessage({ type: 'RECOVERY', energy: 10, epoch: 1, nextEpoch: 2 }).type, 'RECOVERY');
  assert.equal(validateNetworkMessage({ type: 'RECOVERY', energy: 11, epoch: 1, nextEpoch: 2 }), null);
  assert.equal(isClientMessageAllowed({ type: 'RECOVERY' }), true);
  assert.equal(validateNetworkMessage({ type: 'EP_SPENT', amount: Number.POSITIVE_INFINITY }), null);
});

test('German names map to their actual asset spelling', () => {
  assert.equal(getSmartImageName('Friedrich der Große'), 'grosse');
  assert.equal(getSmartImageName('Hermann Göring'), 'goering');
});
