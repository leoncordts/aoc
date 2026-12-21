// Rates in tenths of a percent, in the original order of the seeded loot rolls.
export const PACK_TYPES = {
  anomaly: 'Anomaly', apex: 'Apex', legacy: 'Legacy', effect: 'Taktik', std: 'Standard',
};
export const OFFERS = [
  {
    id: 'basic', name: 'Basic Datacache', short: 'Basic', cost: 500, count: 3,
    description: 'Standardchancen', ink: '#bdd7eb', angle: -5,
    rates: { anomaly: 1, apex: 5, legacy: 40, effect: 250, std: 704 },
  },
  {
    id: 'premium', name: 'Executive Archive', short: 'Executive', cost: 2500, count: 5,
    description: 'Mehr Apex & Legacy', ink: '#edb253', angle: 0,
    rates: { anomaly: 4, apex: 40, legacy: 100, effect: 250, std: 606 },
  },
  {
    id: 'override', name: 'Black Market Override', short: 'Override', cost: 8000, count: 1,
    description: '35 % Apex', ink: '#f43532', angle: 5,
    rates: { anomaly: 15, apex: 350, legacy: 400, effect: 0, std: 235 },
  },
];

const omniverse = { anomaly: 150, apex: 350, legacy: 500, effect: 0, std: 0 };
export function runPackRates(isBoss, isSector5Boss) {
  if (isSector5Boss) return omniverse;
  return (isBoss ? OFFERS[1] : OFFERS[0]).rates;
}

export function rollPackType(rates, roll) {
  let total = 0;
  for (const type of Object.keys(PACK_TYPES)) {
    total += rates[type];
    if (roll < total / 1000) return type;
  }
  return 'std';
}

export function drawPack(offer, pool, random = Math.random) {
  return Array.from({ length: offer.count }, () => {
    const type = rollPackType(offer.rates, random());
    const matches = pool.filter(card => card.type === type);
    const candidates = matches.length ? matches : pool.filter(card => card.type === 'std');
    return { ...candidates[Math.floor(random() * candidates.length)], level: 1 };
  });
}

// Preserve individual packs and their original order, even for repeated run seeds.
export function stackRewards(packs) {
  const groups = new Map();
  for (const pack of packs) {
    if (!pack?.cards?.length) continue;
    const key = pack.name + '/' + pack.cards.length;
    if (!groups.has(key)) {
      const offer = pack.name === 'OMNIVERSE CACHE' ? OFFERS[2]
        : pack.name === 'SEKTOR-KERN CACHE' ? OFFERS[1] : { id: 'reward', ink: '#d3a3ff' };
      groups.set(key, { key, pack, amount: 0, id: offer.id, ink: offer.ink });
    }
    groups.get(key).amount++;
  }
  const order = ['reward', 'premium', 'override'];
  return [...groups.values()].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}

// A reward can have been earned long before collection. Recompute "new" now.
export function describePull(cards, inventory) {
  const counts = new Map();
  for (const card of inventory) counts.set(card.name, (counts.get(card.name) || 0) + 1);
  return cards.map(card => {
    const owned = (counts.get(card.name) || 0) + 1;
    counts.set(card.name, owned);
    return { card: { ...card, isNew: owned === 1 }, owned };
  });
}

const rank = { legacy: 1, apex: 2, anomaly: 3 };
export function revealOrder(entries) {
  return [...entries].sort((a, b) => (rank[a.card.type] || 0) - (rank[b.card.type] || 0));
}
