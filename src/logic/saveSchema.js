import { normalizeSeed } from './random.js';

export const SAVE_SCHEMA_VERSION = 3;

export function safeParseJSON(rawValue, fallback) {
  if (rawValue === null || rawValue === undefined || rawValue === '') return fallback;
  try {
    return JSON.parse(rawValue);
  } catch (error) {
    console.warn('[Save] Beschädigte lokale Daten ignoriert.', error);
    return fallback;
  }
}

function normalizeCardList(cards) {
  return Array.isArray(cards) ? cards.filter(Boolean) : [];
}

export function migrateRun(run) {
  if (!run || typeof run !== 'object') return null;
  // Combat V3 changes HP, card schemas and deterministic encounter state.
  // Continuing a pre-V3 run would create mixed-rule snapshots, so it ends here.
  if (Number(run.schemaVersion || 0) < SAVE_SCHEMA_VERSION) return null;
  const maxHP = Math.max(1, Number(run.maxHP) || 500);
  const sector = Math.max(1, Number(run.sector) || 1);
  const node = Math.min(7, Math.max(1, Number(run.node) || 1));
  const seed = run.seed === undefined || run.seed === null
    ? normalizeSeed(`${sector}-${node}-${maxHP}`)
    : normalizeSeed(run.seed);

  return {
    ...run,
    schemaVersion: SAVE_SCHEMA_VERSION,
    seed,
    currentHP: Math.min(maxHP, Math.max(0, Number(run.currentHP) || 0)),
    maxHP,
    sector,
    node,
    isCoop: Boolean(run.isCoop),
    runDeck: {
      chars: normalizeCardList(run.runDeck?.chars),
      effs: normalizeCardList(run.runDeck?.effs),
    },
    bank: normalizeCardList(run.bank),
    augments: normalizeCardList(run.augments),
    stats: {
      nodesCleared: Number(run.stats?.nodesCleared) || 0,
      elitesCleared: Number(run.stats?.elitesCleared) || 0,
      bossesCleared: Number(run.stats?.bossesCleared) || 0,
      damageTaken: Number(run.stats?.damageTaken) || 0,
      creditsEarned: Number(run.stats?.creditsEarned) || 0,
      startedAt: Number(run.stats?.startedAt) || Date.now(),
    },
  };
}

export function migrateAllRuns(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { solo: null };
  return Object.fromEntries(
    Object.entries(value).map(([context, run]) => [context, migrateRun(run)]),
  );
}

export function loadAllRuns(storage = globalThis.localStorage) {
  const saved = safeParseJSON(storage?.getItem('aoc_all_runs'), null);
  if (saved) return migrateAllRuns(saved);
  const legacy = safeParseJSON(storage?.getItem('aoc_run'), null);
  return { solo: migrateRun(legacy) };
}
