// scripts/simulate.mjs – Balancing-Simulation: tausende Matches KI gegen KI.
//
//   npm run simulate                    (Standard: 2000 Matches pro KI-Stufe)
//   npm run simulate -- --games 5000 --deck 10 --hp 200 --seed 7
//
// Ausgabe: Siegquote des (KI-gesteuerten) Spielers je Stufe, Matchlänge, und welche Karten im
// Spielerdeck am stärksten mit Siegen zusammenhängen. Gleiche Seed → gleiche Ergebnisse.
import fs from 'fs';
import process from 'process';
import { createRng, shuffle } from '../src/logic/engine/rng.js';
import { simulateMatch } from '../src/logic/engine/simulate.js';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, arr) => {
  if (a.startsWith('--')) acc.push([a.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]);
  return acc;
}, []));
const GAMES = Number(args.games || 2000);
const DECK = Number(args.deck || 10);
const EFFS = Number(args.effs || 3);
const HP = Number(args.hp || 200);
const SEED = Number(args.seed || 1);

const cards = JSON.parse(fs.readFileSync(new URL('../src/data/cards.json', import.meta.url), 'utf8'));
const pool = cards.characters.filter(c => c.type !== 'apex' && c.type !== 'legacy'); // wie normale Belohnungen
const effs = cards.effects;
const rng = createRng(SEED);

const cardStats = new Map(); // name → { games, wins }
const pct = (x) => `${(x * 100).toFixed(1)}%`;

console.log(`\nSimulation: ${GAMES} Matches pro Stufe, Decks à ${DECK} Karten + ${EFFS} Taktiken, ${HP} HP, Seed ${SEED}\n`);
console.log('Stufe | Spieler gewinnt | KI gewinnt | Remis | Ø Züge');
console.log('------|-----------------|------------|-------|-------');

for (const difficulty of [1, 2, 3, 4]) {
  let win = 0, lose = 0, draw = 0, turns = 0;
  for (let g = 0; g < GAMES; g++) {
    const playerDeck = shuffle(pool, rng).slice(0, DECK);
    const aiDeck = shuffle(pool, rng).slice(0, DECK);
    const r = simulateMatch({
      playerDeck, aiDeck,
      playerEffs: shuffle(effs, rng).slice(0, EFFS), aiEffs: shuffle(effs, rng).slice(0, EFFS),
      difficulty, hp: HP, seed: Math.floor(rng() * 2 ** 31),
    });
    turns += r.turns;
    if (r.winner === 'player') win++; else if (r.winner === 'ai') lose++; else draw++;
    for (const c of playerDeck) {
      const s = cardStats.get(c.name) || { games: 0, wins: 0, card: c };
      s.games++; if (r.winner === 'player') s.wins++;
      cardStats.set(c.name, s);
    }
  }
  console.log(`  ${difficulty}   | ${pct(win / GAMES).padStart(15)} | ${pct(lose / GAMES).padStart(10)} | ${pct(draw / GAMES).padStart(5)} | ${(turns / GAMES).toFixed(1).padStart(5)}`);
}

const total = [...cardStats.values()].filter(s => s.games >= 50);
const overall = total.reduce((a, s) => a + s.wins, 0) / total.reduce((a, s) => a + s.games, 0);
const ranked = total.map(s => ({ ...s, rate: s.wins / s.games })).sort((a, b) => b.rate - a.rate);
const row = (s) => `  ${pct(s.rate).padStart(6)}  (${s.rate >= overall ? '+' : ''}${((s.rate - overall) * 100).toFixed(1)})  GTI ${String(s.card.gti ?? '?').padStart(3)}  ${s.card.type.padEnd(9)} ${s.card.name}`;
console.log(`\nKarten im Spielerdeck – Siegquote (Durchschnitt ${pct(overall)}):`);
console.log('\nStärkste 10:'); ranked.slice(0, 10).forEach(s => console.log(row(s)));
console.log('\nSchwächste 10:'); ranked.slice(-10).forEach(s => console.log(row(s)));

// Hängt GTI (die angezeigte Gesamtstärke) überhaupt mit Siegen zusammen?
const xs = ranked.map(s => Number(s.card.gti) || 0), ys = ranked.map(s => s.rate);
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const mx = mean(xs), my = mean(ys);
const cov = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0);
const corr = cov / Math.sqrt(xs.reduce((a, x) => a + (x - mx) ** 2, 0) * ys.reduce((a, y) => a + (y - my) ** 2, 0));
console.log(`\nKorrelation GTI ↔ Siegquote: ${corr.toFixed(2)}  (1 = GTI sagt Stärke perfekt voraus, 0 = gar nicht)\n`);
