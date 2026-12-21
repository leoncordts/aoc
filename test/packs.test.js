import test from 'node:test';
import assert from 'node:assert/strict';
import { OFFERS, describePull, drawPack, revealOrder, rollPackType, runPackRates, stackRewards } from '../src/logic/packs.js';
import { restoreInventory } from '../src/logic/retiredCards.js';

test('type boundaries, prices and sizes match the existing market and seeded caches', () => {
  assert.deepEqual(OFFERS.map(o => [o.cost, o.count]), [[500,3], [2500,5], [8000,1]]);
  const expected = [
    { anomaly: 1, apex: 5, legacy: 40, effect: 250, std: 704 },
    { anomaly: 4, apex: 40, legacy: 100, effect: 250, std: 606 },
    { anomaly: 15, apex: 350, legacy: 400, effect: 0, std: 235 },
    { anomaly: 150, apex: 350, legacy: 500, effect: 0, std: 0 },
  ];
  const rates = [runPackRates(false, false), runPackRates(true, false), OFFERS[2].rates, runPackRates(true, true)];
  for (const [i, table] of rates.entries()) {
    const rolls = Object.entries(expected[i]).flatMap(([type, n]) => Array(n).fill(type));
    assert.deepEqual(rolls.map((_, n) => rollPackType(table, n / 1000)), rolls);
  }
  assert.equal(rates[0], OFFERS[0].rates);
  assert.equal(rates[1], OFFERS[1].rates);
});

test('draws use actual catalog IDs and retain duplicate cards without mutating templates', () => {
  const template = { type: 'std', id: 33, name: 'A' };
  const draws = drawPack(OFFERS[0], [template], () => .8);
  assert.deepEqual(draws.map(c => c.id), [33, 33, 33]);
  assert.equal(template.level, undefined);
  const entries = describePull(draws, []);
  assert.deepEqual(entries.map(c => [c.card.isNew, c.owned]), [[true,1], [false,2], [false,3]]);
  assert.equal(draws[0].isNew, undefined);
});

test('reward stacks preserve the oldest pack and recompute ownership at redemption', () => {
  const apex = { name:'A', type:'apex', isNew:true };
  const std = { name:'B', type:'std' };
  const first = { id:'same', name:'GHOST DATA', cards:[apex, std] };
  const other = { ...first, cards:[std, std] };
  const stacks = stackRewards([first, other, { ...other, cards:[std] }, { ...first, name:'OMNIVERSE CACHE' }]);
  assert.equal(stacks[0].pack, first);
  assert.deepEqual(stacks.map(s => s.amount), [2,1,1]);
  const entries = describePull(first.cards, [apex]);
  assert.equal(entries[0].card.isNew, false);
  assert.deepEqual(revealOrder(entries).map(e => e.card.name), ['B','A']);
  assert.deepEqual(first.cards, [apex, std]);
});

test('restoring the collection keeps upgrade copies but resolves a retired identity only once', () => {
  const base = { name:'A', id:303, level:1 };
  const restore = c => c.id === 98 ? { ...base, level:c.level } : c;
  const items = restoreInventory([{ ...base, level:2 }, base, { id:98, level:3 }],
    [{ chars:[base, { name:'B', level:2 }] }], restore);
  assert.deepEqual(items.map(c => [c.name,c.level]), [['A',3],['A',1],['B',2]]);
});
