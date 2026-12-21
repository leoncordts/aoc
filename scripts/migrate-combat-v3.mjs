import fs from 'node:fs';

const file = process.argv[2] || new URL('../src/data/cards.json', import.meta.url);
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
const gameStats = ['tech', 'capital', 'influence', 'intrigue', 'sabotage', 'force'];
const validStats = new Set(gameStats);

data.characters = data.characters.map(card => {
  if (!card.gameStats) throw new Error(`Keine sechs Spielwerte für ${card.name}.`);
  const invalid = gameStats.filter(stat => {
    const value = card.gameStats[stat];
    return !Number.isInteger(value) || value < 20 || value > 92;
  });
  if (invalid.length) throw new Error(`Ungültige Spielwerte für ${card.name}: ${invalid.join(', ')}.`);

  const next = { ...card, balanceVersion: 3, stats: Object.fromEntries(gameStats.map(stat => [stat, card.gameStats[stat]])) };
  delete next.gameStats;
  if (next.passiveBuff) {
    if (!validStats.has(next.passiveBuff.stat) || !(Number(next.passiveBuff.val) > 0)) {
      throw new Error(`Ungültiger Apex-Bonus für ${card.name}.`);
    }
    next.passiveBuff = { stat: next.passiveBuff.stat, val: Number(next.passiveBuff.val) };
  }
  return next;
});

data.effects = data.effects.map(effect => {
  if (!validStats.has(effect.stat)) throw new Error(`Ungültiger Bonus-Zielwert für Taktik ${effect.name}.`);
  const cost = Number(effect.cost);
  if (!Number.isFinite(cost) || cost <= 0) throw new Error(`Ungültige Kosten für Taktik ${effect.name}.`);
  const energyCost = cost <= 2 ? 1 : cost <= 4 ? 2 : 3;
  const bonus = cost <= 2 ? 6 : cost <= 4 ? 10 : 14;
  const next = {
    ...effect,
    balanceVersion: 3,
    stats: Object.fromEntries(gameStats.map(stat => [stat, 0])),
    targetStat: effect.stat,
    energyCost,
    bonus,
    synergyBonus: 6,
  };
  delete next.stat;
  delete next.cost;
  return next;
});

fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
console.log(`Combat V3: ${data.characters.length} Charaktere und ${data.effects.length} Taktiken migriert.`);
