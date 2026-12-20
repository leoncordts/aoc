# Übergabe: Architects of Chaos (AoC)

Für einen Coding-Agenten ohne Vorwissen. Antworten an den Nutzer immer auf Deutsch, per du.
Der Nutzer will nur sagen, was neu/kaputt ist; der Agent committet, pusht und deployt selbst.

## Projekt in 30 Sekunden
- Kartenspiel-Roguelike (React 19 + Vite) mit realen/historischen Personen als Karten.
- Repo: github.com/leoncordts/aoc. Live: https://leoncordts.de/aoc
- Deploy = Push auf `main` → GitHub Actions (`.github/workflows/deploy.yml`): `npm ci` → `node updateCards.js`
  (Karten aus Google Sheet) → `npm test` + `npm run validate:content` → Build → GitHub Pages.
  Nachts 03:17 UTC derselbe Lauf; Kartenänderungen committet ein Bot → vor jedem Push `git pull --rebase`.
- Lokal: `npm ci`, `npm run dev`, `npm test` (node --test, 69 Tests), `npm run validate:content`,
  `node scripts/simulate-combat.mjs 50000` (Balancing-Simulation), Playwright-E2E in `e2e/`.

## Wichtige Dateien
- `src/logic/combatEngine.js`: Kampfregeln. Schaden: höherer Wert gewinnt, Verlierer zahlt 20 + Differenz
  (max 40), Gleichstand 0; Block gratis (−10 wenn verloren); Konter 2 Energie (wie Block, gewonnen → Angreifer zahlt);
  All-In ×2 beidseitig; Krise ×1,5; max 80 pro Treffer. `getCombatValueBreakdown` = einzige Wertberechnung
  (Basis, Level +2/Lvl, Aura, Fraktion, Taktik). Aura (Apex/Anomaly): halber Sheet-PassiveVal, +2/Lvl, max 15.
- `src/logic/gameLogic.js`: KI. Stufen 1–4 (Trainee/Operative/Strategist/Architect ≈ 10/30/50/70 % Siege),
  KI verteidigt blind (kennt Angriffswert nicht).
- `src/logic/roguelikeEngine.js`: Run-Balance (Gegnerprofil je Sektor, GTI-Bänder, Sieg-Heilung 10 %, Elite-Bonus).
- `src/components/MatchEngine.jsx` (Kampf-UI), `Card.jsx` + `CardOverhaul.css` (Kartendesign), `App.jsx` (alles andere).
- `updateCards.js`: Import Google Sheet → `src/data/cards.json`; `--csv datei.csv` zum lokalen Testen, `--force`.
- `scripts/migrate-combat-v3.mjs`: übernimmt Sheet-Spalten "Spiel Tech…Spiel Gewalt" 1:1 (alte 8-Werte-Umrechnung nur Fallback).

## Kartendaten (Google Sheet)
- Doc 1oBdZOpA3B1jIj1wTrMtR43H-pzRgQJmTpFQQw6Xp0HU; das Spiel liest NUR den Tab "JSON Ref" (gid 1566842489,
  "im Web veröffentlicht", URL in updateCards.js).
- Spalten U–AA: "Spiel Tech/Kapital/Einfluss/Intrige/Sabotage/Gewalt" (20–92) + "Begründung". GTI = Gesamtstärke.
- NIE die ganze xlsx per "Tabelle ersetzen" hochladen (Tab-IDs ändern sich → Import bricht). Nur den Tab "JSON Ref"
  per Datei → Importieren → CSV → "Aktuelles Tabellenblatt ersetzen".

## !!! DRINGEND (offen beim Abbruch)
1. **Im Sheet sind die Spalten U–AA verrutscht** (Tab wurde vermutlich sortiert): 162 Karten tragen die Spielwerte
   einer anderen Person. Live ist noch korrekt, aber der nächste Import würde Müll übernehmen.
   → Branch `apex-momente` enthält in `updateCards.js` einen **Schutz** (verweigert, wenn >15 Karten auf einmal
   völlig andere Werte haben). Getestet: greift. **Sofort nach `main` bringen** (nur updateCards.js reicht als Hotfix),
   dann ist der Nachtlauf harmlos.
2. Branch `apex-momente` (WIP, nicht gemergt) enthält außerdem:
   - Bauchbinde: Kartentitel unter dem Namen sichtbar (CardOverhaul.css `.card-title`), Bio über BackText auf der Rückseite.
   - Neue Sheet-Spalten "Bild" (Porträt-Dateiname, z. B. `altman`) und "Moment" (Text im Aura-Schild) → `imageName`, `moment`.
   - `getPortraitName` in `src/logic/imageNames.js`.
   Vor dem Merge: `npm test`, `npm run validate:content`, Build, E2E, Karten im Browser ansehen.
3. **Neuen "JSON Ref"-Tab bauen** (Wunsch des Nutzers): `tools/kartenwerte/build-jsonref.py`.
   - **Fehler im Skript beheben:** Spielwerte + Begründung für bestehende Personen IMMER per Name aus
     `tools/kartenwerte/final.json` nehmen (nicht aus den verrutschten Sheet-Zellen). GTI aus dem Sheet behalten
     (die ist korrekt; Hitler = 101 vom Nutzer).
   - Skript ersetzt 37 nichtssagende Titel (Bauchbinden), entfernt Auren bei Nicht-Apex, fügt 8 Apex-Moment-Karten
     hinzu (IDs 301–308, FIFA-TOTW-Prinzip, eigene Karte neben der Basiskarte, Name mit Jahr, z. B. "Sam Altman ’22",
     Aura +10 = PassiveVal 20): Altman ChatGPT-Launch ’22 (Tech), Oppenheimer Trinity-Test ’45 (Gewalt),
     Satoshi Genesis-Block ’09 (Kapital), Jobs iPhone-Keynote ’07 (Einfluss), MLK I Have a Dream ’63 (Einfluss),
     Snowden NSA-Leak ’13 (Intrige), Assange Cablegate ’10 (Sabotage), Soros Schwarzer Mittwoch ’92 (Sabotage).
     Werte = Basisperson + 6 auf der Moment-Achse. Die 10 alten Apex-Karten hat der Nutzer selbst auf `std` gesetzt — so lassen.
   - Aufruf: `python tools/kartenwerte/build-jsonref.py <ausgabeordner> "<veröffentlichte CSV-URL>" src/data/cards.json`
     (Skript erwartet final.json im Ausgabeordner → vorher dorthin kopieren). Ergebnis lokal prüfen mit
     `node updateCards.js --csv <neue.csv> --no-images --force --out /tmp/x.json`, dann CSV dem Nutzer geben
     (Upload wie oben), danach Branch mergen und deployen. Nach dem Upload ggf. einmal `--force`-Import nötig
     (der Schutz würde sonst die Korrektur blockieren) → im Workflow oder lokal `node updateCards.js --force` + Commit.

## Weitere offene Punkte
- Kartenbegründung (`statNote`) wird noch nirgends angezeigt (Idee: Lexikon/Hover).
- Belohnungs-Folgebildschirme (Kartenwahl, Vault-Ersetzen, Augment) noch im alten Neon-Stil.
- Drive-Backup: Secret `DRIVE_BACKUP_URL` fehlt (Apps Script `tools/drive-backup.gs`, Anleitung `supabase/BACKUP.md`).
- Admin: Nutzer per Agent-ID in Supabase-Tabelle `admins` eintragen, sobald er sie nennt.
- Sabotage ist selten stärkster Wert (Inhalt: mehr Saboteure), Kapital häufig.

## Arbeitsweise, die gut funktioniert hat
- Änderungen an Regeln/Balance immer erst per Simulation belegen, dem Nutzer Zahlen + Empfehlung geben.
- UI-Änderungen mit Playwright (Edge: `channel: 'msedge'`) screenshotten, bevor deployt wird.
- Git Bash auf Windows: `MSYS_NO_PATHCONV=1` wenn Pfade wie `/aoc/` als Argumente/Env übergeben werden.
