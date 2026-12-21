import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getCardImageName } from '../src/logic/imageNames.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.resolve(process.argv[2] || path.join(root, 'dist'));
const cardsData = JSON.parse(fs.readFileSync(path.join(root, 'src/data/cards.json'), 'utf8'));
const failures = [];
const artDirectory = path.join(dist, 'card-art');
const artManifest = JSON.parse(fs.readFileSync(path.join(artDirectory, 'manifest.json'), 'utf8'));
for (const [key, digest] of Object.entries(artManifest)) {
  for (const size of ['thumb', 'play', 'detail']) {
    const file = path.join(artDirectory, digest + '-' + size + '.webp');
    if (!fs.statSync(file, { throwIfNoEntry: false })?.size) failures.push('Kartenbild fehlt: ' + key + ' (' + size + ')');
  }
}

for (const [kind, cards] of [['characters', cardsData.characters], ['effects', cardsData.effects]]) {
  const directory = kind === 'effects' ? path.join(dist, 'photos', 'effects') : path.join(dist, 'photos');
  for (const card of cards || []) {
    const imageName = getCardImageName(card);
    const key = (kind === 'effects' ? 'effects/' : '') + imageName;
    if (!artManifest[key]) failures.push('Karte fehlt im Bildverzeichnis: ' + key);
    const present = ['.png', '.jpg', '.jpeg', '.webp'].some(extension =>
      fs.existsSync(path.join(directory, `${imageName}${extension}`)),
    );
    if (!present) failures.push(`${kind}: ${card.name} (${imageName}) fehlt in ${directory}`);
  }
}

const rootFiles = ['index.html', 'favicon.png'];
for (const name of rootFiles) {
  if (!fs.existsSync(path.join(dist, name))) failures.push(`Build-Datei fehlt: ${name}`);
}

if (failures.length) {
  console.error(`Deploy-Prüfung fehlgeschlagen. ${failures.length} erwartete Datei(en) fehlen.`);
  for (const failure of failures.slice(0, 40)) console.error(`- ${failure}`);
  if (failures.length > 40) console.error(`… sowie ${failures.length - 40} weitere.`);
  process.exitCode = 1;
} else {
  console.log(`Deploy-Artefakt vollständig geprüft: ${cardsData.characters?.length || 0} Charaktere, ${cardsData.effects?.length || 0} Taktiken und benötigte Assets vorhanden.`);
}
