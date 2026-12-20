# Architects of Chaos – Produkt-Roadmap

## Status der Fundament-Phasen

### Phase 1 – Stabiles Fundament

- zentrale Kampf-Engine mit Regressionstests
- validierter Kartenbestand und einheitliche Bildnamen
- versionierte lokale Saves mit Migration und Fallbacks
- expliziter Karten-Sync statt Netzwerkzugriff beim Build
- vollständiger Offline-Fallback für Supabase
- reproduzierbarer Web-Build und Produktions-Audit ohne bekannte Runtime-Lücken

### Phase 2 – Roguelike-Kern

- reproduzierbare Run-Seeds und sektorspezifische Gegner-Decks
- verzweigte Node-Karte mit Kampf, Elite, Boss, Events, Safehouse und Markt
- persistenter Run-Zustand, Drafts, Vault, Augments und Niederlagenbehandlung
- Score, Flawless-Serien und Run-Statistiken

### Phase 3 – Meta-Progression

- Ghost-XP, Ränge und dauerhaft gespeicherte Statistiken
- Rang-Freischaltungen für Start-HP, Credits, Daily Breach und Ascension
- täglicher UTC-Seed für vergleichbare Daily Runs
- Ascension-Modifikatoren für Gegner-HP, Schwierigkeit und Belohnungen

### Phase 4 – Co-op-Fundament

- versioniertes Peer-Protokoll mit Typ-, Größen- und Payload-Prüfung
- Client-Nachrichten-Whitelist und Host-gesteuerte Master-Snapshots
- Epoch-, Barrier- und Desync-Synchronisation
- hostseitige Auflösung der gebündelten Kampfaktionen

Vor einem öffentlichen Co-op-Release bleibt ein echter Zwei- bis Vier-Peer-Soak-Test
Pflicht. Der aktuelle Stand ist technisch vorbereitet, aber noch kein Ersatz für
Last-, Disconnect- und Reconnect-Tests auf mehreren Rechnern.

### Phase 5 – Browser-Polish und Performance

- Lazy Loading für die großen Screens und getrennte Vendor-Chunks
- Haupt-Chunk unter 300 kB statt eines einzelnen Bundles über 1 MB
- lazy geladene und asynchron decodierte Kartenbilder
- stabile visuelle Partikel statt Render-Zufall
- Tastatur-Fokus und `prefers-reduced-motion`
- erfolgreicher Desktop-Browser-Smoke-Test bis zur ersten aufgelösten Kampfrunde

## Nächster Produkt-Backlog

1. **Balance-Telemetrie:** Runs, Pick-Rates, Todesursachen und Karten-Winrates lokal
   bzw. anonymisiert erfassen; danach Schwierigkeitskurve statt Bauchgefühl tunen.
2. **Mehr Run-Varianz:** weitere Events, Elite-Archetypen, Boss-Phasen,
   Flüche/Segen und Build-definierende Relikte.
3. **Co-op-Soak-Test:** zwei bis vier echte Browser-Instanzen, Reconnects,
   AFK-Timeouts, Host-Abbruch und absichtlich verspätete Pakete automatisieren.
4. **Onboarding:** interaktives Erstmatch, klarere Tooltips und sichtbare
   Ursache-Wirkungs-Ketten für Fraktions- und Taktikboni.
5. **Content-Pipeline:** Bildkompression, Lizenz-/Quellennachweise und CI-Prüfung
   des Karten-Sheets vor Deployments.
6. **Release-Gate:** Playwright-E2E für Offline-Login, Run-Start, Kampf,
   Belohnung, Save/Resume und klassischen 1v1/KI-Modus.

## Definition für den ersten öffentlichen Roguelike-Release

- kein kritischer Desync in einem 60-Minuten-Co-op-Soak-Test
- mindestens drei klar unterscheidbare viable Builds
- vollständiger Run mit Controller/Maus/Tastatur ohne Sackgasse
- Save/Resume nach Browser-Reload und Versionsmigration getestet
- stabile 60 FPS auf einem mittleren Laptop; keine einzelnen JS-Chunks über 500 kB
- Karten- und Asset-Validator, Unit-Tests, Lint und Build grün
