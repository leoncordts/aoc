// updateCards.js
// Pulls the card data from the published Google Sheet into src/data/cards.json
// and new card images from the Google Drive folder (through the Apps Script endpoint)
// into public/photos.
//
// Safety rules:
//   - cards.json is only overwritten when the sheet data passes validation.
//   - The sheet is the source of truth for six combat stats and one compact Bonus field.
//     scripts/migrate-combat-v3.mjs maps those fields into the runtime format, then
//     scripts/validate-content.mjs checks a temp file before cards.json is replaced.
//     On any error the old file stays, so a broken sheet or a Google outage never breaks the game.
//   - Images are only saved when Google actually sent an image (not an HTML error page).
//
// Usage:
//   node updateCards.js                 normal run (used by `npm run dev` / `npm run build`)
//   node updateCards.js --no-images     skip the Drive image sync
//   node updateCards.js --out file.json write the card data somewhere else (for testing)
//   node updateCards.js --force         accept a big drop in card count (cards deleted on purpose)
//   node updateCards.js --strict        exit with code 1 on errors (e.g. for CI)
//   node updateCards.js --csv file.csv  read a local CSV instead of the published sheet (testing)

import fs from 'fs';
import path from 'path';
import { Buffer } from 'buffer';
import process from 'process';
import { execFileSync } from 'child_process';
import { getCardImageName as imageNameFor } from './src/logic/imageNames.js';
import { RETIRED_CARD_IDS } from './src/logic/retiredCards.js';

// Bildname (ohne Endung) – dieselbe Logik wie im Spiel (src/logic/imageNames.js).
const getCardImageName = (name, isEffect, imageName) => imageNameFor({ name, type: isEffect ? 'effect' : 'std', imageName });

const SHEET_CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSzKlmRan47WB5juYx5_Gd8WaGgbfB_KODYY6Y8K-0fVvgfS_R375kB6ASujd58b6y5DCmMjUx3sgdR/pub?gid=1566842489&single=true&output=csv';
const DRIVE_API_URL = 'https://script.google.com/macros/s/AKfycbxw5VYdKotZ2hKlM0M2Sfhq2_2Gr5EcKPGWvlggoUK_M9FS5ua2m-ZQaGb0jMfbvX9U/exec';
const IMG_BASE_DIR = './public/photos';

const args = process.argv.slice(2);
const argValue = (flag) => { const i = args.indexOf(flag); return i !== -1 ? args[i + 1] : undefined; };
const OUTPUT_PATH = argValue('--out') || './src/data/cards.json';
const LOCAL_CSV = argValue('--csv'); // zum Testen: lokale CSV statt veröffentlichtem Sheet
const SKIP_IMAGES = args.includes('--no-images');
const FORCE = args.includes('--force');
const STRICT = args.includes('--strict');

const GAME_STATS = ['tech', 'capital', 'influence', 'intrigue', 'sabotage', 'force'];
const BONUS_STATS = new Set(GAME_STATS);
const CHARACTER_TYPES = ['std', 'legacy', 'legendary', 'apex', 'anomaly'];
// Must match getFactionBuffs() in src/logic/gameLogic.js – unknown factions silently get a fallback buff there.
const KNOWN_FACTIONS = [
  'hegemony', 'tech cartel', 'finance elite', 'narrative matrix', 'fanatics', 'shadow power',
  'intelligence syndicate', 'bureaucracy apparatus', 'energy oligarchs', 'megaminds',
];
const IMAGE_EXTS = ['.png', '.jpg', '.jpeg']; // the ones Card.jsx tries
// Refuse to overwrite cards.json if the sheet suddenly has far fewer cards (wrong tab, truncated export …).
const MIN_CARD_RATIO = 0.8;

const errors = [];
const warnings = [];

// ─────────────────────────────────────────────────────────────────────────────
// CSV
// ─────────────────────────────────────────────────────────────────────────────

/** RFC-4180 CSV parser: handles quoted fields with commas, line breaks and "" escapes. */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1); // BOM

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field); field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row);
      row = []; field = '';
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== ''));
}

/** Maps a sheet column header to the key used in cards.json. */
function headerToKey(rawHeader) {
  let key = rawHeader.toLowerCase().trim();
  if (key === 'backtext') key = 'backText';
  if (key === 's' || key === 'synergie' || key === 'synergy') key = 'syn';
  if (key === 'kapital') key = 'capital';
  if (key === 'einfluss') key = 'influence';
  if (key === 'intrige') key = 'intrigue';
  if (key === 'gewalt') key = 'force';
  // The six canonical sheet columns resolve to the live combat stats.
  const gameStat = {
    tech: 'game_tech', capital: 'game_capital', influence: 'game_influence',
    intrigue: 'game_intrigue', sabotage: 'game_sabotage', force: 'game_force',
  }[key];
  if (gameStat) key = gameStat;
  if (key === 'begründung' || key === 'begruendung') key = 'statNote';
  if (key === 'bild') key = 'imageName';
  if (key === 'moment') key = 'moment';
  return key;
}

const BONUS_ALIASES = Object.freeze({
  tech: 'tech', capital: 'capital', finance: 'capital',
  influence: 'influence', manipulation: 'influence', legitimacy: 'influence', shadow: 'influence',
  intrigue: 'intrigue', kingmaking: 'intrigue',
  sabotage: 'sabotage', erosion: 'sabotage', system: 'sabotage',
  force: 'force', arsenal: 'force',
});

function parseBonus(raw, type) {
  if (raw === undefined || raw === '') return null;
  const value = String(raw).trim();
  const match = type === 'effect'
    ? /^([a-z]+)(?:\s+[+-]?\d+(?:[.,]\d+)?\s*%)?$/i.exec(value)
    : /^([a-z]+)\s+([+-]?\d+(?:[.,]\d+)?)$/i.exec(value);
  if (!match) {
    const example = type === 'effect' ? 'tech' : 'capital +10';
    return { error: `Bonus "${raw}" muss wie "${example}" aussehen.` };
  }
  const stat = BONUS_ALIASES[match[1].toLowerCase()];
  if (!stat || !BONUS_STATS.has(stat)) {
    return { error: `Bonus "${raw}" enthält eine unbekannte Spielachse.` };
  }
  if (type === 'effect') return { stat };

  const amount = Number(match[2].replace(',', '.'));
  if (!Number.isFinite(amount) || amount <= 0) {
    return { error: `Bonus "${raw}" braucht einen positiven Wert.` };
  }
  return { stat, value: amount };
}

function toValue(raw) {
  const value = raw.trim();
  if (value === '') return value;
  // Google Sheets formats big numbers with thousands separators ("10,032").
  if (/^-?\d{1,3}(,\d{3})+$/.test(value)) return Number(value.replace(/,/g, ''));
  if (!isNaN(value)) return Number(value);
  return value;
}

function rowsToCards(rows) {
  const keys = rows[0].map(headerToKey);
  const cards = [];

  for (let i = 1; i < rows.length; i++) {
    const line = i + 1; // row number as shown in Google Sheets
    const card = {};
    keys.forEach((key, index) => {
      const value = toValue(rows[i][index] ?? '');
      if (key === '' || value === '') return;
      card[key] = (key === 'syn' || key === 'faction')
        ? value.toString().split(',').map(s => s.trim()).filter(Boolean)
        : value;
    });

    // Archivierte Basiskarten bleiben im Sheet für die Historie erhalten.
    if (RETIRED_CARD_IDS.has(String(card.id))) continue;

    const bonus = parseBonus(card.bonus, card.type);
    if (bonus?.error) errors.push(`Zeile ${line} (${card.name || 'unbenannt'}): ${bonus.error}`);
    else if (bonus && card.type === 'effect') {
      card.stat = bonus.stat;
    } else if (bonus && (card.type === 'apex' || card.type === 'anomaly')) {
      card.passiveBuff = { stat: bonus.stat, val: bonus.value };
    } else if (bonus) {
      errors.push(`Zeile ${line} (${card.name}): Bonus ist nur für Apex-, Anomaly- und Effekt-Karten vorgesehen.`);
    }
    delete card.bonus;

    const gameValues = GAME_STATS.map(stat => card[`game_${stat}`]);
    if (gameValues.every(value => typeof value === 'number')) {
      card.gameStats = Object.fromEntries(GAME_STATS.map((stat, index) => [stat, gameValues[index]]));
    } else if (gameValues.some(value => value !== undefined)) {
      warnings.push(`Zeile ${line} (${card.name}): Die sechs Spielwerte sind unvollständig.`);
    }
    GAME_STATS.forEach(stat => delete card[`game_${stat}`]);

    if (card.name === undefined || card.name.toString().trim() === '') {
      if (Object.keys(card).length > 0) warnings.push(`Zeile ${line}: hat Daten, aber keinen Namen – wird ignoriert.`);
      continue;
    }
    card.name = card.name.toString();
    Object.defineProperty(card, '_line', { value: line, enumerable: false }); // for messages only, not written
    cards.push(card);
  }
  return { cards, keys };
}

// ─────────────────────────────────────────────────────────────────────────────
// VALIDATION
// ─────────────────────────────────────────────────────────────────────────────

function validate(cards, keys, previousCount) {
  const missingCols = ['id', 'name', 'type', ...GAME_STATS.map(stat => `game_${stat}`), 'bonus', 'syn', 'cost']
    .filter(k => !keys.includes(k));
  if (missingCols.length) errors.push(`Spalten fehlen im Sheet: ${missingCols.join(', ')}`);

  if (previousCount > 0 && cards.length < previousCount * MIN_CARD_RATIO && !FORCE) {
    errors.push(`Nur ${cards.length} Karten im Sheet, vorher ${previousCount}. Falls das Absicht ist: mit --force ausführen.`);
  }

  const characterNames = new Set(cards.filter(c => c.type !== 'effect').map(c => c.name));
  const seenNames = new Map();
  const seenIds = new Map();
  const imageOwners = new Map();

  for (const card of cards) {
    const where = `Zeile ${card._line} (${card.name})`;

    if (seenNames.has(card.name)) errors.push(`${where}: Name doppelt (auch Zeile ${seenNames.get(card.name)}). Namen müssen eindeutig sein.`);
    seenNames.set(card.name, card._line);

    if (card.id === undefined) warnings.push(`${where}: keine ID.`);
    else if (seenIds.has(card.id)) warnings.push(`${where}: ID ${card.id} doppelt (auch Zeile ${seenIds.get(card.id)}).`);
    else seenIds.set(card.id, card._line);

    if (card.type === 'effect') {
      if (!GAME_STATS.includes(card.stat)) errors.push(`${where}: Bonus-Ziel fehlt oder ist keiner der sechs Spielwerte.`);
      if (typeof card.cost !== 'number') errors.push(`${where}: Cost fehlt oder ist keine Zahl.`);
    } else {
      if (!CHARACTER_TYPES.includes(card.type)) {
        errors.push(`${where}: Type "${card.type ?? ''}" unbekannt (erlaubt: ${[...CHARACTER_TYPES, 'effect'].join(', ')}).`);
      }
      if (!card.gameStats) errors.push(`${where}: alle sechs Spielwerte (Tech bis Gewalt) müssen Zahlen sein.`);
      if (card.gti !== undefined && typeof card.gti !== 'number') warnings.push(`${where}: GTI ist keine Zahl.`);
      if (card.gameStats) {
        const badGame = Object.entries(card.gameStats).filter(([, value]) => !Number.isInteger(value) || value < 20 || value > 92);
        if (badGame.length) errors.push(`${where}: Spielwerte müssen ganze Zahlen von 20 bis 92 sein (${badGame.map(([stat, value]) => `${stat}=${value}`).join(', ')}).`);
      }

      for (const fac of card.faction || []) {
        if (!KNOWN_FACTIONS.includes(fac.toLowerCase())) warnings.push(`${where}: Fraktion "${fac}" ist im Code nicht bekannt (bekommt nur den Standard-Bonus).`);
      }
      if ((card.type === 'apex' || card.type === 'anomaly') && card.passiveBuff && !GAME_STATS.includes(card.passiveBuff.stat)) {
        errors.push(`${where}: Bonus-Ziel ist keiner der sechs Spielwerte.`);
      }

      const img = getCardImageName(card.name, false, card.imageName);
      // Moment-Karten teilen sich bewusst das Porträt der Basiskarte
      if (imageOwners.has(img) && !card.imageName) warnings.push(`${where}: Bildname "${img}" kollidiert mit "${imageOwners.get(img)}" – beide Karten zeigen dasselbe Bild.`);
      else imageOwners.set(img, card.name);
    }

    for (const synName of card.syn || []) {
      if (!characterNames.has(synName)) warnings.push(`${where}: Synergie-Name "${synName}" gibt es als Karte nicht.`);
    }
  }
}

function checkImages(cards) {
  const missing = [];
  for (const card of cards) {
    const isEffect = card.type === 'effect';
    const dir = isEffect ? path.join(IMG_BASE_DIR, 'effects') : IMG_BASE_DIR;
    const base = getCardImageName(card.name, isEffect, card.imageName);
    if (!IMAGE_EXTS.some(ext => fs.existsSync(path.join(dir, base + ext)))) {
      missing.push(`${card.name} → ${path.posix.join(isEffect ? 'photos/effects' : 'photos', base)}.png/.jpg/.jpeg`);
    }
  }
  if (missing.length) warnings.push(`${missing.length} Karte(n) ohne Bild:\n      ${missing.join('\n      ')}`);
}

// ─────────────────────────────────────────────────────────────────────────────
// CARDS
// ─────────────────────────────────────────────────────────────────────────────

function readPrevious() {
  try {
    const raw = fs.readFileSync(OUTPUT_PATH, 'utf8');
    const json = JSON.parse(raw);
    return { raw, count: (json.characters?.length || 0) + (json.effects?.length || 0) };
  } catch {
    return { raw: null, count: 0 };
  }
}

/** Write via temp file + rename so a crash never leaves a half-written file behind. */
function writeAtomic(target, data) {
  const tmp = `${target}.tmp`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, target);
}

async function updateCards() {
  console.log('Lade Karten aus Google Sheets...');
  let csvText;
  if (LOCAL_CSV) {
    csvText = fs.readFileSync(LOCAL_CSV, 'utf8');
  } else try {
    const response = await fetch(SHEET_CSV_URL);
    if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`);
    csvText = await response.text();
  } catch (err) {
    errors.push(`Sheet nicht erreichbar (${err.message}). Offline?`);
    return null;
  }
  if (/^\s*</.test(csvText)) {
    errors.push('Google hat statt CSV eine HTML-Seite geliefert. Ist das Sheet noch "im Web veröffentlicht"?');
    return null;
  }

  const rows = parseCsv(csvText);
  if (rows.length < 2) {
    errors.push('Sheet ist leer.');
    return null;
  }

  const { cards, keys } = rowsToCards(rows);
  const previous = readPrevious();
  validate(cards, keys, previous.count);
  if (errors.length) return cards;

  const characters = cards.filter(c => c.type !== 'effect');
  const effects = cards.filter(c => c.type === 'effect');

  // Rohdaten → Combat V3 → Prüfung, alles auf einer Temp-Datei.
  const tmp = `${OUTPUT_PATH}.v3.tmp`;
  let json;
  try {
    fs.writeFileSync(tmp, `${JSON.stringify({ characters, effects }, null, 2)}\n`);
    execFileSync(process.execPath, ['scripts/migrate-combat-v3.mjs', tmp], { stdio: 'inherit' });
    execFileSync(process.execPath, ['scripts/validate-content.mjs', tmp], { stdio: 'inherit' });
    json = fs.readFileSync(tmp, 'utf8');
  } catch (err) {
    errors.push(`Combat-V3-Umwandlung oder Inhaltsprüfung fehlgeschlagen. Die bisherige Kartendatei bleibt erhalten. (${err.message.split('\n')[0]})`);
    return cards;
  } finally {
    fs.rmSync(tmp, { force: true });
  }

  // Schutz vor verrutschten Spalten (z. B. Tab sortiert, aber nicht alle Spalten mitgenommen):
  // Haben auf einmal viele bestehende Karten fast komplett andere Werte, wird nichts übernommen.
  if (previous.raw && !FORCE) {
    try {
      const previousCharacters = JSON.parse(previous.raw).characters;
      const after = JSON.parse(json).characters;
      const incomingMoments = new Set(after.filter(card => card.moment).map(card => card.id));
      const missingMoments = previousCharacters.filter(card => card.moment && !incomingMoments.has(card.id));
      if (missingMoments.length) {
        errors.push(`Im Sheet fehlen ${missingMoments.length} bestehende Moment-Karten oder ihre Moment-Angaben. Der bisherige Kartenstand bleibt erhalten. Bei beabsichtigtem Entfernen --force verwenden.`);
        return cards;
      }
      const before = new Map(previousCharacters.map(card => [card.name, card.stats]));
      const scrambled = after.filter(card => {
        const old = before.get(card.name);
        if (!old || !card.stats) return false;
        return Object.keys(card.stats).filter(stat => Math.abs((card.stats[stat] ?? 0) - (old[stat] ?? 0)) >= 15).length >= 3;
      });
      if (scrambled.length > 15) {
        errors.push(`${scrambled.length} Karten haben auf einmal völlig andere Werte (z. B. ${scrambled.slice(0, 3).map(card => card.name).join(', ')}). `
          + 'Vermutlich sind Spalten im Sheet verrutscht (Sortierung?). Falls die Änderung gewollt ist: mit --force ausführen.');
        return cards;
      }
    } catch { /* alte Datei unlesbar: keine Prüfung */ }
  }

  if (json.replace(/\r\n/g, '\n') === (previous.raw || '').replace(/\r\n/g, '\n')) {
    console.log(`✅ Karten unverändert (${characters.length} Charaktere, ${effects.length} Taktik-Karten).`);
  } else {
    writeAtomic(OUTPUT_PATH, json);
    console.log(`✅ ${OUTPUT_PATH} aktualisiert (${characters.length} Charaktere, ${effects.length} Taktik-Karten, Combat V3).`);
  }
  return cards;
}

// ─────────────────────────────────────────────────────────────────────────────
// IMAGES
// ─────────────────────────────────────────────────────────────────────────────

function isImage(buf) {
  const png = buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const jpg = buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  return png || jpg;
}

async function syncDriveImages(cards) {
  console.log('Suche nach neuen Bildern im Google Drive...');
  let files;
  try {
    const response = await fetch(DRIVE_API_URL, { redirect: 'follow' });
    if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`);
    const text = await response.text();
    try {
      files = JSON.parse(text);
    } catch {
      errors.push('Drive-Skript hat eine HTML-Seite statt JSON geliefert. Im Apps Script unter "Bereitstellen" → '
        + '"Neue Bereitstellung": "Ausführen als: Ich" und "Zugriff: Jeder" setzen.');
      return;
    }
  } catch (err) {
    errors.push(`Drive-Skript nicht erreichbar (${err.message}). Offline?`);
    return;
  }
  if (!Array.isArray(files)) {
    errors.push('Drive-Skript hat keine Dateiliste geliefert.');
    return;
  }

  const expected = new Set((cards || []).map(c => getCardImageName(c.name, c.type === 'effect', c.imageName)));
  let downloaded = 0;

  for (const file of files) {
    const fileName = String(file.name || '').toLowerCase();
    const ext = path.extname(fileName);
    const base = path.basename(fileName, ext);

    // Only plain names: no folders, no "..", only formats the game can show.
    if (!/^[a-z0-9_-]+\.[a-z]+$/.test(fileName) || !IMAGE_EXTS.includes(ext)) {
      warnings.push(`Drive-Datei "${file.name}" übersprungen: Name muss z.B. "musk.png" sein (erlaubt: ${IMAGE_EXTS.join(', ')}).`);
      continue;
    }
    if (cards && !expected.has(base)) {
      warnings.push(`Drive-Datei "${file.name}" passt zu keiner Karte (Charaktere: Nachname, Taktik-Karten: ganzer Name ohne Leerzeichen).`);
    }

    const targetDir = file.isEffect ? path.join(IMG_BASE_DIR, 'effects') : IMG_BASE_DIR;
    const targetPath = path.join(targetDir, fileName);
    if (fs.existsSync(targetPath)) continue;
    fs.mkdirSync(targetDir, { recursive: true });

    try {
      const res = await fetch(`https://drive.google.com/uc?export=download&id=${encodeURIComponent(file.id)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (!isImage(buf)) throw new Error('Google hat kein Bild geliefert (Datei nicht freigegeben oder zu groß?)');
      writeAtomic(targetPath, buf);
      downloaded++;
      console.log(`  📸 Neues Bild aus Drive geladen: ${fileName}`);
    } catch (err) {
      errors.push(`Bild ${fileName} nicht geladen: ${err.message}`);
    }
  }
  console.log(downloaded ? `✅ ${downloaded} neue(s) Bild(er) geladen.` : '✅ Keine neuen Bilder.');
}

// ─────────────────────────────────────────────────────────────────────────────

async function main() {
  const cards = await updateCards();
  const cardErrors = errors.length;
  if (!SKIP_IMAGES) await syncDriveImages(cardErrors ? null : cards);
  if (cards && !cardErrors) checkImages(cards);

  if (warnings.length) {
    console.warn(`\n⚠️  ${warnings.length} Hinweis(e):`);
    warnings.forEach(w => console.warn(`   - ${w}`));
  }
  if (errors.length) {
    console.error(`\n❌ ${errors.length} Fehler:`);
    errors.forEach(e => console.error(`   - ${e}`));
    if (cardErrors) console.error(`\n   ${OUTPUT_PATH} wurde NICHT verändert, das Spiel nutzt die letzten gültigen Kartendaten.`);
    if (STRICT) process.exitCode = 1;
  }
}

main();
