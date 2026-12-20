export const HOME_ROUTE = Object.freeze({ area: 'home', screen: 'main', params: {}, origin: null });

export const ROUTE_TABLE = Object.freeze({
  'home.main': { legacyView: 'menu', shell: 'home', parent: null },
  'play.hub': { legacyView: 'playhub', shell: 'app', parent: HOME_ROUTE },
  'play.prologue': { legacyView: 'prologue', shell: 'immersive', parent: HOME_ROUTE },
  'play.solo-setup': { legacyView: 'runsetup', shell: 'app', parent: { area: 'play', screen: 'hub' } },
  'play.multiplayer': { legacyView: 'multiplayer', shell: 'app', parent: { area: 'play', screen: 'hub' } },
  'arsenal.hub': { legacyView: 'arsenalhub', shell: 'app', parent: HOME_ROUTE },
  'arsenal.decks': { legacyView: 'inventory', shell: 'app', parent: { area: 'arsenal', screen: 'hub' } },
  'arsenal.agent': { legacyView: 'avatarlab', shell: 'app', parent: { area: 'arsenal', screen: 'hub' }, confirmLeave: true },
  'arsenal.archive': { legacyView: 'lexicon', shell: 'app', parent: { area: 'arsenal', screen: 'hub' } },
  'arsenal.market': { legacyView: 'market', shell: 'app', parent: { area: 'arsenal', screen: 'hub' } },
  'career.hub': { legacyView: 'careerhub', shell: 'app', parent: HOME_ROUTE },
  'career.missions': { legacyView: 'missions', shell: 'app', parent: { area: 'career', screen: 'hub' } },
  'career.achievements': { legacyView: 'overrides', shell: 'app', parent: { area: 'career', screen: 'hub' } },
  'career.ranking': { legacyView: 'leaderboard', shell: 'app', parent: { area: 'career', screen: 'hub' } },
  'career.summary': { legacyView: 'stats', shell: 'app', parent: { area: 'career', screen: 'hub' } },
  'social.hub': { legacyView: 'socialhub', shell: 'app', parent: HOME_ROUTE },
  'run.loadout': { legacyView: 'roguelikesquad', shell: 'app', parent: { area: 'play', screen: 'hub' } },
  'run.map': { legacyView: 'roguelikemap', shell: 'immersive', parent: { area: 'play', screen: 'hub' } },
  'run.event': { legacyView: 'roguelikeevent', shell: 'immersive', parent: { area: 'run', screen: 'map' }, confirmLeave: true },
  'run.reward': { legacyView: 'roguelikereward', shell: 'immersive', parent: { area: 'run', screen: 'map' }, confirmLeave: true },
  'run.failed': { legacyView: 'roguelikefailed', shell: 'immersive', parent: { area: 'play', screen: 'hub' } },
  'match.live': { legacyView: 'match', shell: 'immersive', parent: { area: 'play', screen: 'hub' }, confirmLeave: true },
  'match.result': { legacyView: 'postmatch', shell: 'immersive', parent: { area: 'play', screen: 'hub' }, confirmLeave: true },
});

const LEGACY_ROUTES = Object.freeze({
  ghostnodemenu: { area: 'play', screen: 'hub' },
  difficulty: { area: 'play', screen: 'hub' },
  ghostnetwork: { area: 'social', screen: 'hub' },
});

const routeKey = route => `${route?.area || 'home'}.${route?.screen || 'main'}`;

export function normalizeRoute(route, fallback = HOME_ROUTE) {
  const candidate = typeof route === 'string' ? legacyViewToRoute(route) : route;
  const key = routeKey(candidate);
  if (!ROUTE_TABLE[key]) return cloneRoute(fallback);
  return {
    area: candidate.area,
    screen: candidate.screen,
    params: { ...(candidate.params || {}) },
    origin: candidate.origin ? normalizeRoute(candidate.origin, fallback) : null,
  };
}

export function cloneRoute(route) {
  if (!route) return null;
  return {
    area: route.area,
    screen: route.screen,
    params: { ...(route.params || {}) },
    origin: route.origin ? cloneRoute(route.origin) : null,
  };
}

export function legacyViewToRoute(view, options = {}) {
  const configured = Object.entries(ROUTE_TABLE).find(([, config]) => config.legacyView === view);
  const base = configured
    ? { area: configured[0].split('.')[0], screen: configured[0].split('.')[1] }
    : LEGACY_ROUTES[view] || HOME_ROUTE;
  return normalizeRoute({
    ...base,
    params: { ...(options.params || {}) },
    origin: options.origin ? cloneRoute(options.origin) : null,
  });
}

export function routeToLegacyView(route) {
  return ROUTE_TABLE[routeKey(route)]?.legacyView || 'menu';
}

export function getRouteConfig(route) {
  return ROUTE_TABLE[routeKey(route)] || ROUTE_TABLE['home.main'];
}

export function getParentRoute(route) {
  const normalized = normalizeRoute(route);
  if (normalized.origin) return cloneRoute(normalized.origin);
  const parent = getRouteConfig(normalized).parent;
  return parent ? normalizeRoute(parent) : null;
}

export function getShellMode(route) {
  return getRouteConfig(route).shell;
}

export function requiresLeaveConfirmation(route) {
  return getRouteConfig(route).confirmLeave === true;
}

export function routesEqual(left, right) {
  return routeKey(left) === routeKey(right)
    && JSON.stringify(left?.params || {}) === JSON.stringify(right?.params || {});
}

export function resolveEscapeAction({ overlays = [], localStep = 0, route = HOME_ROUTE }) {
  if (overlays.length) return { type: 'close-overlay', id: overlays[overlays.length - 1].id };
  if (localStep > 0) return { type: 'local-back', step: localStep - 1 };
  const target = getParentRoute(route);
  return target ? { type: 'navigate-back', route: target } : { type: 'noop' };
}

export function serializeRoute(route) {
  const normalized = normalizeRoute(route);
  return {
    area: normalized.area,
    screen: normalized.screen,
    params: normalized.params,
    origin: normalized.origin ? serializeRoute(normalized.origin) : null,
  };
}
