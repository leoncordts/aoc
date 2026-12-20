import test from 'node:test';
import assert from 'node:assert/strict';

import { AI_ALLIN_THRESHOLD, getAIAttackAction, getAIBestMove, getAIDefenseAction, getAIDefenseCardIndex } from '../src/logic/gameLogic.js';
import { createSeededRandom } from '../src/logic/random.js';

test('AI never chooses an unaffordable action', () => {
  assert.equal(getAIAttackAction({ aEP: 1, difficulty: 4 }), 'erholen');
  assert.equal(getAIAttackAction({ aEP: 4, difficulty: 4 }), 'std');
  assert.equal(getAIDefenseAction({ aVal: 100, aEP: 1, difficulty: 4 }), 'block');
});

test('defense is blind: the attack value never changes the decision', () => {
  const withLowAttack = getAIDefenseAction({ aVal: 90, pVal: 10, aEP: 6, difficulty: 3 });
  const withHighAttack = getAIDefenseAction({ aVal: 90, pVal: 130, aEP: 6, difficulty: 3 });
  assert.equal(withLowAttack, withHighAttack);
});

test('defense counters with a strong card and blocks with a weak one', () => {
  assert.equal(getAIDefenseAction({ aVal: 92, aEP: 6, difficulty: 3, attackerAction: 'std' }), 'konter');
  assert.equal(getAIDefenseAction({ aVal: 60, aEP: 6, difficulty: 3, attackerAction: 'std' }), 'block');
  assert.equal(getAIDefenseAction({ aVal: 86, aEP: 6, difficulty: 2, attackerAction: 'std' }), 'konter');
  assert.equal(getAIDefenseAction({ aVal: 80, aEP: 6, difficulty: 2, attackerAction: 'std' }), 'block');
});

test('defense card: the strongest card for the attacked stat from level 2', () => {
  const hand = [
    { name: 'A', stats: { tech: 40, capital: 90, influence: 30, intrigue: 40, sabotage: 50, force: 60 } },
    { name: 'B', stats: { tech: 88, capital: 20, influence: 40, intrigue: 50, sabotage: 60, force: 20 } },
    { name: 'C', stats: { tech: 70, capital: 30, influence: 40, intrigue: 50, sabotage: 60, force: 20 } },
  ];
  assert.equal(getAIDefenseCardIndex(hand, 'tech', 2), 1);
  assert.equal(getAIDefenseCardIndex(hand, 'capital', 4), 0);
  const trainee = getAIDefenseCardIndex(hand, 'tech', 1, { random: createSeededRandom(3) });
  assert.ok(trainee >= 0 && trainee < hand.length);
});

test('AI stat selection obeys the attack lock and is deterministic', () => {
  const hand = [
    { name: 'A', stats: { tech: 90, capital: 20, influence: 30, intrigue: 40, sabotage: 50, force: 60 } },
    { name: 'B', stats: { tech: 30, capital: 88, influence: 40, intrigue: 50, sabotage: 60, force: 20 } },
  ];
  const first = getAIBestMove(hand, [], null, 3, {}, 6, 'tech', [], 120, 120, 120, createSeededRandom(7));
  const second = getAIBestMove(hand, [], null, 3, {}, 6, 'tech', [], 120, 120, 120, createSeededRandom(7));
  assert.deepEqual(first, second);
  assert.equal(first.category, 'capital');
  assert.equal(first.cardIndex, 1);
});

test('trainee samples only from the three strongest legal moves', () => {
  const hand = [{ name: 'A', stats: { tech: 90, capital: 80, influence: 70, intrigue: 20, sabotage: 30, force: 40 } }];
  const allowed = new Set(['tech', 'capital', 'influence']);
  for (let seed = 0; seed < 50; seed += 1) {
    const move = getAIBestMove(hand, [], null, 1, {}, 6, null, [], 120, 120, 120, createSeededRandom(seed));
    assert.ok(allowed.has(move.category));
  }
});

test('difficulty levels attack differently', () => {
  // Operative geht nie All-In, auch mit Topwert.
  assert.equal(getAIAttackAction({ aEP: 10, difficulty: 2, value: 99 }), 'std');
  // Strategist: All-In ab dem Schwellenwert.
  assert.equal(getAIAttackAction({ aEP: 10, difficulty: 3, value: AI_ALLIN_THRESHOLD }), 'allin');
  assert.equal(getAIAttackAction({ aEP: 10, difficulty: 3, value: AI_ALLIN_THRESHOLD - 1 }), 'std');
  // Architect setzt bei angeschlagenem Gegner auch mit mittlerem Wert zum K.o. an.
  assert.equal(getAIAttackAction({ aEP: 10, difficulty: 4, value: 65, pHP: 30 }), 'allin');
  assert.equal(getAIAttackAction({ aEP: 10, difficulty: 3, value: 65, pHP: 30 }), 'std');
});

test('from level 2 the AI attacks with its best value', () => {
  const hand = [
    { name: 'A', stats: { tech: 50, capital: 20, influence: 30, intrigue: 40, sabotage: 50, force: 60 } },
    { name: 'B', stats: { tech: 30, capital: 20, influence: 91, intrigue: 50, sabotage: 60, force: 20 } },
  ];
  for (const difficulty of [2, 3, 4]) {
    assert.deepEqual(
      (({ cardIndex, category }) => ({ cardIndex, category }))(getAIBestMove(hand, [], null, difficulty, {}, 6, null)),
      { cardIndex: 1, category: 'influence' },
    );
  }
});
