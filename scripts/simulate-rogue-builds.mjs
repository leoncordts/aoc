import fs from 'node:fs';
import { ROGUE_BUILD_AUGMENTS, ROGUE_BUILD_PATHS } from '../src/logic/roguelikeEngine.js';
import { createBuildDeck, measureBuildCoverage, measureRewardOffers, simulateBuildDuel } from './lib/rogue-build-simulation.mjs';

const data = JSON.parse(fs.readFileSync(new URL('../src/data/cards.json', import.meta.url), 'utf8'));
const samples = Math.max(1, Math.trunc(Number(process.argv[2]) || 120));
const statBonusOverride = process.argv[3] === undefined || process.argv[3] === '-' ? null : Number(process.argv[3]);
if (statBonusOverride !== null && (!Number.isInteger(statBonusOverride) || statBonusOverride < 1 || statBonusOverride > 15)) {
  throw new Error('Der optionale Testbonus muss eine ganze Zahl zwischen 1 und 15 sein.');
}
const hp = process.argv[4] === undefined ? 180 : Number(process.argv[4]);
if (!Number.isInteger(hp) || hp < 1 || hp > 500) throw new Error('HP müssen zwischen 1 und 500 liegen.');
const seed = 0xa0c2026;
const byId = new Map(ROGUE_BUILD_AUGMENTS.map(augment => [augment.id, augment]));
const round = value => Number(value.toFixed(2));
const percent = (value, total) => round(value * 100 / total);
const builds = ROGUE_BUILD_PATHS.map(path => ({
  ...path,
  statAugment: statBonusOverride === null ? byId.get(path.statAugmentId) : { ...byId.get(path.statAugmentId), val: statBonusOverride },
  factionAugment: byId.get(path.factionAugmentId),
}));

// Jeder Vergleich wird mit vertauschten Seiten wiederholt.
let unfinishedDuels = 0;
let totalDuels = 0;
function pairedScore(left, right, matchSeed) {
  let score = 0;
  for (const swapped of [false, true]) {
    const result = simulateBuildDuel({ players: swapped ? [right, left] : [left, right], seed: matchSeed, hp });
    totalDuels += 1;
    if (!result.finished) unfinishedDuels += 1;
    score += result.winner === null ? 0.5 : result.winner === (swapped ? 1 : 0) ? 1 : 0;
  }
  return score;
}

const results = [];
for (const build of builds) {
  const scores = { stat: 0, faction: 0, both: 0 };
  const coverage = { stat: 0, faction: 0, both: 0 };
  const gains = { stat: 0, faction: 0, both: 0 };
  for (let index = 0; index < samples; index += 1) {
    const deck = createBuildDeck(data, build, `${seed}:${index}`);
    const variants = { stat: [build.statAugment], faction: [build.factionAugment], both: [build.statAugment, build.factionAugment] };
    for (const [variant, augments] of Object.entries(variants)) {
      scores[variant] += pairedScore({ deck, augments }, { deck }, `${seed}:duel:${index}`);
      const measurement = measureBuildCoverage({ deck, augments, seed: `${seed}:${index}`, samples: 7 });
      coverage[variant] += measurement.improved;
      gains[variant] += measurement.meanGain;
    }
  }
  results.push({ build: build.name,
    winRateVsSameDeck: Object.fromEntries(Object.entries(scores).map(([key, value]) => [key, percent(value, samples * 2)])),
    improvedBestAttack: Object.fromEntries(Object.entries(coverage).map(([key, value]) => [key, percent(value, samples * 7)])),
    meanAttackGain: Object.fromEntries(Object.entries(gains).map(([key, value]) => [key, round(value / samples)])),
  });
}

const matches = [];
for (let left = 0; left < builds.length; left += 1) {
  for (let right = left + 1; right < builds.length; right += 1) {
    let score = 0;
    let baseline = 0;
    for (let index = 0; index < samples; index += 1) {
      const a = builds[left];
      const b = builds[right];
      const first = { deck: createBuildDeck(data, a, `${seed}:${index}`), augments: [a.statAugment, a.factionAugment] };
      const second = { deck: createBuildDeck(data, b, `${seed}:${index}`), augments: [b.statAugment, b.factionAugment] };
      const matchSeed = `${seed}:duel:${index}`;
      score += pairedScore(first, second, matchSeed);
      baseline += pairedScore({ deck: first.deck }, { deck: second.deck }, matchSeed);
    }
    matches.push({ left: builds[left].name, right: builds[right].name,
      leftWinRate: percent(score, samples * 2), baselineLeftWinRate: percent(baseline, samples * 2) });
  }
}

const conditional = [];
for (const count of [0, 1, 2, 3]) {
  let improved = 0;
  for (const build of builds) {
    for (let index = 0; index < samples; index += 1) {
      const deck = createBuildDeck(data, build, `${seed}:${index}`, count);
      improved += measureBuildCoverage({ deck, augments: [build.factionAugment], seed: `${seed}:${index}`, samples: 1 }).improved;
    }
  }
  conditional.push({ factionCards: count, improvedBestAttack: percent(improved, samples * builds.length) });
}

const sectorCoverage = ['TECH', 'FINANCE', 'SHADOW', 'HEGEMONY'].map(id => {
  const paths = [];
  const count = Math.min(samples, 100);
  for (const build of builds) {
    let stat = 0;
    let faction = 0;
    for (let index = 0; index < count; index += 1) {
      const deck = createBuildDeck(data, build, `${seed}:${index}`);
      for (const [kind, augment] of [['stat', build.statAugment], ['faction', build.factionAugment]]) {
        const result = measureBuildCoverage({ deck, augments: [augment], seed: `${seed}:${index}`, samples: 7, sectorFaction: { id } });
        if (kind === 'stat') stat += result.improved;
        else faction += result.improved;
      }
    }
    paths.push({ build: build.name, stat: percent(stat, count * 7), faction: percent(faction, count * 7) });
  }
  return { sector: id, improvedBestAttack: paths };
});

const rewards = [];
for (const ownedPair of [false, true]) {
  let automaticWithoutValue = 0;
  let choicesWithoutValue = 0;
  let draws = 0;
  for (const build of builds) {
    for (let index = 0; index < samples; index += 1) {
      const deck = createBuildDeck(data, build, `${seed}:${index}`);
      const result = measureRewardOffers({ deck, augments: ROGUE_BUILD_AUGMENTS,
        owned: ownedPair ? [build.statAugment, build.factionAugment] : [], seed: `${seed}:reward:${index}`, samples: 5 });
      automaticWithoutValue += result.automaticWithoutValue;
      choicesWithoutValue += result.choicesWithoutValue;
      draws += result.samples;
    }
  }
  rewards.push({ ownedPair, draws, automaticWithoutValue: percent(automaticWithoutValue, draws),
    choicesWithoutValue: percent(choicesWithoutValue, draws) });
}
const balanceFlags = [];
if (samples >= 100) {
  for (const result of results) {
    for (const variant of ['stat', 'faction', 'both']) {
      if (result.improvedBestAttack[variant] < 15) balanceFlags.push(`${result.build}: ${variant} verbessert weniger als 15 % der besten Angriffe.`);
    }
  }
  for (const match of matches) {
    const delta = match.leftWinRate - match.baselineLeftWinRate;
    if ((match.leftWinRate < 35 && delta <= -10) || (match.leftWinRate > 65 && delta >= 10)) {
      balanceFlags.push(`${match.left} gegen ${match.right}: ${match.leftWinRate} % (Basis ${match.baselineLeftWinRate} %).`);
    }
  }
}
console.log(JSON.stringify({ samplesPerComparison: samples, seed, hp, statBonusOverride, totalDuels, unfinishedDuels,
  note: 'Pro Vergleich zwei gespiegelte Kämpfe je Seed. Prozentwerte, synthetische Decks und identische Auswahlpolitik.',
  builds: results, matchups: matches, factionCoverage: conditional, sectorCoverage, rewardOffers: rewards, balanceFlags }, null, 2));
if (balanceFlags.length && statBonusOverride === null) process.exitCode = 1;
