# Erste Spielerreise

## Übergabe für die Integration

Der Prolog führt nach der Codename-Eingabe zur Agentenauswahl, zum vorausgefüllten Loadout und zur Startbestätigung. Auf der Karte zeigen Knotendetails die Basisbelohnung und die gegnerische Integrität. Events und kostenpflichtige Safehouses lassen sich ohne Transfer oder Heilung passieren.

## Schnittstellen

- `MatchEngine` akzeptiert optional `onPause`. Ein pausierter Solo-Kampf startet am Knotenanfang erneut. Der Prolog setzt nach dem letzten abgeschlossenen Clash fort.
- `AvatarLab` akzeptiert `startInCreate` und `onCreated`, damit die Erstellung aus dem Run-Setup zur Agentenauswahl zurückführt.
- `RoguelikeReward` akzeptiert `onStageChange` und `onContinueEndless` für die Wiederherstellung und den optionalen Endlosmodus.
- `advanceRoguelikeRun(run, { continueEndless: true })` wechselt nach dem letzten Boss in den nächsten Sektor. `endless` kennzeichnet die Fortsetzung.
- `onInstantHeal(0)` überspringt ein Solo-Safehouse ohne Heilung und rückt zum nächsten Knoten vor.

Die optionalen Felder `pendingEncounter`, `pendingEvent` und `pendingReward` liegen im bestehenden `active_run`-JSON. Die Belohnung enthält bei Bedarf ihre `stage`. Die Migration behält diese Felder bei. Die Loadout-Auswahl wird lokal unter `aoc_run_setup_draft` gesichert. Eine Datenbankmigration ist dafür nicht vorgesehen.

## Prüfung

`npm test` prüft die Checkpoint- und Fortschrittslogik. `npm run test:e2e -- e2e/run-journey.spec.js e2e/help.spec.js` prüft den Einstieg, den ersten echten Kampf, Agentenerstellung, Unterbrechung, Events, Belohnung und den Abschluss. Späte Stationen werden mit gespeicherten Testständen geöffnet. Cloud-Synchronisierung erfordert eine konfigurierte Anmeldung und wird von diesen Offline-Tests nicht geprüft.
