function hashString(value) {
  let hash = 2166136261;
  const input = String(value ?? '');
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function normalizeSeed(seed) {
  if (Number.isInteger(seed) && seed >= 0) return seed >>> 0;
  return hashString(seed);
}

export function deriveSeed(seed, ...parts) {
  return hashString([normalizeSeed(seed), ...parts].join('|'));
}

export function createSeededRandom(seed, ...parts) {
  let state = deriveSeed(seed, ...parts) || 0x6d2b79f5;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle(values, seed, ...parts) {
  const shuffled = [...values];
  const random = createSeededRandom(seed, ...parts);
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[target]] = [shuffled[target], shuffled[index]];
  }
  return shuffled;
}

export function seededPick(values, seed, ...parts) {
  if (!values?.length) return undefined;
  const random = createSeededRandom(seed, ...parts);
  return values[Math.floor(random() * values.length)];
}

export function createRunSeed() {
  if (globalThis.crypto?.getRandomValues) {
    return globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
  }
  return normalizeSeed(`${Date.now()}-${Math.random()}`);
}
