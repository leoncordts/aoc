import fs from 'node:fs';
import { calculateCombatValue, getActionCost, STAT_KEYS } from '../src/logic/combatEngine.js';
import { createSeededRandom } from '../src/logic/random.js';
import { CRISIS_EVENTS, getCrisisActionCost, getCrisisAdjustedValue } from '../src/logic/crisisEngine.js';

const cards = JSON.parse(fs.readFileSync(new URL('../src/data/cards.json', import.meta.url), 'utf8'));
const characters = cards.characters;
const tactics = cards.effects;
const samples = Math.max(1000, Number(process.argv[2]) || 25000);
const random = createSeededRandom(0xc21515, 'crisis-balance');
const pick = list => list[Math.floor(random() * list.length)];
const report = CRISIS_EVENTS.map(event => {
  let valueDelta = 0;
  let costDelta = 0;
  let affectedValues = 0;
  let affectedCosts = 0;
  let matchedSignatures = 0;
  for (let index = 0; index < samples; index += 1) {
    const card = pick(characters);
    const category = event.stat;
    const attacker = random() < 0.5;
    const effect = random() < 0.5 ? pick(tactics.filter(item => item.targetStat === category)) : null;
    const baseValue = calculateCombatValue({ card, category, effect });
    const crisisValue = getCrisisAdjustedValue({ value: baseValue, category, effect, card, isAttacker: attacker, activeCrisis: event });
    valueDelta += crisisValue - baseValue;
    if (crisisValue !== baseValue) affectedValues += 1;
    if (effect && event.kind.includes('tactic-surcharge')) {
      const base = getActionCost({ action: 'std', category, effect });
      const crisis = getCrisisActionCost({ activeCrisis: event, category, effect, baseCost: base });
      costDelta += crisis - base;
      if (crisis !== base) affectedCosts += 1;
    }
    if (event.kind === 'signature-lock' && effect && calculateCombatValue({ card, category, effect }) > calculateCombatValue({ card, category, effect: { ...effect, syn: [] } })) matchedSignatures += 1;
  }
  return {
    crisis: event.name,
    stat: event.stat,
    meanValueDelta: Number((valueDelta / samples).toFixed(2)),
    affectedValuePct: Number((affectedValues / samples * 100).toFixed(1)),
    meanTacticCostDelta: Number((costDelta / samples).toFixed(2)),
    affectedTacticPct: Number((affectedCosts / samples * 100).toFixed(1)),
    matchedSignatureSamples: matchedSignatures,
  };
});
if (report.some(row => Math.abs(row.meanValueDelta) > 5 || row.meanTacticCostDelta > 2)) process.exitCode = 1;
console.log(JSON.stringify({ samplesPerCrisis: samples, seed: '0xc21515', report }, null, 2));
