import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultTeamPlan,
  getTeamPlanCardKey,
  isCardInTeamPlan,
  isShadowAgentCard,
} from '../src/logic/teamPlan.js';

test('the Shadow Agent stays pinned outside the five planned character slots', () => {
  const run = {
    runDeck: {
      chars: [
        { id: 'avatar', name: 'SHADOW AGENT', sp: 4 },
        ...Array.from({ length: 6 }, (_, index) => ({ id: index + 1, name: `Agent ${index + 1}` })),
      ],
      effs: [{ id: 21, name: 'Tactic One' }, { id: 22, name: 'Tactic Two' }, { id: 23, name: 'Tactic Three' }],
    },
  };

  const plan = createDefaultTeamPlan(run, run.runDeck.chars[0]);

  assert.equal(isShadowAgentCard(run.runDeck.chars[0], run.runDeck.chars[0]), true);
  assert.equal(plan.characterKeys.length, 5);
  assert.equal(plan.tacticKeys.length, 2);
  assert.equal(plan.characterKeys.includes(getTeamPlanCardKey(run.runDeck.chars[0])), false);
});

test('planned offers match stable card IDs and only highlight while the plan is active', () => {
  const card = { id: 37, name: 'Planned Card' };
  const plan = { active: true, characterKeys: [getTeamPlanCardKey(card)], tacticKeys: [] };

  assert.equal(isCardInTeamPlan(plan, { id: '37', name: 'Planned Card' }), true);
  assert.equal(isCardInTeamPlan({ ...plan, active: false }, card), false);
  assert.equal(isCardInTeamPlan(plan, { name: 'Different Card' }), false);
});

test('cards without IDs receive a normalized name key', () => {
  assert.equal(getTeamPlanCardKey({ name: ' Satoshi Nakamoto ' }), 'name:satoshi nakamoto');
});
