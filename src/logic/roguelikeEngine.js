import { createRunSeed, createSeededRandom, normalizeSeed, seededPick, seededShuffle } from './random.js';
import { SAVE_SCHEMA_VERSION, migrateRun } from './saveSchema.js';
import { STAT_KEYS, calculateCombatValue } from './combatEngine.js';

export { ROGUE_BUILD_AUGMENTS, ROGUE_BUILD_PATHS, ROGUE_BUILD_STAT_BONUS } from './rogueBuilds.js';

export const NODES_PER_SECTOR = 7;
export const FINAL_SECTOR = 5;

export const ROGUE_ENEMY_HP = Object.freeze({
  standard: Object.freeze([100, 115, 130, 145, 160]),
  elite: Object.freeze([140, 165, 190, 220, 250]),
  boss: Object.freeze([190, 230, 280, 340, 410]),
});

// Gegnerstärke pro Sektor (per Simulation abgestimmt, siehe Commit "Roguelike-Feinschliff"):
// KI-Stufe (1 Trainee … 4 Architect) und Kartenlevel der Gegner steigen gleichmäßig mit dem Sektor.
export const ROGUE_ENEMY_PROFILE = Object.freeze({
  standard: Object.freeze([{ difficulty: 1, cardLevel: 1 }, { difficulty: 2, cardLevel: 1 }, { difficulty: 2, cardLevel: 1 }, { difficulty: 3, cardLevel: 2 }, { difficulty: 3, cardLevel: 2 }]),
  elite: Object.freeze([{ difficulty: 2, cardLevel: 1 }, { difficulty: 2, cardLevel: 1 }, { difficulty: 3, cardLevel: 2 }, { difficulty: 3, cardLevel: 2 }, { difficulty: 4, cardLevel: 3 }]),
  boss: Object.freeze([{ difficulty: 2, cardLevel: 1 }, { difficulty: 3, cardLevel: 2 }, { difficulty: 3, cardLevel: 2 }, { difficulty: 4, cardLevel: 3 }, { difficulty: 4, cardLevel: 3 }]),
});

// GTI-Band der Gegnerkarten pro Sektor: Gegner bekommen mit jedem Sektor stärkere Karten,
// Bosse die stärksten. (GTI = Gesamtstärke einer Karte, siehe Kartenwerte V4.)
export const ROGUE_ENEMY_GTI_BAND = Object.freeze({
  standard: Object.freeze([[70, 82], [76, 88], [80, 91], [84, 94], [87, 97]]),
  elite: Object.freeze([[75, 85], [82, 91], [85, 94], [88, 97], [90, 99]]),
  boss: Object.freeze([[79, 88], [86, 94], [88, 97], [90, 99], [92, 99]]),
});

export function getRogueEnemyGtiBand({ sector = 1, nodeType = 'standard' } = {}) {
  const safeSector = Math.min(FINAL_SECTOR, Math.max(1, Math.trunc(Number(sector) || 1)));
  const curve = ROGUE_ENEMY_GTI_BAND[nodeType] || ROGUE_ENEMY_GTI_BAND.standard;
  return [...curve[safeSector - 1]];
}

/** Nach jedem Sieg heilt der Spieler 10 % seiner maximalen HP. */
export const ROGUE_WIN_HEAL = 0.1;
/** Chance je Draft-Angebot, dass es ein Upgrade einer eigenen Karte ist. */
export const ROGUE_DRAFT_UPGRADE_CHANCE = 0.3;

export function getRogueEnemyProfile({ sector = 1, nodeType = 'standard', ascension = 0 } = {}) {
  const safeSector = Math.min(FINAL_SECTOR, Math.max(1, Math.trunc(Number(sector) || 1)));
  const curve = ROGUE_ENEMY_PROFILE[nodeType] || ROGUE_ENEMY_PROFILE.standard;
  const base = curve[safeSector - 1];
  // Ascension: eine KI-Stufe stärker (wie bisher).
  return { difficulty: Math.min(4, base.difficulty + (Number(ascension) > 0 ? 1 : 0)), cardLevel: base.cardLevel };
}

export function getRogueWinHeal({ currentHP, maxHP }) {
  if (!(currentHP > 0)) return 0;
  return Math.max(0, Math.min(maxHP - currentHP, Math.floor(maxHP * ROGUE_WIN_HEAL)));
}

/** Elite-Bonus: Die stärkste Karte (ohne Avatar) steigt ein Level. Liefert ihren Index oder -1. */
export function getEliteUpgradeIndex(chars = []) {
  const strength = card => STAT_KEYS
    .map(stat => calculateCombatValue({ card, category: stat }))
    .sort((a, b) => b - a)
    .slice(0, 3)
    .reduce((sum, value) => sum + value, 0);
  let best = -1;
  chars.forEach((card, index) => {
    if (!card || card.id === 'avatar' || card.sp !== undefined) return;
    if (best < 0 || strength(card) > strength(chars[best])) best = index;
  });
  return best;
}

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

export function advanceRoguelikeRun(run, { sectorHealPercent = 0.2, continueEndless = false } = {}) {
  const current = migrateRun(run);
  if (!current) return { run: null, sectorAdvanced: false, completed: false };

  const completed = !current.endless && current.sector >= FINAL_SECTOR && current.node >= NODES_PER_SECTOR;
  if (completed && continueEndless) {
    return {
      run: { ...current, endless: true, sector: current.sector + 1, node: 1,
        currentHP: Math.min(current.maxHP, current.currentHP + Math.floor(current.maxHP * sectorHealPercent)) },
      sectorAdvanced: true,
      completed: false,
    };
  }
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
