// src/logic/cardImages.js
// Single source of truth for card image file names.
// Used by the browser (Card.jsx, App.jsx) and by Node (updateCards.js), so keep it dependency-free.
//
// Rules:
//   Character cards: last name, lowercase, accents dropped (e.g. "Hermann Göring" -> "goring").
//                    Suffixes like "II", "Jr." are skipped ("Pope Francis II." -> "francis").
//   Effect cards:    full name, lowercase, letters and digits only, umlauts spelled out
//                    ("Söldner" -> "soeldner").
//   ß always becomes "ss" ("Friedrich der Große" -> "grosse").
//
// The character/effect difference in umlaut handling is historical: existing image files
// depend on it, so don't "unify" it without renaming the files in public/photos and on Drive.

const NAME_SUFFIXES = ['i', 'ii', 'iii', 'iv', 'v', 'jr', 'sr'];

function stripAccents(text) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** File name without extension for a card image. */
export function getCardImageName(name, isEffect) {
  if (!name || !name.trim()) return isEffect ? 'default' : 'unknown';

  if (isEffect) {
    return name
      .toLowerCase()
      .replace(/ö/g, 'oe').replace(/ä/g, 'ae').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
      .replace(/[^a-z0-9]/g, '') || 'default';
  }

  const parts = name.trim().split(/\s+/);
  let lastName = parts[parts.length - 1];
  if (parts.length > 1 && NAME_SUFFIXES.includes(lastName.toLowerCase().replace(/[^a-z]/g, ''))) {
    lastName = parts[parts.length - 2];
  }
  return stripAccents(lastName.toLowerCase().replace(/ß/g, 'ss')).replace(/[^a-z0-9]/g, '') || 'unknown';
}
