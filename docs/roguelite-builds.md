# Roguelite-Builds

## Belohnungen und Regeln

Die bestehenden Ghost-Module bleiben erhalten. Der EP-Kondensator gibt zu Kampfbeginn 2 EP bis zum Limit von 10. Der Data Siphon erhöht die Node-Credits um 20 % je Modul, der Vault Expander schafft einen weiteren Reserveplatz. Scanner und Crisis Anchor liefern Informationen zu Beginn des Kampfes beziehungsweise bei einer bevorstehenden Krise. Zusätzliche Kopien dieser beiden Informationsmodule bringen keinen weiteren Anzeigeeffekt.

Nach einem Sieg werden bis zu 10 % der maximalen HP wiederhergestellt. Elite-Kämpfe verbessern zusätzlich die stärkste Nicht-Avatar-Karte. Beim Kartendraft entfällt pro Angebot eine Chance von 30 % auf ein Upgrade einer aktiven Karte. Encrypted Nodes können ein Ghost-Modul vergeben und bieten eine Auswahl aus drei Modulen. Die vorhandene Ziehung ist seedbasiert und berücksichtigt die aktuelle Deckzusammensetzung nicht.

Fraktionen werden ab drei passenden Karten aktiv. Ein Fraktionsmodul aktiviert den vorhandenen Bonus auch bei weniger Karten. Der Bonus gilt weiterhin nur für Karten dieser Fraktion. Ein Stat-Modul erhöht eine Achse für alle Karten um 5. Es nutzt die bestehende Aura-Berechnung. Auf derselben Achse zählt nur der höchste Wert aus Aura und Stat-Modulen. Kartenwerte bleiben bei 130 gedeckelt.

Eine passende Taktik wirkt auf ihre Zielachse, kostet zusätzliche EP und erhält bei einer passenden Signatur den Signaturbonus. Der letzte Angriffsstat bleibt für den nächsten Angriff gesperrt. Deshalb lohnt sich neben der Hauptachse eine zweite starke Achse.

## Build-Richtungen

| Richtung | Module und Fraktionsbonus | Entscheidungen |
| --- | --- | --- |
| Technik | Tech-Relais und Kartell-Netz. Tech Cartel gibt +8 Tech und +4 Sabotage. | Tech-Taktiken und passende Signaturen bevorzugen. Im TECH-Sektor sind Taktiken günstiger. |
| Finanznetz | Kapital-Reserve und Finanznetz. Finance Elite gibt +8 Kapital und +4 Intrige. | Kapital-Taktiken ergänzen das Deck. Data Siphon erhöht langfristig die Credits, liefert im Kampf aber keinen Wertbonus. |
| Öffentlichkeit | Medienarchiv und Narratives Netz. Narrative Matrix gibt +8 Einfluss und +4 Sabotage. | Einfluss-Taktiken mit passenden Signaturen kombinieren. Die Hegemony-Sektorregel gibt bereits mindestens +5 Einfluss-Aura. |
| Nachrichtendienst | Geheimakten und Nachrichtennetz. Intelligence Syndicate gibt +8 Intrige und +4 Tech. | Intrige und Tech als wechselnde Angriffsachsen nutzen. Taktiken gezielt nach Signatur und EP-Kosten auswählen. |
| Systemdruck | Systemdruck und Fanatiker-Netz. Fanatics gibt +8 Sabotage und +4 Einfluss. | Sabotage mit Einfluss abwechseln. Vor der Fraktionswahl prüfen, wie viele passende Karten im Deck liegen. |
| Hegemonie | Machtreserve und Hegemonie-Netz. Hegemony gibt +8 Einfluss und +4 Gewalt. | Gewalt-Modul mit Einfluss-Karten verbinden. Der Fraktionsbonus stärkt vor allem Einfluss, die zweite Achse hilft bei der Angriffssperre. |

Im aktuellen Kartenpool passen beispielsweise Sam Altman und GPU-Priorisierung zu Technik, Larry Fink und Schwarze Kassen zum Finanznetz sowie J. Edgar Hoover und Schatten-Kabinett zum Nachrichtendienst. Für Fanatics mit Sabotage und Hegemony mit Gewalt gibt es aktuell keine passende Taktik-Signatur im Pool. Der Grundbonus passender Taktiken gilt trotzdem.

Die Module werden einzeln gezogen und müssen nicht als Paar gewählt werden. Bei einer bereits aktiven Fraktion hat das zugehörige Fraktionsmodul keinen zusätzlichen Effekt. Ohne passende Karte wirkt es erst nach einem Deckwechsel. Vorhandene Auren können ein Stat-Modul übertreffen. Die automatische Modulvergabe kann deshalb ein momentan wirkungsloses Modul liefern.

Gespeicherte Augments bleiben beim Laden erhalten. Der erweiterte Katalog verändert künftige Ziehungen gegenüber älteren Spielversionen mit demselben Seed. Innerhalb derselben Katalogversion bleiben die Ziehungen reproduzierbar.

## Balance prüfen

`node scripts/simulate-rogue-builds.mjs 300` führt pro Vergleich 300 Seeds mit vertauschten Seiten aus. Die Simulation nutzt echte Karten, gezielt passende Taktiken und die vorhandenen Funktionen für Werte, Kosten, Schaden, Krisen und Regeneration. Sie vergleicht jedes Modul und jedes Paar mit demselben Deck ohne Module. Anschließend treten die sechs Richtungen gegeneinander an. Die Ergebnisse stehen in `artifacts/rogue-build-balance.json`.

Der Standard verwendet 180 HP pro Seite und neutrale Sektorregeln. Das isoliert die Build-Unterschiede und bildet keine vollständigen Runs ab. Die Auswahlpolitik ist auf beiden Seiten gleich. Taktiken werden nach Verbrauch gezogen, ein erneutes Mischen des Taktik-Ablagestapels und manuelle Entscheidungen bleiben unberücksichtigt. Nach 250 Phasen zählt ein offener Kampf als Remis. Ein optionaler zweiter Parameter testet einen anderen Stat-Bonus. Der dritte setzt die HP, etwa mit `node scripts/simulate-rogue-builds.mjs 120 - 500`. Der Bindestrich verwendet den Bonus aus dem Katalog.

`improvedBestAttack` misst den Anteil der Stichproben, in denen sich der beste legale Angriff verbessert. `baselineLeftWinRate` zeigt die Stärke der Decks ohne neue Module. Die Warnschwellen markieren eine sehr geringe Angriffsverbesserung oder ein deutliches, durch die Module verstärktes Matchup. Die Fraktionsprüfung zeigt, wie häufig ein Modul bei null bis drei passenden Karten den besten Angriff verbessert. Die Sektorprüfung berücksichtigt die jeweiligen Kampfregeln. Die Belohnungsprüfung zieht Module mit den gleichen Seed-Kanälen wie das Spiel und zählt strukturell wirkungslose Vergaben und Auswahlen. Die Wirkung von Auren auf einzelne Hände sowie der Informationswert von Scanner und Crisis Anchor sind dort nicht enthalten.

## Ergebnisse der Prüfung

Bei 28.800 gespiegelten Kämpfen mit 180 HP lagen die sechs Modulpaare gegen dasselbe Deck ohne Module bei 90,50 bis 97,17 % Siegquote. In den direkten Vergleichen der Build-Paare lagen die Quoten zwischen 45 und 65,17 %. Keine Kombination überschritt zugleich die Warnschwelle und den Abstand zur Basisquote. Bei 500 HP wurde die Prüfung mit 11.520 Kämpfen wiederholt. Die Stärke der Decks selbst beeinflusst die Ergebnisse deutlich.

Die Belohnungssimulation fand bei den getesteten Decks ohne bereits gewählte Module in 19,20 % der automatischen Vergaben keinen unmittelbaren strukturellen Nutzen. In 0,72 % der Auswahlen waren alle drei Angebote so betroffen. Mit bereits vorhandenem Modulpaar stiegen die Werte auf 31,13 % und 2,61 %. Die Ziehung bleibt bewusst unverändert. Im Hegemony-Sektor bringt das Einfluss-Modul gegenüber der vorhandenen Sektor-Aura keinen zusätzlichen Wert.
