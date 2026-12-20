let activeTransition = null;

export function prefersReducedMotion(windowRef = globalThis.window) {
  return Boolean(windowRef?.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

export function runUiTransition(update, {
  direction = 'forward',
  kind = 'route',
  documentRef = globalThis.document,
  windowRef = globalThis.window,
} = {}) {
  if (typeof update !== 'function') return null;
  if (!documentRef?.startViewTransition || prefersReducedMotion(windowRef)) {
    update();
    return null;
  }

  activeTransition?.skipTransition?.();
  const root = documentRef.documentElement;
  root.dataset.uiDirection = direction;
  root.dataset.uiTransition = kind;

  let transition;
  try {
    transition = documentRef.startViewTransition(update);
  } catch {
    delete root.dataset.uiDirection;
    delete root.dataset.uiTransition;
    update();
    return null;
  }

  activeTransition = transition;
  Promise.resolve(transition.finished)
    .catch(() => {})
    .finally(() => {
      if (activeTransition !== transition) return;
      activeTransition = null;
      delete root.dataset.uiDirection;
      delete root.dataset.uiTransition;
    });
  return transition;
}

export function getNavigationMotion(current, next, { replace = false } = {}) {
  if (replace) return { direction: 'fade', kind: 'context' };
  if (!current || !next) return { direction: 'fade', kind: 'context' };
  if (next.area === 'home') return { direction: 'back', kind: 'context' };
  if (current.area === next.area && current.screen === next.screen) return { direction: 'fade', kind: 'route' };
  if (current.area !== next.area) return { direction: 'fade', kind: 'context' };
  if (next.screen === 'hub') return { direction: 'back', kind: 'route' };
  return { direction: 'forward', kind: 'route' };
}
