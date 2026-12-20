import fs from 'node:fs';

const file = process.argv[2] || new URL('../src/data/cards.json', import.meta.url);
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
const oldStats = ['tech', 'finance', 'manipulation', 'erosion', 'kingmaking', 'system', 'arsenal', 'legitimacy'];
const stats = ['tech', 'capital', 'influence', 'intrigue', 'sabotage', 'force'];

const effectStats = new Map([
  ['Troll-Armee', 'sabotage'],
  ['Schmiergeld', 'intrigue'],
  ['Erpressung', 'force'],
  ['Fake News', 'influence'],
  ['Söldner', 'force'],
  ['Leopard 2 Panzer', 'force'],
  ['Propaganda-Netz', 'influence'],
  ['Schwarze Kassen', 'capital'],
  ['Zero-Day Exploit', 'tech'],
  ['Kompromat-Akte', 'intrigue'],
  ['Bot-Netzwerk', 'sabotage'],
  ['Lobby-Gelder', 'intrigue'],
  ['Börsen-Crash', 'sabotage'],
  ['UN-Veto', 'influence'],
  ['Cyber-Ransomware', 'capital'],
  ['Atombombe', 'force'],
  ['Epstein Files', 'intrigue'],
  ['Apfel', 'tech'],
  ['Ledger', 'capital'],
  ['GPU-Priorisierung', 'tech'],
  ['Charisma-Offensive', 'influence'],
  ['Spenden-Gala', 'capital'],
  ['Schatten-Kabinett', 'intrigue'],
  ['Klickfarmen', 'influence'],
  ['Patentsperre', 'tech'],
  ['Guerilla-Marketing', 'influence'],
  ['Deep Blue Update', 'tech'],
  ['Leerverkäufe', 'capital'],
  ['Kulturkampf', 'sabotage'],
  ['Staatsbesuch', 'intrigue'],
  ['Blackwater-Eskorte', 'force'],
  ['Algorithmus-Bias', 'sabotage'],
  ['Steueroasen-Leak', 'sabotage'],
  ['KI-Singularität', 'tech'],
  ['Zentralbank-Druckerei', 'capital'],
  ['Vatikan-Segen', 'influence'],
  ['Flugzeugträger-Gruppe', 'force'],
  ['Königsmacher-Dekret', 'intrigue'],
  ['Globaler Blackout', 'sabotage'],
  ['Neuralink-Kollektiv', 'tech'],
  ['Kartell-Monopol', 'capital'],
]);

function rawStats(card) {
  return {
    tech: Number(card.tech) || 0,
    capital: Number(card.finance) || 0,
    influence: (0.65 * (Number(card.manipulation) || 0)) + (0.35 * (Number(card.legitimacy) || 0)),
    intrigue: (0.65 * (Number(card.kingmaking) || 0)) + (0.2 * (Number(card.manipulation) || 0)) + (0.15 * (Number(card.system) || 0)),
    sabotage: (0.65 * (Number(card.erosion) || 0)) + (0.35 * (Number(card.system) || 0)),
    force: Number(card.arsenal) || 0,
  };
}

// Karten mit Spielwerten aus dem Sheet ("Spiel Tech" … "Spiel Gewalt") werden 1:1 übernommen.
// Nur Karten ohne diese Spalten laufen noch durch die alte Umrechnung der 8 Werte.
const sheetCharacters = data.characters.filter(card => card.gameStats);
const rawCharacters = data.characters.filter(card => !card.gameStats).map(card => ({ card, raw: rawStats(card) }));
const sortedByStat = Object.fromEntries(stats.map(stat => [
  stat,
  rawCharacters.map(entry => entry.raw[stat]).sort((a, b) => a - b),
]));

function percentile(stat, value) {
  const sorted = sortedByStat[stat];
  const first = sorted.findIndex(candidate => candidate >= value);
  const low = first === -1 ? sorted.length - 1 : first;
  let high = low;
  while (high + 1 < sorted.length && sorted[high + 1] === value) high += 1;
  return ((low + high) / 2) / (sorted.length - 1);
}

function cardBudget(card) {
  if (card.type === 'apex' || card.type === 'anomaly') return 306;
  if ((Number(card.gti) || 0) >= 95) return 318;
  if ((Number(card.gti) || 0) >= 88) return 312;
  if ((Number(card.gti) || 0) >= 80) return 306;
  return 300;
}

function fitBudget(entry) {
  const ranked = stats
    .map(stat => ({ stat, percentile: percentile(stat, entry.raw[stat]) }))
    .sort((a, b) => b.percentile - a.percentile || stats.indexOf(a.stat) - stats.indexOf(b.stat));
  const primary = ranked[0].stat;
  const weakness = ranked.at(-1).stat;
  const topTwo = new Set(ranked.slice(0, 2).map(item => item.stat));
  const values = Object.fromEntries(ranked.map(({ stat, percentile: value }) => [
    stat,
    Math.round(20 + (72 * value)),
  ]));

  values[primary] = Math.max(80, values[primary]);
  values[weakness] = Math.min(40, values[weakness]);
  for (const stat of stats) {
    values[stat] = Math.min(topTwo.has(stat) ? 88 : 79, values[stat]);
  }

  const target = cardBudget(entry.card);
  let delta = target - stats.reduce((sum, stat) => sum + values[stat], 0);
  const addOrder = ranked.map(item => item.stat);
  const subtractOrder = [...addOrder].reverse();
  let guard = 0;
  while (delta !== 0 && guard < 10_000) {
    const order = delta > 0 ? addOrder : subtractOrder;
    let changed = false;
    for (const stat of order) {
      if (delta === 0) break;
    // Einzelspitzen sind für alle Seltenheiten gleich gedeckelt; höhere
    // Seltenheit investiert ihr Zusatzbudget in Flexibilität.
    const max = stat === weakness ? 40 : (topTwo.has(stat) ? 88 : 79);
      const min = stat === primary ? 80 : 20;
      if (delta > 0 && values[stat] < max) {
        values[stat] += 1;
        delta -= 1;
        changed = true;
      } else if (delta < 0 && values[stat] > min) {
        values[stat] -= 1;
        delta += 1;
        changed = true;
      }
    }
    if (!changed) throw new Error(`Budget ${target} kann für ${entry.card.name} nicht verteilt werden.`);
    guard += 1;
  }
  return Object.fromEntries(stats.map(stat => [stat, values[stat]]));
}

const legacyPassiveMap = {
  tech: 'tech',
  finance: 'capital',
  manipulation: 'influence',
  legitimacy: 'influence',
  kingmaking: 'intrigue',
  shadow: 'influence',
  erosion: 'sabotage',
  system: 'sabotage',
  arsenal: 'force',
};

function strongestStat(card) {
  return stats.reduce((best, stat) => (
    card.stats[stat] > card.stats[best] ? stat : best
  ), stats[0]);
}

function rebalanceSignatureAxes(cards, rawEntries) {
  const minimum = Math.ceil(cards.length * 0.12);
  const rawByName = new Map(rawEntries.map(entry => [entry.card.name, entry.raw]));
  const counts = Object.fromEntries(stats.map(stat => [stat, 0]));
  for (const card of cards) counts[strongestStat(card)] += 1;

  for (const target of stats) {
    while (counts[target] < minimum) {
      const candidate = cards
        .filter(card => {
          const current = strongestStat(card);
          return current !== target && counts[current] > minimum;
        })
        .map(card => {
          const current = strongestStat(card);
          const raw = rawByName.get(card.name);
          return { card, current, gap: raw[current] - raw[target] };
        })
        .sort((a, b) => a.gap - b.gap || a.card.name.localeCompare(b.card.name))[0];
      if (!candidate) throw new Error(`Signaturquote für ${target} kann nicht erreicht werden.`);
      const oldTarget = candidate.card.stats[target];
      candidate.card.stats[target] = candidate.card.stats[candidate.current];
      candidate.card.stats[candidate.current] = oldTarget;
      counts[candidate.current] -= 1;
      counts[target] += 1;
    }
  }
  return cards;
}

const migratedCharacters = rawCharacters.map(entry => {
  const next = { ...entry.card, balanceVersion: 3, stats: fitBudget(entry) };
  for (const stat of oldStats) delete next[stat];
  if (next.passiveBuff) {
    next.passiveBuff = {
      stat: legacyPassiveMap[next.passiveBuff.stat] || next.passiveBuff.stat,
      val: Math.round((Number(next.passiveBuff.val) || 10) / 2),
    };
  }
  return next;
});

// Simulation-calibrated specialist smoothing. Budgets remain unchanged; only
// a few overly decisive single-axis profiles trade peak power for flexibility.
const tuningMoves = [
  ['Joe Biden', 'force', 'capital', 6],
  ['Pope Francis II.', 'sabotage', 'influence', 6],
  ['Pope Francis II.', 'capital', 'influence', 3],
  ['Alex Jones', 'sabotage', 'influence', 6],
  ['Taylor Swift', 'influence', 'tech', 6],
  ['Pope Francis II.', 'capital', 'sabotage', 1],
  ['Grigori Rasputin', 'sabotage', 'influence', 4],
  ['Grigori Rasputin', 'intrigue', 'influence', 2],
  ['Abigail Johnson', 'capital', 'force', 4],
  ['Demis Hassabis', 'tech', 'intrigue', 4],
  ['Demis Hassabis', 'tech', 'intrigue', 2],
];
for (const [name, from, to, amount] of tuningMoves) {
  const card = migratedCharacters.find(candidate => candidate.name === name);
  if (!card) continue;
  card.stats[from] -= amount;
  card.stats[to] += amount;
}
const merkel = migratedCharacters.find(card => card.name === 'Angela Merkel');
if (merkel) [merkel.stats.intrigue, merkel.stats.force] = [merkel.stats.force, merkel.stats.intrigue];
const rebalanced = migratedCharacters.length ? rebalanceSignatureAxes(migratedCharacters, rawCharacters) : [];

const fromSheet = sheetCharacters.map(card => {
  const next = { ...card, balanceVersion: 3, stats: { ...card.gameStats } };
  delete next.gameStats;
  for (const stat of oldStats) delete next[stat];
  if (next.passiveBuff) {
    // Aura = halber PassiveVal aus dem Sheet (20 → +10, 15 → +8)
    next.passiveBuff = { stat: legacyPassiveMap[next.passiveBuff.stat] || next.passiveBuff.stat, val: Math.round((Number(next.passiveBuff.val) || 10) / 2) };
  }
  return next;
});
// Reihenfolge wie im Sheet beibehalten
const byName = new Map([...rebalanced, ...fromSheet].map(card => [card.name, card]));
data.characters = data.characters.map(card => byName.get(card.name));

data.effects = data.effects.map(effect => {
  const oldCost = Number(effect.cost) || 0;
  const energyCost = oldCost <= 2 ? 1 : oldCost <= 4 ? 2 : 3;
  const bonus = oldCost <= 2 ? 6 : oldCost <= 4 ? 10 : 14;
  const next = {
    ...effect,
    balanceVersion: 3,
    stats: Object.fromEntries(stats.map(stat => [stat, 0])),
    targetStat: effectStats.get(effect.name),
    energyCost,
    bonus,
    synergyBonus: 6,
  };
  for (const stat of oldStats) delete next[stat];
  delete next.stat;
  delete next.cost;
  delete next.buffPercent;
  if (!next.targetStat) throw new Error(`Keine V3-Achse für Taktik ${effect.name}.`);
  return next;
});

fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
console.log(`Combat V3: ${data.characters.length} Charaktere und ${data.effects.length} Taktiken migriert.`);
