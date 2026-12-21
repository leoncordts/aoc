# AoC Übergabe

Antworten an den Nutzer erfolgen auf Deutsch und per du.

## Projekt

Architects of Chaos ist ein Karten-Roguelike mit React und Vite. Der veröffentlichte Kartenbestand wird in `src/data/cards.json` abgelegt.

## Kartenquelle

Das Spiel importiert ausschließlich den Tab `JSON Ref` aus dem Dokument `AoC_JSON_REF` mit der Sheet-ID `1oBdZOpA3B1jIj1wTrMtR43H-pzRgQJmTpFQQw6Xp0HU` und der Tab-ID `1566842489`.

Die stabile Spaltenreihenfolge lautet:

`ID`, `Name`, `Title`, `Faction`, `Type`, `Bio`, `BackText`, `GTI`, `Syn`, `Cost`, `Tech`, `Kapital`, `Einfluss`, `Intrige`, `Sabotage`, `Gewalt`, `Bonus`, `Begründung`, `Bild`, `Moment`.

### Karten ergänzen

- Charaktere brauchen eine eindeutige ID und einen eindeutigen Namen, einen unterstützten Typ und sechs ganze Spielwerte von 20 bis 92 in den Spalten `Tech` bis `Gewalt`.
- Mehrere Werte in `Faction` und `Syn` werden durch Kommas getrennt.
- `Bonus` bleibt bei normalen Charakteren leer. Apex- und Anomaly-Boni verwenden eine Achse und eine flache Zahl, zum Beispiel `capital +10`.
- Effekte verwenden in `Bonus` nur ihre Zielachse, zum Beispiel `tech`. `Cost` muss eine positive Zahl sein und bestimmt Stärke sowie Energiekosten. Bestehende Prozent-Suffixe werden weiter gelesen, ändern aber nicht die Spielstärke. Die sechs Spielwertzellen können bei Effekten leer bleiben.
- Neue Karten und ihre Werte kommen als neue Zeilen in dasselbe Sheet. Dafür sind keine zusätzlichen Spalten, Formeln oder Tabs vorgesehen.
- Eine neue Stat-Achse erfordert zusätzlich Änderungen an Spielregeln, UI und Validierung.

## Import und Prüfung

`updateCards.js` normalisiert die deutschen Spaltennamen, prüft die Pflichtfelder und Kartendaten und migriert sie nach `src/data/cards.json`. Fehler brechen den Import ab, bevor die bestehende JSON-Datei ersetzt wird.

Den veröffentlichten Tab importieren:

```powershell
npm run sync:cards
```

Einen CSV-Export lokal prüfen:

```powershell
npm run sync:cards -- --csv <datei.csv> --no-images --strict
```

Nach relevanten Änderungen mindestens `npm test`, `npm run validate:content` und `npm run build` ausführen.

## Wichtige Dateien

- `updateCards.js` importiert und validiert die Sheet-Zeilen.
- `scripts/migrate-combat-v3.mjs` überführt die sechs Werte in das Laufzeitformat.
- `scripts/validate-content.mjs` prüft Spielinhalte und Taktikverteilung.
- `src/data/cards.json` enthält den zuletzt generierten Kartenbestand.
- `src/logic/combatEngine.js` berechnet Kampfwerte und Schaden.
- `src/components/Card.jsx` rendert die Karten.
