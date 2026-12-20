// src/logic/engine/rng.js
// Zufall mit festem Startwert (Seed): gleiche Seed → gleiche Partie.
// Wichtig für Tests, Balancing-Simulationen und später für Coop (alle Clients würfeln gleich).
//
// Ein "rng" ist überall einfach eine Funktion () => Zahl in [0, 1), genau wie Math.random.
// Alle Engine-Funktionen nehmen optional ein rng und fallen sonst auf Math.random zurück.

/** Mulberry32: klein, schnell, für Spiele völlig ausreichend. */
export function createRng(seed) {
  let a = hashSeed(seed) >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Erlaubt Zahlen und Strings als Seed ("run-42" → Zahl). */
function hashSeed(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) return seed;
  const s = String(seed ?? '');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h;
}

/** Ganzzahl in [0, max). */
export function randomInt(max, rng = Math.random) {
  return Math.floor(rng() * max);
}

/** Zufälliges Element (undefined bei leerer Liste). */
export function pick(list, rng = Math.random) {
  return list.length ? list[randomInt(list.length, rng)] : undefined;
}

/** Fisher-Yates, gibt eine neue Liste zurück. */
export function shuffle(array, rng = Math.random) {
  const a = [...array];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
