# Mobile Web-App für Architects of Chaos

Architects of Chaos soll sich auf Smartphones wie eine eigens gestaltete Spiel-App bedienen lassen. Die Ansichten sollen bei verschiedenen Bildschirmgrößen stabil bleiben, Animationen flüssig laufen und Karten-Artworks beim Öffnen oder Ziehen ohne sichtbare Ladepause erscheinen.

## Umfang der ersten Etappe

- **Der Kernspielpfad kommt zuerst.** Die erste Etappe umfasst Einstieg, Setup, Weg zum Kampf, Match und Belohnung. Markt, Sammlung, eigenständige Teamplanung und Einstellungen folgen später.
- **Hochformat ist die Hauptansicht.** Der gesamte Weg lässt sich mit aufrechtem Handy spielen. Für Querformat prüfen wir die Erreichbarkeit der Aktionen und den Wechsel mitten in einer Runde.
- Der erste spielbare Durchlauf ist der Solo-Run. Der Spieler startet über „Sofort spielen“, wählt Agent und Loadout, betritt den ersten Knoten, spielt den Kampf und übernimmt eine Belohnung. Die Rückkehr zur Karte mit aktivem zweiten Knoten schließt den Durchlauf ab.
- Die Artworks sollen beim Ziehen, Aufdecken und Öffnen sofort sichtbar sein. Animationen und Bedienflächen sollen sich auf unterschiedlich großen Handys gleich verhalten.

## Ausgangslage vor der Umsetzung

- Die App basiert auf React und Vite und enthält bereits eine Capacitor-Android-Shell.
- Der Artwork-Ordner umfasst etwa 324 MB auf dem Datenträger. Allein die 93 PNG-Dateien belegen rund 245 MiB.
- Kartenbilder werden derzeit lazy und asynchron decodiert. Ein verzögerter Preloader fordert für Inventarkarten drei mögliche Dateiendungen an.
- Die globalen Styles enthalten viele auf schmale Viewports gerichtete Media Queries. Die UI-Tests prüfen derzeit Desktop-Viewports.
- Die Roguelike-Karte besitzt eine Pointer-Event-Drag-Logik mit `requestAnimationFrame`, die als Muster für weitere Touch-Flows dienen kann.

## Eine Runde im Hochformat

| Bereich | Was der Spieler sieht und tut |
|---|---|
| Oben | Gegner, Lebenspunkte und Zugstatus bleiben beim Kartenwechsel an derselben Stelle. |
| Mitte | Die vollständige PC-Spielkarte steht im Hochformat auf dem Feld. Ein Tipp auf eines ihrer sechs Wertfelder wählt den Wert, ein Tipp auf das Artwork öffnet die Details. |
| Unten | Unter der aktiven Karte stehen die Aktionen der Spielphase. Am unteren Rand liegen die Handkarten und die Taktik als kleine, leicht aufgefächerte Karten. Antippen oder Ziehen aufs Feld aktiviert die Karte. |

Auf kurzen Displays geben Artwork und Abstände zuerst Platz ab. Für die Wahl eines Werts und den anschließenden Angriff genügt der sichtbare Bildschirm. In den Kartendetails darf der Text scrollen. Schließen führt zur selben Karte und Auswahl zurück.

## Reihenfolge der Umsetzung

Der folgende Ablauf wurde für die erste Etappe freigegeben.

1. **Den ersten Run auf dem Handy messen.** Den vorhandenen Test für den ersten gewonnenen Knoten mit Touch-Eingaben ausführen. Für kleine und große Displays festhalten, ob die Hauptaktionen erreichbar sind. Einen ersten und einen wiederholten Durchlauf aufzeichnen und Bildanfragen, übertragene Bytes und ausgelassene Frames vergleichen. [Vorhandener Run-Test](../e2e/run-journey.spec.js)
2. **Eine Kampfrunde mobil gestalten.** Prototypisch den Ablauf „Wert wählen → angreifen → Clash ansehen → weiter“ ausarbeiten. Für Status, Karten und Hauptaktionen feste Plätze vorsehen. Auf kleineren Displays sollen Abstände und Artwork-Größe nachgeben. Die sechs Werte und die Hauptaktion bleiben mit dem Finger erreichbar. Das Layout an kurzen Displays und mit eingeblendeter Browserleiste prüfen.
3. **Kartendateien eindeutig zuordnen.** Aus den Originalen beim Build kleine Vorschaubilder, Spielgrößen und Detailbilder erzeugen und WebP anhand exemplarischer Portraits prüfen. Eine gemeinsame Zuordnung liefert für jede Karte und Größe den genauen Pfad. Import, Renderer und Deployment mit Charakter-, Taktik- und Avatarkarten durchspielen. [Kartenrenderer](../src/components/Card.jsx) · [Kartenimport](../updateCards.js)
4. **Das Bild vor der Interaktion vorbereiten.** Die Kampfansicht kennt die ersten drei Charaktere der Hand beim Start. Deren Spielbilder und die erste Taktik zuerst laden und decodieren. Dann die nächste bekannte Ziehkarte vorbereiten. Für die Belohnung die Bilder aus `rewardData.draft` schon in der Ergebnisübersicht laden. Beim Öffnen einer Karte sofort das vorhandene Bild zeigen und die Detailgröße einsetzen, sobald sie bereit ist. Bei langsamem Erstabruf bleibt die Rückseite bis zum Aufdecken sichtbar. Bei einem Ladefehler zeigt die Karte Namen und Werte, und der Zug geht weiter. [Kampf und Hand](../src/components/MatchEngine.jsx) · [Belohnung und Kartenwahl](../src/components/RoguelikeReward.jsx)
5. **Den Durchlauf schließen.** Einstieg, Setup, Knotendetails, Kampf und Belohnung mit den erprobten Layoutregeln verbinden. Tippen, Wischen und das Schließen von Details per Touch prüfen. Beim Wechsel der Ausrichtung sollen Auswahl und laufende Runde erhalten bleiben.
6. **Auf Geräten abnehmen.** Den Durchlauf auf einem iPhone und einem Android-Gerät der Mittelklasse mit leerem und warmem Cache wiederholen. Aufzeichnungen mit den Ausgangsmessungen vergleichen. Zusätzlich reduzierte Bewegung und den bestehenden Desktop-Durchlauf prüfen.

## Abnahme

- **Spielbarkeit.** Den Solo-Run bei 360 × 640, 390 × 844 und 430 × 932 CSS-Pixeln vollständig per Touch bis zum zweiten Knoten spielen. Einmal mitten in der Wertwahl ins Querformat und zurück drehen. Die Auswahl bleibt erhalten. Die eingeblendete Tastatur beim Codenamen und die Browserleiste dürfen die nächste Aktion nicht verdecken.
- **Artwork.** Zwischen der ersten Eingabe und dem Aufdecken getrennt die Wartezeit und die sichtbaren Frames prüfen. Bei vorbereitetem Bild beginnt die Bewegung mit der Eingabe. Das Artwork erscheint im ersten Frame der Vorderseite und bleibt beim Ziehen und Vergrößern sichtbar. Den Versuch mit leerem Cache und gedrosseltem Netz wiederholen. Die Aufzeichnung zeigt auch Wartezeit auf der Rückseite.
- **Animation.** Auf einem Android-Gerät der Mittelklasse mit 60-Hz-Anzeige zehn Zieh-, Öffnungs- und Clash-Sequenzen aufzeichnen. Als Ziel mindestens 95 Prozent der Animationsframes innerhalb eines Bildintervalls von rund 16,7 ms ausgeben. Auffällige Stellen im Vergleich zur Ausgangsmessung untersuchen. Dekorative Effekte bei reduzierter Bewegung zurücknehmen und die Ergebnisanzeige gut lesbar halten.
- **Regression.** Den Ablauf in Safari auf dem iPhone und Chrome auf Android nachvollziehen. Desktop-Spielablauf, Kartenvalidierung, Tests und Produktionsbuild prüfen. Die Gerätewerte werden während der Umsetzung erhoben.

## Stand der ersten Etappe

Der Solo-Kernspielpfad ist im Projekt umgesetzt. Auf einem neuen Testrechner die Browser einmal mit `npx playwright install chromium webkit` installieren. `npm run test:mobile` baut die Produktionsversion und prüft den Ablauf mit Touch-Eingaben in beiden Browser-Engines. Dazu gehören die Drehung während der Wertwahl, die Wiederaufnahme nach einem Neuladen und die Auswahl der ersten Belohnung. Ein eigener Test verzögert die Kartenbilder und beantwortet die Anfragen anschließend mit einem Fehler.

Beim Versuch mit 1,6 Mbit/s und 100 ms zusätzlicher Latenz zeigte die Detailansicht beim Öffnen bereits das 480 Pixel breite Spielbild. Das galt beim ersten und beim wiederholten Durchlauf. Beim Wechsel auf eine vorbereitete Handkarte entstanden in beiden Fällen null zusätzliche Artwork-Anfragen. Das Build erzeugt 224 unterschiedliche Spielbilder mit zusammen rund 12 MiB. Der Client fordert sie passend zur Spielsituation an.

Mit der vollständigen PC-Spielkarte wurden je zehn Zieh-, Öffnungs- und Clash-Sequenzen bei 390 × 844 CSS-Pixeln gemessen. In Edge mit Touch-Emulation lagen 95 Prozent der Abstände zwischen Animationscallbacks beim Ziehen und Öffnen bei höchstens 7,1 ms und beim Clash bei höchstens 7,0 ms. Beim Ziehen lagen 2 von 396 Abständen über 33 ms, beim Öffnen 0 von 278 und beim Clash 10 von 4.044.

Für den Test auf einem eigenen Handy im gleichen WLAN im Projektordner `npm run dev` starten und die von Vite unter `Network` ausgegebene Adresse auf dem Handy öffnen. Die Abnahme mit echter Bildschirmtastatur, mobiler Browserleiste und die Messung der Bildrate auf einem Mittelklasse-Android sind noch offen.
