import test from 'node:test';
import assert from 'node:assert/strict';
import { getInitialRunSelection, getRunCheckpoint, restoreRunSelection } from '../src/logic/runJourney.js';
import { advanceRoguelikeRun, createRoguelikeRun } from '../src/logic/roguelikeEngine.js';

test('checkpoints prioritize an unclaimed reward and preserve interrupted encounters', () => {
  assert.equal(getRunCheckpoint(null), 'none');
  assert.equal(getRunCheckpoint({}), 'map');
  assert.equal(getRunCheckpoint({ pendingEncounter: { id: '1' } }), 'encounter');
  assert.equal(getRunCheckpoint({ pendingEvent: { id: '2' } }), 'event');
  assert.equal(getRunCheckpoint({ pendingReward: { stage: 'draft' }, pendingEncounter: {} }), 'reward');
});

test('a saved setup restores partial choices and excludes unavailable cards', () => {
  const inventory = [{ name: 'A', gti: 70 }, { name: 'B', gti: 75 }, { name: 'T', type: 'effect' }];
  assert.deepEqual(restoreRunSelection(inventory, { chars: ['A', 'A', 'B', 'missing'], effs: ['T'] }, { name: 'B' }), {
    chars: [inventory[0]], effs: [inventory[2]],
  });
  assert.deepEqual(getInitialRunSelection(inventory, [{ chars: ['A'], effs: ['T'] }]), { chars: [], effs: [] });
});

test('the final node completes the run or explicitly starts the next endless sector', () => {
  const run = { ...createRoguelikeRun({ chars: [], effs: [], seed: 1 }), sector: 5, node: 7, currentHP: 300 };
  assert.equal(advanceRoguelikeRun(run).completed, true);
  const endless = advanceRoguelikeRun(run, { continueEndless: true });
  assert.equal(endless.run.endless, true);
  assert.equal(endless.run.sector, 6);
  assert.equal(endless.run.node, 1);
  assert.equal(advanceRoguelikeRun({ ...endless.run, node: 7 }).run.sector, 7);
});
