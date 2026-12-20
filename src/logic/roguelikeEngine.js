import { createRunSeed, createSeededRandom, normalizeSeed, seededPick, seededShuffle } from './random.js';
import { SAVE_SCHEMA_VERSION, migrateRun } from './saveSchema.js';

export const NODES_PER_SECTOR = 7;
export const FINAL_SECTOR = 5;

export const ROGUE_ENEMY_HP = Object.freeze({
  standard: Object.freeze([100, 115, 130, 145, 160]),
  elite: Object.freeze([140, 165, 190, 220, 250]),
  boss: Object.freeze([190, 230, 280, 340, 410]),
});

export function getRunMaxHP({ players = 1, failsafeUnlocked = false } = {}) {
  const safePlayers = Math.max(1, Math.trunc(Number(players) || 1));
  return (failsafeUnlocked ? 525 : 500) * safePlayers;
}

export function getRogueEnemyHP({ sector = 1, nodeType = 'standard', players = 1, ascension = 0 } = {}) {
  const safeSector = Math.max(1, Math.trunc(Number(sector) || 1));
  const safePlayers = Math.max(1, Math.trunc(Number(players) || 1));
  const curve = ROGUE_ENEMY_HP[nodeType] || ROGUE_ENEMY_HP.standard;
  let hp = curve[Math.min(safeSector, FINAL_SECTOR) - 1];

  // Endless continues from the sector-five value. Co-op scales exactly once.
  if (safeSector > FINAL_SECTOR) hp *= 1 + ((safeSector - FINAL_SECTOR) * 0.25);
  hp *= 1 + (0.8 * (safePlayers - 1));
  hp *= 1 + (0.25 * Math.max(0, Number(ascension) || 0));
  return Math.round(hp);
}

export function createRoguelikeRun({ chars, effs, maxHP = 500, isCoop = false, seed, mode = 'standard', dailyId = null, ascension = 0 }) {
  return migrateRun({
    schemaVersion: SAVE_SCHEMA_VERSION,
    currentHP: maxHP,
    maxHP,
    sector: 1,
    node: 1,
    seed: seed ?? createRunSeed(),
    isCoop,
    mode,
    dailyId,
    ascension: Math.max(0, Number(ascension) || 0),
    runDeck: { chars: structuredClone(chars || []), effs: structuredClone(effs || []) },
    bank: [],
    augments: [],
    stats: { nodesCleared: 0, elitesCleared: 0, bossesCleared: 0, damageTaken: 0, creditsEarned: 0, startedAt: Date.now() },
  });
}

export function getDailyRunIdentity(date = new Date()) {
  const day = date.toISOString().slice(0, 10);
  return { day, seed: normalizeSeed(`architects-of-chaos-daily-${day}`) };
}

export function advanceRoguelikeRun(run, { sectorHealPercent = 0.2 } = {}) {
  const current = migrateRun(run);
  if (!current) return { run: null, sectorAdvanced: false, completed: false };

  const completed = current.sector >= FINAL_SECTOR && current.node >= NODES_PER_SECTOR;
  if (completed) return { run: current, sectorAdvanced: false, completed: true };

  let node = current.node + 1;
  let sector = current.sector;
  let currentHP = current.currentHP;
  let sectorAdvanced = false;
  if (node > NODES_PER_SECTOR) {
    node = 1;
    sector += 1;
    sectorAdvanced = true;
    currentHP = Math.min(current.maxHP, currentHP + Math.floor(current.maxHP * sectorHealPercent));
  }

  return {
    run: { ...current, node, sector, currentHP },
    sectorAdvanced,
    completed: false,
  };
}

export function getRunRandom(run, channel, index = 0) {
  return createSeededRandom(run.seed, run.sector, run.node, channel, index);
}

export function shuffleForRun(values, run, channel) {
  return seededShuffle(values, run.seed, run.sector, run.node, channel);
}

export function pickForRun(values, run, channel, index = 0) {
  return seededPick(values, run.seed, run.sector, run.node, channel, index);
}

export function calculateRogueXp({ nodeType = 'standard', sector = 1, won = true }) {
  if (!won) return Math.max(5, sector * 3);
  const base = nodeType === 'boss' ? 120 : nodeType === 'elite' ? 55 : nodeType === 'encrypted' ? 45 : 25;
  return base + Math.max(0, sector - 1) * 10;
}

export function getRogueLevel(totalXp = 0) {
  const xp = Math.max(0, Number(totalXp) || 0);
  const level = Math.floor(Math.sqrt(xp / 100)) + 1;
  const currentFloor = ((level - 1) ** 2) * 100;
  const nextFloor = (level ** 2) * 100;
  return {
    level,
    xp,
    currentFloor,
    nextFloor,
    progress: nextFloor === currentFloor ? 1 : (xp - currentFloor) / (nextFloor - currentFloor),
  };
}

export const ROGUE_UNLOCKS = Object.freeze([
  { level: 2, id: 'failsafe', name: 'GHOST FAILSAFE', description: 'Neue Runs starten mit +25 maximalen HP.' },
  { level: 3, id: 'dividend', name: 'DATA DIVIDEND', description: 'Node-Credits werden permanent um 10% erhöht.' },
  { level: 5, id: 'daily-seed', name: 'DAILY BREACH', description: 'Tägliche Seeds werden für alle Spieler vergleichbar.' },
  { level: 8, id: 'ascension', name: 'ASCENSION I', description: 'Härtere Gegner, aber 50% mehr Credits und Score.' },
]);

export function getUnlockedRogueFeatures(totalXp = 0) {
  const { level } = getRogueLevel(totalXp);
  return ROGUE_UNLOCKS.filter(unlock => level >= unlock.level);
}
