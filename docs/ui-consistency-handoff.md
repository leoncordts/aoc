# Editorial UI – Übergabe

Die globalen Styles und UI-Primitives verwenden die gemeinsamen Tokens in `src/ui/tokens.css`. Die Karten-CSS und die Spiellogik bleiben für diese Arbeit unverändert.

## Änderungen an Komponenten

- **GameShell** – Den aktiven Bereich mit `aria-current="page"` kennzeichnen. Im Run-Setup die zusätzliche Shell-Aktion auslassen. Der globale Style blendet sie dort bereits aus, damit die Aktion im Inhalt eindeutig bleibt.
- **RunSetupFlow** – Die gewählte Agentenoption mit `aria-pressed` kennzeichnen und nach Möglichkeit `ChoiceTile` verwenden. Der visuelle Auswahlzustand ist bereits vorhanden.
- **Leaderboard** – Den aktiven Tab mit `aria-pressed` kennzeichnen. Die Inline-Farben durch `ui-segmented` oder gemeinsame Klassen ersetzen. Der globale Style berücksichtigt vorübergehend den bestehenden Inline-Zustand.
- **Market** – Packflächen und Aktionen aus den Inline-Styles und den Maus-Handlern lösen. Verfügbarkeit als eigenen Zustand ausgeben und verfügbare Kaufaktionen als primär markieren. Bei fehlenden Credits die bestehende Rückmeldung erhalten.
- **Archiv in App** – Die anklickbaren Überschriften für Agenten und Taktiken als Buttons mit einem sichtbaren Auswahlzustand umsetzen. Dadurch sind sie auch per Tastatur bedienbar.
- **Inventory** – Den Karten-Inspektor in die gemeinsame Dialog-Hülle mit Fokusführung und Escape-Verhalten übernehmen. Die Kartenansicht selbst unverändert lassen.
- **AvatarLab** – Die aktiven Identitäten im Archiv mit einem semantischen Auswahlzustand versehen. Speichern bei unverändertem Zustand tatsächlich deaktivieren. Die verbleibenden fest eingebauten Akzentfarben und Panel-Abstände auf die gemeinsamen Tokens umstellen.
- **RoguelikeMap** – Den Avatar-Labor-Link als Button ausgeben. Die Hinweisfläche und den unteren Statusbereich mit Klassen versehen, damit das Layout ohne strukturelle CSS-Selektoren auskommt. Die vorhandene Tastaturbedienung der Knoten beibehalten.

## Prüfung

`npm run validate:ui` prüft Tokens und Zustände statisch. `npm run test:ui` prüft die Oberfläche in drei Desktop-Auflösungen. Mit `UI_CAPTURE=1` werden Aufnahmen unter `.ui-test-results` abgelegt. Für Edge kann `PLAYWRIGHT_BROWSER_CHANNEL=msedge` gesetzt werden.
