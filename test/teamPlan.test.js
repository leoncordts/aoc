import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultTeamPlan,
  getTeamPlanCardKey,
  isCardInTeamPlan,
  isShadowAgentCard,
  loadTeamLibrary,
  loadTeamPlan,
  saveTeamLibrary,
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

test('legacy presets become teams and rewards follow only the selected team of each run', t => {
  const data = new Map();
  const priorWindow = globalThis.window;
  globalThis.window = { localStorage: { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) } };
  t.after(() => { if (priorWindow === undefined) delete globalThis.window; else globalThis.window = priorWindow; });
  const first = { id: 'one', name: 'Eins', characterKeys: ['id:1'], tacticKeys: [] };
  const second = { id: 'two', name: 'Zwei', characterKeys: ['id:2'], tacticKeys: [] };
  data.set('aoc_team_plan_presets_v1', JSON.stringify([first, second]));
  data.set('aoc_team_plan_7', JSON.stringify({ ...first, active: true }));
  data.set('aoc_team_plan_8', JSON.stringify({ ...second, active: false }));
  const library = loadTeamLibrary({ seed: 7 });
  assert.equal(library.teams.length, 2);
  assert.equal(library.activeByRun[7], first.id);
  library.activeByRun[7] = second.id;
  assert.ok(saveTeamLibrary(library));
  assert.equal(isCardInTeamPlan(loadTeamPlan({ seed: 7 }), { id: 1 }), false);
  assert.equal(isCardInTeamPlan(loadTeamPlan({ seed: 7 }), { id: 2 }), true);
  const other = loadTeamLibrary({ seed: 8 });
  assert.equal(other.teams.length, 2);
  assert.equal(other.activeByRun[8], null);
  assert.equal(other.activeByRun[7], second.id);
  assert.ok(saveTeamLibrary({ teams: [], activeByRun: { 7: null, 8: null } }));
  assert.equal(loadTeamLibrary({ seed: 7 }).teams.length, 0);
  assert.equal(loadTeamPlan({ seed: 7 }).active, false);
});
