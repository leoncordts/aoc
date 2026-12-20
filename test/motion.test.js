import assert from 'node:assert/strict';
import test from 'node:test';
import { getNavigationMotion, prefersReducedMotion, runUiTransition } from '../src/logic/motion.js';

test('navigation motion distinguishes forward, back-to-home and replacement', () => {
  assert.deepEqual(
    getNavigationMotion({ area: 'home', screen: 'main' }, { area: 'arsenal', screen: 'hub' }),
    { direction: 'fade', kind: 'context' },
  );
  assert.deepEqual(
    getNavigationMotion({ area: 'arsenal', screen: 'hub' }, { area: 'home', screen: 'main' }),
    { direction: 'back', kind: 'context' },
  );
  assert.deepEqual(
    getNavigationMotion({ area: 'play', screen: 'hub' }, { area: 'play', screen: 'solo-setup' }, { replace: true }),
    { direction: 'fade', kind: 'context' },
  );
  assert.deepEqual(
    getNavigationMotion({ area: 'arsenal', screen: 'hub' }, { area: 'arsenal', screen: 'market' }),
    { direction: 'forward', kind: 'route' },
  );
  assert.deepEqual(
    getNavigationMotion({ area: 'arsenal', screen: 'market' }, { area: 'arsenal', screen: 'hub' }),
    { direction: 'back', kind: 'route' },
  );
});

test('view transition state is applied and cleaned up', async () => {
  let updates = 0;
  let finish;
  const finished = new Promise(resolve => { finish = resolve; });
  const documentRef = {
    documentElement: { dataset: {} },
    startViewTransition(callback) {
      callback();
      return { finished, skipTransition() {} };
    },
  };
  const windowRef = { matchMedia: () => ({ matches: false }) };

  runUiTransition(() => { updates += 1; }, { direction: 'back', documentRef, windowRef });
  assert.equal(updates, 1);
  assert.equal(documentRef.documentElement.dataset.uiDirection, 'back');
  finish();
  await finished;
  await Promise.resolve();
  assert.equal(documentRef.documentElement.dataset.uiDirection, undefined);
});

test('reduced motion bypasses the transition API', () => {
  let transitioned = false;
  let updated = false;
  const documentRef = {
    documentElement: { dataset: {} },
    startViewTransition() { transitioned = true; },
  };
  const windowRef = { matchMedia: () => ({ matches: true }) };

  assert.equal(prefersReducedMotion(windowRef), true);
  runUiTransition(() => { updated = true; }, { documentRef, windowRef });
  assert.equal(updated, true);
  assert.equal(transitioned, false);
});
