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

const cardBudget = card => {
  if (card.type === 'apex' || card.type === 'anomaly') return 306;
  if ((Number(card.gti) || 0) >= 95) return 318;
  if ((Number(card.gti) || 0) >= 88) return 312;
  if ((Number(card.gti) || 0) >= 80) return 306;
  return 300;
};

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
    const budget = values.reduce((sum, value) => sum + value, 0);
    if (budget !== cardBudget(card)) errors.push(`${label}: Budget ${budget}, erwartet ${cardBudget(card)}`);
    if (Math.max(...values) < 80) errors.push(`${label}: keine Stärke von mindestens 80`);
    if (Math.min(...values) > 40) errors.push(`${label}: keine Schwäche von höchstens 40`);
    if (values.filter(value => value >= 80).length > 2) errors.push(`${label}: mehr als zwei Werte bei 80+`);
    strongestCounts[stats[values.indexOf(Math.max(...values))]] += 1;

    if (card.passiveBuff) {
      if (!['apex', 'anomaly'].includes(card.type)) errors.push(`${label}: Aura nur für Apex/Anomaly erlaubt`);
      if (!stats.includes(card.passiveBuff.stat) || Number(card.passiveBuff.val) !== 5) errors.push(`${label}: Aura muss +5 auf eine V3-Achse geben`);
    }
  }

  const means = Object.fromEntries(stats.map(stat => [stat, cards.reduce((sum, card) => sum + card.stats[stat], 0) / cards.length]));
  const deviations = Object.fromEntries(stats.map(stat => [stat, Math.sqrt(cards.reduce((sum, card) => sum + ((card.stats[stat] - means[stat]) ** 2), 0) / cards.length)]));
  for (const stat of stats) {
    if (means[stat] < 50 || means[stat] > 54) errors.push(`${stat}: Mittelwert ${means[stat].toFixed(2)} außerhalb 50..54`);
    if (deviations[stat] < 15.95) errors.push(`${stat}: Standardabweichung ${deviations[stat].toFixed(2)} unter 16`);
    const share = strongestCounts[stat] / cards.length;
    if (share < 0.12 || share > 0.22) errors.push(`${stat}: stärkster Wert bei ${(share * 100).toFixed(1)}% statt 12..22%`);
  }

  for (let left = 0; left < stats.length; left += 1) {
    for (let right = left + 1; right < stats.length; right += 1) {
      const a = stats[left];
      const b = stats[right];
      const covariance = cards.reduce((sum, card) => sum + ((card.stats[a] - means[a]) * (card.stats[b] - means[b])), 0) / cards.length;
      const correlation = covariance / (deviations[a] * deviations[b]);
      if (correlation > 0.3) errors.push(`${a}/${b}: positive Korrelation ${correlation.toFixed(3)} über 0,30`);
    }
  }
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
    if (targetCounts[stat] < 6 || targetCounts[stat] > 7) errors.push(`${stat}: ${targetCounts[stat]} Taktiken statt 6..7`);
  }
}

if (!Array.isArray(cardsData.characters) || !Array.isArray(cardsData.effects)) {
  errors.push('cards.json muss characters[] und effects[] enthalten');
} else {
  if (cardsData.characters.length !== 173) errors.push(`Erwartet 173 Charaktere, gefunden ${cardsData.characters.length}`);
  if (cardsData.effects.length !== 41) errors.push(`Erwartet 41 Taktiken, gefunden ${cardsData.effects.length}`);
  validateCharacters(cardsData.characters);
  validateEffects(cardsData.effects);
}

for (const warning of warnings) console.warn(`WARN: ${warning}`);
for (const error of errors) console.error(`ERROR: ${error}`);
console.log(`Content V3: ${cardsData.characters?.length || 0} Charaktere, ${cardsData.effects?.length || 0} Taktiken, ${warnings.length} Warnungen, ${errors.length} Fehler.`);
if (errors.length) process.exitCode = 1;
