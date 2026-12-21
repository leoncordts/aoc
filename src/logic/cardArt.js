import manifest from 'virtual:card-art';
import { getCardImageName } from './imageNames.js';

export function cardArtUrl(card, size = 'play', override) {
  if (!card) return undefined;
  const custom = override || card.customArt || card.photo;
  const effect = card.type === 'effect' || card.buff !== undefined || card.energyCost !== undefined;
  const key = custom
    ? custom.replace(/^.*?photos\//i, '').replace(/\.[^./]+$/, '').toLowerCase()
    : (effect ? 'effects/' : '') + getCardImageName(card);
  const digest = manifest[key];
  return digest ? import.meta.env.BASE_URL + 'card-art/' + digest + '-' + size + '.webp' : custom || undefined;
}

// Keep recent decoded images alive across hand, dock and dialog mounts.
const decoded = new Map();
export function isArtReady(url) {
  return decoded.get(url)?.complete === true;
}

export function prepareArt(url) {
  if (!url) return Promise.resolve(false);
  if (decoded.has(url)) return decoded.get(url).ready;
  const image = new Image();
  image.decoding = 'async';
  image.src = url;
  const entry = { image, complete: false };
  entry.ready = image.decode().then(() => {
    entry.complete = true;
    return true;
  }, () => {
    if (decoded.get(url)?.image === image) decoded.delete(url);
    return false;
  });
  decoded.set(url, entry);
  if (decoded.size > 28) decoded.delete(decoded.keys().next().value);
  return entry.ready;
}

