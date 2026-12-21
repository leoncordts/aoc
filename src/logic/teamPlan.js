export const TEAM_CHARACTER_SLOTS = 5;
export const TEAM_TACTIC_SLOTS = 2;

export function getTeamPlanCardKey(card) {
  if (card?.id !== undefined && card?.id !== null && String(card.id).trim() !== '') {
    return `id:${String(card.id)}`;
  }
  const name = String(card?.name || '').trim().toLowerCase();
  return name ? `name:${name}` : '';
}

export function isShadowAgentCard(card, avatarCard = null) {
  return card?.id === 'avatar'
    || card?.sp !== undefined
    || (avatarCard?.name && card?.name === avatarCard.name);
}

export function createDefaultTeamPlan(run, avatarCard = null) {
  const runDeck = run?.runDeck || {};
  return {
    active: true,
    characterKeys: (runDeck.chars || [])
      .filter(card => !isShadowAgentCard(card, avatarCard))
      .slice(0, TEAM_CHARACTER_SLOTS)
      .map(getTeamPlanCardKey)
      .filter(Boolean),
    tacticKeys: (runDeck.effs || [])
      .slice(0, TEAM_TACTIC_SLOTS)
      .map(getTeamPlanCardKey)
      .filter(Boolean),
  };
}

function storageKey(seed) {
  return `aoc_team_plan_${String(seed ?? 'unknown')}`;
}

const PRESETS_STORAGE_KEY = 'aoc_team_plan_presets_v1';
export const TEAM_LIBRARY_KEY = 'aoc_team_library_v1';

function sanitizeKeys(value, limit) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter(key => typeof key === 'string' && key.trim()).map(key => key.trim()))].slice(0, limit);
}

function loadLegacyPlan(run, avatarCard) {
  const fallback = createDefaultTeamPlan(run, avatarCard);
  if (typeof window === 'undefined') return fallback;

  try {
    const raw = window.localStorage?.getItem(storageKey(run?.seed));
    if (!raw) return fallback;
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== 'object') return fallback;
    return {
      active: saved.active !== false,
      characterKeys: sanitizeKeys(saved.characterKeys, TEAM_CHARACTER_SLOTS),
      tacticKeys: sanitizeKeys(saved.tacticKeys, TEAM_TACTIC_SLOTS),
    };
  } catch {
    return fallback;
  }
}

function loadLegacyPresets() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage?.getItem(PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const presets = JSON.parse(raw);
    if (!Array.isArray(presets)) return [];
    return presets
      .filter(preset => preset && typeof preset.id === 'string' && typeof preset.name === 'string')
      .map(preset => ({
        id: preset.id,
        name: preset.name.slice(0, 40),
        characterKeys: sanitizeKeys(preset.characterKeys, TEAM_CHARACTER_SLOTS),
        tacticKeys: sanitizeKeys(preset.tacticKeys, TEAM_TACTIC_SLOTS),
        updatedAt: Number(preset.updatedAt) || 0,
      }))
      .sort((left, right) => right.updatedAt - left.updatedAt);
  } catch {
    return [];
  }
}

function readLibrary() {
  try {
    const data = JSON.parse(window.localStorage.getItem(TEAM_LIBRARY_KEY));
    if (Array.isArray(data?.teams) && data.activeByRun && typeof data.activeByRun === 'object') return data;
  } catch { /* Storage can be unavailable in private browsing. */ }
  return null;
}

export function activeTeamPlan(library, seed) {
  const team = library.teams.find(item => item.id === library.activeByRun[seed]);
  return { active: Boolean(team), characterKeys: team?.characterKeys || [], tacticKeys: team?.tacticKeys || [] };
}

export function loadTeamPlan(run, avatarCard = null) {
  const library = readLibrary();
  return library && Object.hasOwn(library.activeByRun, run?.seed)
    ? activeTeamPlan(library, run?.seed)
    : loadLegacyPlan(run, avatarCard);
}

export function loadTeamLibrary(run, avatarCard) {
  const library = readLibrary() || { teams: loadLegacyPresets(), activeByRun: {} };
  const seed = run?.seed;
  if (Object.hasOwn(library.activeByRun, seed)) return library;
  const plan = loadLegacyPlan(run, avatarCard);
  const sameRoster = library.teams.find(team =>
    JSON.stringify(team.characterKeys) === JSON.stringify(plan.characterKeys) &&
    JSON.stringify(team.tacticKeys) === JSON.stringify(plan.tacticKeys));
  const team = sameRoster || {
    id: 'run-' + seed, name: 'Run-Team', characterKeys: plan.characterKeys,
    tacticKeys: plan.tacticKeys, updatedAt: 0,
  };
  return {
    teams: sameRoster ? library.teams : [team, ...library.teams],
    activeByRun: { ...library.activeByRun, [seed]: plan.active ? team.id : null },
  };
}

export function saveTeamLibrary(library) {
  try {
    window.localStorage.setItem(TEAM_LIBRARY_KEY, JSON.stringify(library));
    return true;
  } catch {
    return false;
  }
}

export function isCardInTeamPlan(plan, card) {
  if (!plan?.active) return false;
  const key = getTeamPlanCardKey(card);
  return Boolean(key && [...(plan.characterKeys || []), ...(plan.tacticKeys || [])].includes(key));
}
