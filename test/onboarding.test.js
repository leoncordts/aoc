import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getOnboardingState,
  isEstablishedPlayer,
  shouldStartPrologue,
  withOnboarding,
} from '../src/logic/onboarding.js';

test('fresh players start in the prologue', () => {
  const context = { metaStats: {}, avatarCard: null, allRuns: {}, stats: { wins: 0, losses: 0 } };
  assert.equal(shouldStartPrologue(context), true);
  assert.deepEqual(getOnboardingState(context.metaStats, context), { version: 2, status: 'new', step: 0 });
});

test('legacy progress never forces a prologue', () => {
  assert.equal(isEstablishedPlayer({ avatarCard: { id: 'avatar' } }), true);
  assert.equal(shouldStartPrologue({ metaStats: {}, allRuns: { solo: { sector: 1 } } }), false);
  assert.equal(shouldStartPrologue({ metaStats: {}, stats: { wins: 1, losses: 0 } }), false);
});

test('prologue progress is versioned and resumable', () => {
  const next = withOnboarding({}, { status: 'prologue', step: 2 });
  assert.deepEqual(next.onboarding, { version: 2, status: 'prologue', step: 2 });
  assert.equal(shouldStartPrologue({ metaStats: next }), true);
});
