// Google Apps Script: nimmt die nächtlichen Datenbank-Backups vom GitHub-Workflow
// (.github/workflows/db-backup.yml) entgegen und legt sie in einen PRIVATEN Drive-Ordner.
//
// Einrichtung (einmalig):
//   1. script.google.com → "Neues Projekt" → diesen Code einfügen
//   2. Unten bei SECRET denselben Wert eintragen wie im GitHub-Secret DRIVE_BACKUP_SECRET
//   3. "Bereitstellen" → "Neue Bereitstellung" → Typ "Web-App"
//      Ausführen als: "Ich"   |   Zugriff: "Jeder"   → Zugriff erlauben
//   4. Die Web-App-URL ist das GitHub-Secret DRIVE_BACKUP_URL
//
// "Zugriff: Jeder" ist nötig, damit GitHub das Script aufrufen kann. Ohne das SECRET
// wird jede Anfrage abgelehnt. Der Backup-Ordner selbst bleibt privat.

const SECRET = '__DRIVE_BACKUP_SECRET__';
const FOLDER_NAME = 'AoC Datenbank-Backups'; // liegt direkt in "Meine Ablage", NICHT im öffentlichen Karten-Ordner
const KEEP = 30;                             // so viele Backups bleiben liegen, ältere wandern in den Papierkorb

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    if (body.secret !== SECRET) return json_({ ok: false, error: 'unauthorized' });
    if (!/^aoc-backup-[0-9_-]+\.sql\.gz$/.test(body.name || '')) return json_({ ok: false, error: 'bad name' });

    const bytes = Utilities.base64Decode(body.data);
    const folder = getFolder_();
    const file = folder.createFile(Utilities.newBlob(bytes, 'application/gzip', body.name));
    prune_(folder);
    return json_({ ok: true, id: file.getId(), bytes: bytes.length });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

// Zum Testen im Editor ausführen: legt den Ordner an und fragt die Drive-Berechtigung ab.
function setup() {
  Logger.log('Backup-Ordner: ' + getFolder_().getUrl());
}

function getFolder_() {
  const root = DriveApp.getRootFolder();
  const it = root.getFoldersByName(FOLDER_NAME);
  return it.hasNext() ? it.next() : root.createFolder(FOLDER_NAME);
}

function prune_(folder) {
  const files = [];
  const it = folder.getFiles();
  while (it.hasNext()) {
    const f = it.next();
    if (/^aoc-backup-/.test(f.getName())) files.push(f);
  }
  files.sort((a, b) => b.getDateCreated() - a.getDateCreated());
  files.slice(KEEP).forEach(f => f.setTrashed(true));
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
