import fs from 'node:fs';
import {
  ACTION_COSTS,
  STAT_KEYS,
  calculateCombatValue,
  getActionCost,
  getEnergyAfterPhase,
  resolveClashDamage,
} from '../src/logic/combatEngine.js';
import { createSeededRandom } from '../src/logic/random.js';
import { getAIDefenseAction } from '../src/logic/gameLogic.js';

const cardsPath = process.argv[3] || new URL('../src/data/cards.json', import.meta.url);
const cardsData = JSON.parse(fs.readFileSync(cardsPath, 'utf8'));
const duelCount = Math.max(50_000, Number(process.argv[2]) || 50_000);
const characters = cardsData.characters.map(card => ({ ...card, level: 1 }));
const tactics = cardsData.effects.map(card => ({ ...card, level: 1 }));

const metrics = {
  firstWins: 0,
  clashes: [],
  stats: Object.fromEntries(STAT_KEYS.map(stat => [stat, 0])),
  actions: Object.fromEntries(['std', 'allin', 'block', 'konter', 'erholen'].map(action => [action, 0])),
  cards: new Map(characters.map(card => [String(card.id), { name: card.name, games: 0, wins: 0 }])),
};

const drawUnique = (pool, count, random) => {
  const indices = pool.map((_, index) => index);
  for (let index = indices.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1));
    [indices[index], indices[target]] = [indices[target], indices[index]];
  }
  return indices.slice(0, count).map(index => pool[index]);
};

function makePlayer(random) {
  const deck = drawUnique(characters, 12, random);
  const tacticDeck = drawUnique(tactics, 3, random);
  return {
    hp: 120,
    energy: 6,
    hand: deck.slice(0, 3),
    draw: deck.slice(3),
    discard: [],
    tactic: tacticDeck[0],
    tacticDraw: tacticDeck.slice(1),
    lastStat: null,
    roster: deck,
  };
}

function rotateCard(player, cardIndex) {
  const [used] = player.hand.splice(cardIndex, 1);
  player.discard.push(used);
  if (!player.draw.length) {
    player.draw = player.discard;
    player.discard = [];
  }
  if (player.draw.length) player.hand.push(player.draw.shift());
}

function consumeTactic(player) {
  player.tactic = player.tacticDraw.shift() || null;
}

function chooseAttack(player) {
  let best = null;
  for (let cardIndex = 0; cardIndex < player.hand.length; cardIndex += 1) {
    for (const stat of STAT_KEYS) {
      if (stat === player.lastStat) continue;
      const tactic = player.tactic?.targetStat === stat ? player.tactic : null;
      const value = calculateCombatValue({ card: player.hand[cardIndex], category: stat, effect: tactic });
      const tacticCost = tactic?.energyCost || 0;
      const score = value - (tacticCost * 2);
      if (!best || score > best.score) best = { cardIndex, stat, tactic, value, score };
    }
  }
  return best;
}

// Verteidiger wie im Spiel: Er kennt den Angriffswert nicht. Er nimmt seine stärkste
// Karte für den angegriffenen Wert und entscheidet blind (dieselbe Logik wie die KI, Stufe 3).
function chooseDefense(player, stat, _attackerValue, attackerAction) {
  const tacticFor = player.tactic?.targetStat === stat ? player.tactic : null;
  let best = null;
  for (let cardIndex = 0; cardIndex < player.hand.length; cardIndex += 1) {
    const value = calculateCombatValue({ card: player.hand[cardIndex], category: stat, effect: tacticFor });
    if (!best || value > best.value) best = { cardIndex, value };
  }
  let action = getAIDefenseAction({ aVal: best.value, aEP: player.energy, difficulty: 3, attackerAction, pHP: 120 });
  let effect = tacticFor && player.energy >= getActionCost({ action, category: stat, effect: tacticFor }) ? tacticFor : null;
  if (player.energy < getActionCost({ action, category: stat, effect })) action = 'block';
  if (effect && player.energy < getActionCost({ action, category: stat, effect })) effect = null;
  const value = calculateCombatValue({ card: player.hand[best.cardIndex], category: stat, effect });
  return { cardIndex: best.cardIndex, tactic: effect, value, action, cost: getActionCost({ action, category: stat, effect }) };
}

for (let duel = 0; duel < duelCount; duel += 1) {
  const random = createSeededRandom(0xa0c2026, duel);
  const players = [makePlayer(random), makePlayer(random)];
  let attackerIndex = 0;
  let clashes = 0;

  for (let phase = 0; phase < 100 && players[0].hp > 0 && players[1].hp > 0; phase += 1) {
    const attacker = players[attackerIndex];
    const defender = players[1 - attackerIndex];
    const move = chooseAttack(attacker);
    if (!move || attacker.energy < ACTION_COSTS.std) {
      metrics.actions.erholen += 1;
      attacker.energy = getEnergyAfterPhase({ energy: attacker.energy, recovered: true });
      defender.energy = getEnergyAfterPhase({ energy: defender.energy });
      rotateCard(attacker, move?.cardIndex || 0);
      attackerIndex = 1 - attackerIndex;
      continue;
    }

    let attackerAction = attacker.energy >= getActionCost({ action: 'allin', category: move.stat, effect: move.tactic }) && move.value >= 76
      ? 'allin'
      : 'std';
    let attackerTactic = move.tactic;
    let attackCost = getActionCost({ action: attackerAction, category: move.stat, effect: attackerTactic });
    if (attacker.energy < attackCost) {
      attackerTactic = null;
      attackCost = getActionCost({ action: attackerAction, category: move.stat });
    }
    if (attacker.energy < attackCost) {
      attackerAction = 'std';
      attackCost = ACTION_COSTS.std;
      attackerTactic = null;
    }
    const attackerValue = calculateCombatValue({ card: attacker.hand[move.cardIndex], category: move.stat, effect: attackerTactic });
    const defense = chooseDefense(defender, move.stat, attackerValue, attackerAction);
    const result = resolveClashDamage({
      attackerValue,
      defenderValue: defense.value,
      attackerAction,
      defenderAction: defense.action,
    });

    attacker.hp = Math.max(0, attacker.hp - result.damageToAttacker);
    defender.hp = Math.max(0, defender.hp - result.damageToDefender);
    attacker.energy = getEnergyAfterPhase({ energy: attacker.energy, spent: attackCost });
    defender.energy = getEnergyAfterPhase({ energy: defender.energy, spent: defense.cost });
    attacker.lastStat = move.stat;
    metrics.stats[move.stat] += 1;
    metrics.actions[attackerAction] += 1;
    metrics.actions[defense.action] += 1;
    clashes += 1;

    if (attackerTactic) consumeTactic(attacker);
    if (defense.tactic) consumeTactic(defender);
    rotateCard(attacker, move.cardIndex);
    rotateCard(defender, defense.cardIndex);
    attackerIndex = 1 - attackerIndex;
  }

  const winner = players[0].hp === players[1].hp ? (random() < 0.5 ? 0 : 1) : (players[0].hp > players[1].hp ? 0 : 1);
  if (winner === 0) metrics.firstWins += 1;
  metrics.clashes.push(clashes);
  for (const [playerIndex, player] of players.entries()) {
    for (const card of player.roster) {
      const record = metrics.cards.get(String(card.id));
      record.games += 1;
      if (playerIndex === winner) record.wins += 1;
    }
  }
}

metrics.clashes.sort((a, b) => a - b);
const percentile = value => metrics.clashes[Math.min(metrics.clashes.length - 1, Math.floor(metrics.clashes.length * value))];
const totalStatPicks = Object.values(metrics.stats).reduce((sum, value) => sum + value, 0);
const totalActions = Object.values(metrics.actions).reduce((sum, value) => sum + value, 0);
const usedCards = [...metrics.cards.values()].filter(card => card.games >= 5_000);
// Seit Kartenwerte V4 sind Karten unterschiedlich stark (plausibel statt budgetiert).
// Balance heißt: keine Karte übermächtig oder nutzlos, und die GTI sagt die Stärke voraus.
const outliers = usedCards.filter(card => card.wins / card.games < 0.38 || card.wins / card.games > 0.62);
const gtiByName = new Map(characters.map(card => [card.name, Number(card.gti) || 0]));
const gtiPairs = usedCards.map(card => [gtiByName.get(card.name), card.wins / card.games]);
const avg = list => list.reduce((a, b) => a + b, 0) / list.length;
const gx = avg(gtiPairs.map(p => p[0])), gy = avg(gtiPairs.map(p => p[1]));
const gtiCorrelation = avg(gtiPairs.map(([x, y]) => (x - gx) * (y - gy)))
  / Math.sqrt(avg(gtiPairs.map(([x]) => (x - gx) ** 2)) * avg(gtiPairs.map(([, y]) => (y - gy) ** 2)));
const firstWinRate = metrics.firstWins / duelCount;
const summary = {
  duels: duelCount,
  firstPlayerWinRate: Number((firstWinRate * 100).toFixed(2)),
  medianClashes: percentile(0.5),
  p90Clashes: percentile(0.9),
  statPickRate: Object.fromEntries(STAT_KEYS.map(stat => [stat, Number(((metrics.stats[stat] / totalStatPicks) * 100).toFixed(2))])),
  actionRate: Object.fromEntries(Object.entries(metrics.actions).map(([action, count]) => [action, Number(((count / totalActions) * 100).toFixed(2))])),
  cardsWith5000Games: usedCards.length,
  gtiWinRateCorrelation: Number(gtiCorrelation.toFixed(2)),
  cardWinRateOutliers: outliers.slice(0, 20).map(card => ({ name: card.name, games: card.games, winRate: Number(((card.wins / card.games) * 100).toFixed(2)) })),
};

console.log(JSON.stringify(summary, null, 2));

const violations = [];
if (firstWinRate < 0.47 || firstWinRate > 0.53) violations.push('Erstspielerquote außerhalb 47–53%');
if (summary.medianClashes < 7 || summary.medianClashes > 9) violations.push(`Median ist ${summary.medianClashes} statt 7–9`);
if (summary.p90Clashes > 12) violations.push(`P90 ist ${summary.p90Clashes} statt höchstens 12`);
for (const [stat, rate] of Object.entries(summary.statPickRate)) if (rate < 5 || rate > 32) violations.push(`${stat}-Pickrate ${rate}%`);
for (const [action, rate] of Object.entries(summary.actionRate)) if (rate > 70) violations.push(`${action}-Nutzung ${rate}%`);
if (outliers.length) violations.push(`${outliers.length} Karten außerhalb 38–62% Winrate`);
if (gtiCorrelation < 0.5) violations.push(`GTI sagt die Siegquote nur schwach voraus (r = ${gtiCorrelation.toFixed(2)})`);

if (violations.length) {
  console.error(`Balance-Verstöße:\n- ${violations.join('\n- ')}`);
  process.exitCode = 1;
}
