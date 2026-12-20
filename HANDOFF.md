# Übergabe an die nächste Claude-Code-Sitzung (vor dem Merge löschen)

Stand 20.12.2026, Branch `schritt-2-engine`. Der Nutzer macht am PC weiter und will nur sagen, was neu
soll oder gefixt werden muss. Claude committet, pusht und deployt selbst (Deploy = Push auf `main`,
GitHub Actions baut nach https://leoncordts.de/aoc). Antworten auf Deutsch, per du.

## Roadmap
1. Sicherheit, Build, Datenprüfung: **erledigt** (auf main)
2. Spielregeln aus MatchEngine.jsx herauslösen, Zufall mit Seed, Tests: **fast fertig, dieser Branch**
3. Host-autoritatives Coop
4. App.jsx aufteilen
5. Umfang auf den Roguelike-Modus reduzieren

## Was in diesem Branch steckt
- `src/logic/engine/`: reine Regeln ohne React
  - `rng.js`: Zufall mit Seed
  - `factions.js`
  - `stats.js`: computeStatValue, die eine Stelle für Clash-Werte
  - `clash.js`: Schaden, Kosten, Energie
  - `crisis.js`
  - `deck.js`
  - `simulate.js`: KI gegen KI
- `gameLogic.js`: nur noch KI. Neu ist `decideAIAction`. Das tote `resolveRound` und die doppelten Helfer sind entfernt.
- `MatchEngine.jsx` nutzt die Engine; die drei Kopien der Wert- und Schadensformel sind weg. Neues optionales Prop `seed`.
- Ein Äquivalenztest mit 180.000 Vergleichen gegen den alten Code ergab 0 Abweichungen.
- Bewusst behobene Bugs:
  - Die Konter-Energie-Rückerstattung wurde überschrieben.
  - Coop-Partner rechneten mit einer abweichenden Schadensformel.
  - Beim Abbrechen wurden Sektor-Kosten falsch erstattet.
  - Avatar-Bilder hatten den kaputten Pfad `/aoc./photos`.
- `npm test`: vitest, 41 Tests grün.
- `npm run simulate`: Balancing-Simulation.

## Noch offen in Schritt 2
- Ein Kampf im Roguelike-Modus wurde noch nicht im Browser durchgespielt. Das Training-Match lief komplett ohne JS-Fehler. Der Headless-Edge-Test ist danach abgestürzt.
- Danach: `npm test` und `npm run build` laufen lassen, HANDOFF.md löschen, nach `main` mergen, pushen, Deploy-Workflow beobachten.
- Optional: `npm test` vor dem Build in `.github/workflows/deploy.yml` einbauen.

## Befunde für den Nutzer (Balancing, noch nicht besprochen)
- Laut Simulation gewinnt der Spieler zu ~83 %, auf allen 4 KI-Stufen fast gleich. Die Stufen unterscheiden sich kaum.
- Ursachen im Code:
  - Die KI verteidigt immer mit ihrer ersten Handkarte (aActiveIdx wird nur im KI-Angriff gesetzt).
  - Die KI verbraucht ihre Taktik-Karte nie.
- Der GTI-Wert korreliert nur mit 0,43 mit der Siegquote.
- Die Stat- und Kategorie-Ideen (5 Machtquellen usw.) wurden dem Nutzer vorgeschlagen. Er hat noch nicht entschieden.

## Weitere offene Punkte
- Drive-Backup: Der Nutzer muss noch das Apps Script anlegen und die Web-App-URL schicken. Dann folgen `gh secret set DRIVE_BACKUP_URL -R leoncordts/aoc` und ein Testlauf von `db-backup.yml`. Die Vorlage liegt in `tools/drive-backup.gs`; das Secret steht nur lokal auf dem alten Rechner, sonst neu erzeugen.
- Admin: Sobald der Nutzer sich registriert und seine Agent-ID nennt, kommt er in die Tabelle `admins`, ebenso später MANU und ELSON.
- UI: Der Nutzer schickt das neuere Design später vom PC.
- Bilder: Das Spiel probiert pro Bild png, dann jpg, dann jpeg. Das erzeugt viele 404-Meldungen; ein Endungs-Manifest aus updateCards.js würde helfen.

## Setup auf einem neuen Rechner
- Benötigt werden Node 24+ und git.
- GitHub: `gh auth login` mit dem Account `leoncordts`, danach `gh auth setup-git`.
- Repo:
  - Origin: https://github.com/leoncordts/aoc
  - Altes Repo: leco1904/architects-of-chaos
- Supabase: Projekt-Ref `rcedfgmqlgheozarwebj` (eu-central-1). Die CLI braucht `supabase login` und `supabase link`.
- Secrets gehören NIE ins Repo.
  - Für lokales Dev braucht es `.env.local` mit `VITE_SUPABASE_URL` und `VITE_SUPABASE_ANON_KEY` (publishable key aus dem Supabase-Dashboard).
  - In GitHub-Actions-Secrets sind schon gesetzt: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_DB_URL`, `DRIVE_BACKUP_SECRET`.
- DB-Backups enthalten Passwort-Hashes. Sie gehören nur in den privaten Drive-Ordner „AoC Datenbank-Backups“, nie in den öffentlichen Kartenbilder-Ordner.
- Vor jedem Push `git pull --rebase`: Der Bot committet nachts Karten-Updates.
