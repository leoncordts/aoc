import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  cloneRoute,
  getParentRoute,
  HOME_ROUTE,
  legacyViewToRoute,
  normalizeRoute,
  requiresLeaveConfirmation,
  routeToLegacyView,
  routesEqual,
  serializeRoute,
} from '../logic/navigation';
import { getNavigationMotion, runUiTransition } from '../logic/motion';

const HISTORY_KEY = 'aocRoute';

export function useGameNavigation({ confirmLeave } = {}) {
  const initial = normalizeRoute(window.history.state?.[HISTORY_KEY] || HOME_ROUTE);
  const [route, setRoute] = useState(initial);
  const routeRef = useRef(initial);
  const [overlays, setOverlays] = useState([]);

  const renderRoute = useCallback((next, motion) => runUiTransition(() => {
    // View Transitions require the DOM commit inside their update callback.
    flushSync(() => setRoute(next));
  }, motion), []);

  const commit = useCallback((nextRoute, { replace = false, preserveOrigin = false, skipGuard = false, direction } = {}) => {
    const current = routeRef.current;
    const normalized = normalizeRoute(nextRoute);
    if (!skipGuard && !routesEqual(current, normalized) && requiresLeaveConfirmation(current) && confirmLeave && !confirmLeave(current, normalized)) return false;
    if (!preserveOrigin && !normalized.origin && !routesEqual(current, normalized)) {
      normalized.origin = cloneRoute(current);
    }
    const state = { ...(window.history.state || {}), [HISTORY_KEY]: serializeRoute(normalized) };
    window.history[replace ? 'replaceState' : 'pushState'](state, '', window.location.href);
    routeRef.current = normalized;
    const motion = getNavigationMotion(current, normalized, { replace });
    renderRoute(normalized, { ...motion, direction: direction || motion.direction });
    return true;
  }, [confirmLeave, renderRoute]);

  useEffect(() => {
    const state = { ...(window.history.state || {}), [HISTORY_KEY]: serializeRoute(routeRef.current) };
    window.history.replaceState(state, '', window.location.href);

    const handlePopState = event => {
      const current = routeRef.current;
      const next = normalizeRoute(event.state?.[HISTORY_KEY] || getParentRoute(current) || HOME_ROUTE);
      if (requiresLeaveConfirmation(current) && confirmLeave && !confirmLeave(current, next)) {
        const restored = { ...(window.history.state || {}), [HISTORY_KEY]: serializeRoute(current) };
        window.history.pushState(restored, '', window.location.href);
        return;
      }
      routeRef.current = next;
      renderRoute(next, { direction: 'back', kind: 'route' });
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [confirmLeave, renderRoute]);

  const navigate = useCallback((nextRoute, options) => commit(nextRoute, options), [commit]);

  const setLegacyView = useCallback(nextView => {
    const resolved = typeof nextView === 'function'
      ? nextView(routeToLegacyView(routeRef.current))
      : nextView;
    return commit(legacyViewToRoute(resolved), { skipGuard: true });
  }, [commit]);

  const back = useCallback(() => {
    if (overlays.length) {
      setOverlays(current => current.slice(0, -1));
      return true;
    }
    const parent = getParentRoute(routeRef.current);
    if (!parent) return false;
    if (requiresLeaveConfirmation(routeRef.current) && confirmLeave && !confirmLeave(routeRef.current, parent)) return false;
    window.history.back();
    return true;
  }, [confirmLeave, overlays.length]);

  const openOverlay = useCallback((id, payload = null) => {
    setOverlays(current => [...current.filter(item => item.id !== id), { id, payload }]);
  }, []);

  const closeOverlay = useCallback(id => {
    setOverlays(current => id ? current.filter(item => item.id !== id) : current.slice(0, -1));
  }, []);

  return {
    route,
    currentView: routeToLegacyView(route),
    navigate,
    back,
    openOverlay,
    closeOverlay,
    overlays,
    setLegacyView,
  };
}
