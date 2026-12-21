import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { getCardImageName } from '../src/logic/imageNames.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataPath = process.argv[2] ? path.resolve(process.argv[2]) : path.join(root, 'src', 'data', 'cards.json');
const cardsData = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
const stats = ['tech', 'capital', 'influence', 'intrigue', 'sabotage', 'force'];
const errors = [];
const warnings = [];


function validateIdentity(cards, kind) {
  const names = new Set();
  const ids = new Set();
  for (const [index, card] of cards.entries()) {
    const label = `${kind}[${index}]`;
    if (!card?.name?.trim()) errors.push(`${label}: name fehlt`);
    if (names.has(card.name)) errors.push(`${label}: doppelter Name "${card.name}"`);
    names.add(card.name);
    if (card.id === undefined || card.id === null || card.id === '') errors.push(`${label}: ID fehlt`);
    if (ids.has(String(card.id))) errors.push(`${label}: doppelte ID "${card.id}"`);
    ids.add(String(card.id));
    if (card.balanceVersion !== 3) errors.push(`${label} (${card.name}): balanceVersion muss 3 sein`);

    const imageName = getCardImageName(card);
    const folder = kind === 'effects' ? path.join(root, 'public', 'photos', 'effects') : path.join(root, 'public', 'photos');
    const hasImage = ['.png', '.jpg', '.jpeg', '.webp'].some(extension => fs.existsSync(path.join(folder, `${imageName}${extension}`)));
    if (!hasImage) errors.push(`${label} (${card.name}): Bild ${imageName}.{png,jpg,jpeg,webp} fehlt`);
  }
}

function validateCharacters(cards) {
  validateIdentity(cards, 'characters');
  const strongestCounts = Object.fromEntries(stats.map(stat => [stat, 0]));

  for (const [index, card] of cards.entries()) {
    const label = `characters[${index}] (${card.name})`;
    const values = stats.map(stat => Number(card.stats?.[stat]));
    for (const [statIndex, stat] of stats.entries()) {
      const value = values[statIndex];
      if (!Number.isFinite(value)) errors.push(`${label}: ${stat} ist keine Zahl`);
      else if (value < 20 || value > 92) errors.push(`${label}: ${stat}=${value} außerhalb 20..92`);
    }
    if (values.some(value => !Number.isFinite(value))) continue;
    if (values.some(value => !Number.isInteger(value))) errors.push(`${label}: Werte müssen ganze Zahlen sein`);
    // Werte sind seit V4 plausibel statt budgetiert: unterschiedliche Gesamtstärke ist gewollt
    // und wird über die GTI sichtbar. Geprüft wird nur, dass die GTI dazu passt.
    if (!Number.isFinite(Number(card.gti))) errors.push(`${label}: GTI fehlt`);
    strongestCounts[stats[values.indexOf(Math.max(...values))]] += 1;

    if (card.passiveBuff) {
      if (!['apex', 'anomaly'].includes(card.type)) errors.push(`${label}: Aura nur für Apex/Anomaly erlaubt`);
      if (!stats.includes(card.passiveBuff.stat) || !(Number(card.passiveBuff.val) >= 5 && Number(card.passiveBuff.val) <= 12)) errors.push(`${label}: Aura muss +5 bis +12 auf eine V3-Achse geben`);
    }
  }

  // Jede Achse muss als stärkster Wert vorkommen (Hinweis, kein Fehler)
  for (const stat of stats) {
    const share = strongestCounts[stat] / cards.length;
    if (share < 0.02) warnings.push(`${stat}: nur bei ${(share * 100).toFixed(1)}% der Karten der stärkste Wert`);
  }

  // GTI muss die Stärke widerspiegeln: höhere GTI = stärkere Spitzenwerte
  const power = card => {
    const v = stats.map(stat => card.stats[stat]).sort((a, b) => b - a);
    return 0.6 * ((v[0] + v[1] + v[2]) / 3) + 0.4 * (v.reduce((a, b) => a + b, 0) / 6);
  };
  const pairs = cards.map(card => [Number(card.gti), power(card)]);
  const mean = list => list.reduce((a, b) => a + b, 0) / list.length;
  const mx = mean(pairs.map(p => p[0])), my = mean(pairs.map(p => p[1]));
  const cov = mean(pairs.map(([x, y]) => (x - mx) * (y - my)));
  const sx = Math.sqrt(mean(pairs.map(([x]) => (x - mx) ** 2))), sy = Math.sqrt(mean(pairs.map(([, y]) => (y - my) ** 2)));
  const correlation = cov / (sx * sy);
  if (correlation < 0.8) warnings.push(`GTI passt nur schwach zur Kartenstärke (r = ${correlation.toFixed(2)})`);
}

function validateEffects(effects) {
  validateIdentity(effects, 'effects');
  const targetCounts = Object.fromEntries(stats.map(stat => [stat, 0]));
  for (const [index, effect] of effects.entries()) {
    const label = `effects[${index}] (${effect.name})`;
    if (!stats.includes(effect.targetStat)) errors.push(`${label}: ungültige Zielachse "${effect.targetStat}"`);
    else targetCounts[effect.targetStat] += 1;
    if (![1, 2, 3].includes(Number(effect.energyCost))) errors.push(`${label}: energyCost muss 1, 2 oder 3 sein`);
    const expectedBonus = { 1: 6, 2: 10, 3: 14 }[effect.energyCost];
    if (Number(effect.bonus) !== expectedBonus) errors.push(`${label}: Bonus ${effect.bonus}, erwartet ${expectedBonus}`);
    if (Number(effect.synergyBonus) !== 6) errors.push(`${label}: synergyBonus muss 6 sein`);
    if (stats.some(stat => Number(effect.stats?.[stat]) !== 0)) errors.push(`${label}: Taktik-Stats müssen 0 sein`);
  }
  for (const stat of stats) {
    const share = targetCounts[stat] / effects.length;
    if (effects.length && (share < 0.05 || share > 0.35)) {
      warnings.push(`${stat}: ${targetCounts[stat]} von ${effects.length} Taktiken (${(share * 100).toFixed(1)}%) zielen auf diese Achse`);
    }
  }
}

if (!Array.isArray(cardsData.characters) || !Array.isArray(cardsData.effects)) {
  errors.push('cards.json muss characters[] und effects[] enthalten');
} else {
  if (cardsData.characters.length < 173) errors.push(`Mindestens 173 Charaktere erwartet, gefunden ${cardsData.characters.length}`);
  if (!cardsData.effects.length) errors.push('Mindestens eine Taktik wird erwartet');
  validateCharacters(cardsData.characters);
  validateEffects(cardsData.effects);
}

for (const warning of warnings) console.warn(`WARN: ${warning}`);
for (const error of errors) console.error(`ERROR: ${error}`);
console.log(`Content V3: ${cardsData.characters?.length || 0} Charaktere, ${cardsData.effects?.length || 0} Taktiken, ${warnings.length} Warnungen, ${errors.length} Fehler.`);
if (errors.length) process.exitCode = 1;
