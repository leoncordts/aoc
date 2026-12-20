const SUFFIXES = new Set(['i', 'ii', 'iii', 'iv', 'v', 'jr', 'sr']);

function latinize(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/ö/g, 'oe')
    .replace(/ä/g, 'ae')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function getSmartImageName(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'unknown';

  let lastName = parts.at(-1);
  if (parts.length > 1 && SUFFIXES.has(latinize(lastName).replace(/[^a-z]/g, ''))) {
    lastName = parts.at(-2);
  }
  return latinize(lastName).replace(/[^a-z0-9]/g, '') || 'unknown';
}

export function getSafeImageName(name) {
  return latinize(name).replace(/[^a-z0-9]/g, '') || 'default';
}

export function getCardImageName(card) {
  const isEffect = card?.type === 'effect' || card?.buff !== undefined;
  return isEffect ? getSafeImageName(card?.name) : getSmartImageName(card?.name);
}
