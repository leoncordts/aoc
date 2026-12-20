# Architects of Chaos

Ein deutschsprachiges digitales Trading-Card-Game über historische und
gegenwärtige Machtfiguren. Das Spiel kombiniert klassische Kartenwerte mit
Fraktionssynergien, Taktikkarten, KI-Duellen, einem Roguelike-Modus und
Peer-to-Peer-Multiplayer.

Live-Version: <https://leco1904.github.io/architects-of-chaos/>

## Aktueller Umfang

- 173 Charakterkarten und 41 Taktikkarten
- acht Kampfwerte pro Charakter
- Offline-Training gegen vier KI-Schwierigkeitsgrade
- Ghost-Node-Roguelike mit Karte, Events, Belohnungen und Bosskämpfen
- Inventar, Deckbau, Upgrades, Shop, Missionen und Achievements
- P2P-Multiplayer und Co-op über PeerJS
- optionale Accounts, Cloud-Saves, Freunde, Nachrichten und Leaderboards über Supabase
- Web-Build, Electron-Desktop-App und ein Capacitor-Android-Projekt
- deterministische Run-Seeds, Daily Breach, Ascension, Ghost-Ränge und Run-Scoring

## Lokale Entwicklung

Voraussetzung ist eine aktuelle Node.js-LTS-Version.

```bash
npm install
npm run dev
```

Die App funktioniert ohne Supabase im Offline-Modus. Für Accounts und
Cloud-Funktionen werden diese Variablen in `.env.local` benötigt:

```dotenv
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

## Wichtige Befehle

```bash
npm run dev          # Vite-Entwicklungsserver
npm run build        # reproduzierbarer Produktions-Build nach dist/
npm test             # Spiellogik-Regressionstests
npm run lint         # statische Prüfung des eigenen Quellcodes
npm run check        # Karten, Tests, Lint und Produktions-Build
npm run validate:content # Kartenstruktur und lokale Artworks prüfen
npm run sync:cards   # Karten und neue Bilder bewusst aus Google aktualisieren
npm run electron:dev
npm run electron:build
```

`npm run sync:cards` verändert `src/data/cards.json` und kann neue Dateien
unter `public/photos/` anlegen. Der normale Build greift absichtlich nicht auf
Google Sheets oder Google Drive zu.

## Architektur in Kürze

- `src/App.jsx`: Navigation, Persistenz, Accounts, Lobby und übergreifender Spielzustand
- `src/components/MatchEngine.jsx`: Kampfablauf und Netzwerksynchronisation
- `src/logic/combatEngine.js`: zentrale, getestete Kampfwerte, Kosten und Schadensauflösung
- `src/logic/gameLogic.js`: KI-Regeln und Kompatibilitätsschicht zur Kampf-Engine
- `src/logic/roguelikeEngine.js`: Run-Erzeugung, Fortschritt, Ghost-Ränge und Daily-Seeds
- `src/logic/saveSchema.js`: versionierte lokale Saves und Migration alter Spielstände
- `src/logic/networkProtocol.js`: versionierte und validierte Peer-Nachrichten
- `src/logic/random.js`: reproduzierbare Zufallsströme für Runs und Drafts
- `src/data/cards.json`: generierter Kartenbestand
- `src/components/Card.jsx`: Kartenrenderer und Bildauflösung
- `updateCards.js`: Import aus dem veröffentlichten Google Sheet und Drive
- `electron-main.cjs`: Desktop-Shell und Auto-Updater
- `capacitor.config.json` / `android/`: Android-Shell

## Bekannte technische Baustellen

- `App.jsx` und `MatchEngine.jsx` sind noch zu große Monolithen und sollten in
  klar getrennte Features, Hooks und Protokollmodule zerlegt werden.
- Der aktuelle Linter läuft ohne Fehler, meldet aber weiterhin Legacy-Warnungen,
  insbesondere Hook-Abhängigkeiten und ungenutzte Variablen.
- Die großen Ansichten werden inzwischen lazy geladen; Bilder und Soundtracks
  sind aber kaum komprimiert und dominieren weiterhin Download- und Installergröße.
- Multiplayer, Supabase-Schema und die vollständigen Roguelike-Pfade brauchen
  zusätzliche automatisierte Integrations- und Zwei-Peer-End-to-End-Tests.

Die abgeschlossenen Fundament-Phasen und der nächste Produkt-Backlog stehen in
[`docs/ROADMAP.md`](docs/ROADMAP.md).

## Daten und Veröffentlichungen

Der Kartenbestand wird extern gepflegt und mit `npm run sync:cards`
eingelesen. Web-Deployments laufen über GitHub Pages. Desktop-Releases werden
mit Electron Builder erzeugt; die Android-App verwendet den Inhalt aus
`dist/`.
