import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getParentRoute,
  getShellMode,
  legacyViewToRoute,
  requiresLeaveConfirmation,
  resolveEscapeAction,
  routeToLegacyView,
  routesEqual,
} from '../src/logic/navigation.js';

test('legacy views cross the adapter without changing network values', () => {
  for (const view of ['menu', 'multiplayer', 'roguelikemap', 'match', 'inventory', 'missions']) {
    assert.equal(routeToLegacyView(legacyViewToRoute(view)), view);
  }
});

test('an origin wins over the static route parent', () => {
  const origin = { area: 'play', screen: 'solo-setup', params: { step: 1 } };
  const market = legacyViewToRoute('market', { origin });
  assert.deepEqual(getParentRoute(market), { ...origin, origin: null });
});

test('immersive routes are explicitly separated from the application shell', () => {
  assert.equal(getShellMode(legacyViewToRoute('match')), 'immersive');
  assert.equal(getShellMode(legacyViewToRoute('inventory')), 'app');
  assert.equal(getShellMode(legacyViewToRoute('menu')), 'home');
});

test('escape prioritizes overlay, local step, then route origin', () => {
  const route = legacyViewToRoute('inventory', { origin: { area: 'play', screen: 'hub' } });
  assert.equal(resolveEscapeAction({ overlays: [{ id: 'settings' }], localStep: 2, route }).type, 'close-overlay');
  assert.deepEqual(resolveEscapeAction({ localStep: 2, route }), { type: 'local-back', step: 1 });
  assert.equal(resolveEscapeAction({ route }).route.area, 'play');
});

test('root route has no artificial back destination', () => {
  assert.deepEqual(resolveEscapeAction({ route: legacyViewToRoute('menu') }), { type: 'noop' });
});

test('wizard steps are distinct history states on the same screen', () => {
  const first = { area: 'play', screen: 'solo-setup', params: { step: 1 } };
  const second = { area: 'play', screen: 'solo-setup', params: { step: 2 } };
  assert.equal(routesEqual(first, second), false);
  assert.equal(routeToLegacyView(first), 'runsetup');
  assert.equal(routeToLegacyView(second), 'runsetup');
});

test('only state-sensitive screens request leave confirmation', () => {
  assert.equal(requiresLeaveConfirmation(legacyViewToRoute('match')), true);
  assert.equal(requiresLeaveConfirmation(legacyViewToRoute('roguelikeevent')), true);
  assert.equal(requiresLeaveConfirmation(legacyViewToRoute('avatarlab')), true);
  assert.equal(requiresLeaveConfirmation(legacyViewToRoute('inventory')), false);
});
