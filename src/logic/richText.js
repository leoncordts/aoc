import { FACTION_PROFILES } from './combatEngine.js';

const titleCase = value => value.replace(/\b\p{L}/gu, letter => letter.toUpperCase());

const TONE_GROUPS = Object.freeze({
  tech: ['Tech', 'Technologie'],
  capital: ['Kapital'],
  currency: ['Credits', 'Credit', 'CR'],
  influence: ['Einfluss'],
  intrigue: ['Intrige'],
  sabotage: ['Sabotage'],
  force: ['Gewalt'],
  energy: ['Energie', 'EP'],
  integrity: ['Integrität', 'HP', 'Lebenspunkte', 'Team-HP'],
  progress: ['SP', 'XP', 'Level', 'Rang'],
  gti: ['GTI'],
  action: ['Standardangriff', 'Standard', 'All-in', 'Blocken', 'Block', 'Konter', 'Erholen'],
  danger: ['Schaden', 'Risiko', 'Krise', 'volatil', 'Gegner'],
  positive: ['Bonus', 'Synergie', 'Fraktionssynergie', 'Belohnung', 'Augment'],
  faction: Object.keys(FACTION_PROFILES).map(titleCase),
});

const toneByKeyword = new Map(
  Object.entries(TONE_GROUPS).flatMap(([tone, keywords]) => keywords.map(keyword => [keyword.toLocaleLowerCase('de-DE'), tone])),
);

const escapeRegExp = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const keywordPattern = [...toneByKeyword.keys()]
  .sort((left, right) => right.length - left.length)
  .map(escapeRegExp)
  .join('|');
const numberPattern = '[+−-]?\\d+(?:[.,]\\d+)?(?:\\s*(?:EP|HP|SP|XP|GTI|CR|Credits?))?';
const TOKEN_PATTERN = new RegExp(`(?<![\\p{L}\\p{N}])(${keywordPattern}|${numberPattern})(?![\\p{L}\\p{N}])`, 'giu');

export function getRichTextTone(token) {
  const value = String(token || '').trim();
  const normalized = value.toLocaleLowerCase('de-DE');
  if (toneByKeyword.has(normalized)) return toneByKeyword.get(normalized);
  if (/^[+]/u.test(value)) return 'positive';
  if (/^[−-]/u.test(value)) return 'danger';
  if (/\b(?:EP)\b/iu.test(value)) return 'energy';
  if (/\b(?:HP)\b/iu.test(value)) return 'integrity';
  if (/\b(?:SP|XP)\b/iu.test(value)) return 'progress';
  if (/\b(?:CR|Credits?)\b/iu.test(value)) return 'currency';
  if (/\bGTI\b/iu.test(value)) return 'gti';
  return 'value';
}

export function tokenizeGameText(input) {
  const text = String(input ?? '');
  if (!text) return [];
  const segments = [];
  let cursor = 0;

  for (const match of text.matchAll(TOKEN_PATTERN)) {
    if (match.index > cursor) segments.push({ text: text.slice(cursor, match.index), tone: null });
    segments.push({ text: match[0], tone: getRichTextTone(match[0]) });
    cursor = match.index + match[0].length;
  }

  if (cursor < text.length) segments.push({ text: text.slice(cursor), tone: null });
  return segments;
}

export { TONE_GROUPS as RICH_TEXT_TONES };
