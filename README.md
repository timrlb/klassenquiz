# Klassenquiz

Ein Team-Quiz im Stil von „Jeopardy“ für den Unterricht, gemacht für die Live-Moderation auf dem iPad oder am Beamer. Die ganze App ist eine einzige Datei (`index.html`) und läuft ohne Installation und ohne Server im Browser.

**Spielen:** https://timrlb.github.io/klassenquiz/

## Funktionen

- **Modernes Spielbrett** im Stil einer Game-App: Indigo als ruhige Grundfarbe, Gold nur für Belohnungen (Joker, Führung, Sieg), klar unterscheidbare Teamfarben
- **Karteikarte zum Umdrehen:** Frage vorne, Antwort und Punktevergabe auf der Rückseite
- **Fragetypen:** offen, Multiple Choice (2–4 Antworten) und Wahr/Falsch, jeweils mit optionalem Bild zur Frage und zur Antwort
- **Startbildschirm:** Vor Spielbeginn sind die Kategorien lesbar und die Felder ausgegraut; „Spiel starten“ lost per Leucht-Animation („Wer beginnt?“) das Startteam aus. „Spiel zurücksetzen“ im Menü führt wieder dorthin
- **„Wer ist dran?“:** Das aktive Team leuchtet in seiner Farbe; danach ist automatisch das nächste Team dran
- **Bepunktung:** großer Knopf für das aktive Team, andere Teams, keine Punkte, Aufteilen oder freie Verteilung (auch Teil- und Minuspunkte); 5 Sekunden lang „Rückgängig“, später über das Feld korrigierbar
- **Versteckte Joker** (×2, zentral ein- und ausschaltbar): Anzahl passend zur Zahl der Fragen, eher auf niedrigen Punktwerten, mit eigener Joker-Karte
- **Optionaler Countdown** als dezente Linie auf der Fragekarte
- **Spielende:** Meldung, sobald ein Team nicht mehr einzuholen ist (Weiterspielen oder Siegerehrung); über den Pokal lässt sich das Spiel jederzeit beenden
- **Siegerehrung** mit Podest und wechselnden Highlights (z. B. Blitzantwort, Siegesserie, Joker-Glück, Punkteklau, Aufholjagd)
- **Animationen und Sounds:** fliegende Punkte, umdrehende Felder, Führungswechsel, Podest mit Trommelwirbel (abschaltbar, respektiert „Bewegung reduzieren“; auf iPad und iPhone auch im Stumm-Modus hörbar)
- **1–6 Teams** mit fest zugeordneten, gut unterscheidbaren Farben (Koralle, Himmelblau, Grün, Orange, Türkis, Violett)
- **Frei einstellbar:** Thema, 1–8 Kategorien, 1–8 Punktwerte; Zeichenzähler und Warnung bei zu langen Kategorienamen
- **Mehrere Quizze** mit jeweils eigenem Spielstand, Export/Import als Datei
- **Neues Quiz mit KI:** Eckdaten eingeben, fertigen Auftrag in ChatGPT, Claude o. Ä. einfügen, Antwort-Tabelle zurückkopieren; Tabellen aus Excel, Numbers oder Google Tabellen funktionieren ebenso
- **Lehrerschlüssel** mit Druck-/PDF-Ansicht
- **Spielsprache pro Quiz:** Spielbrett, Fragekarte und Siegerehrung auf Deutsch, Englisch, Französisch oder Spanisch; das Menü bleibt immer auf Deutsch
- **Startet mit fünf Beispielquizzen** (Grammatik Deutsch 6, Englisch 7, Französisch 8, Spanisch 9 sowie Short Stories Englisch K2), auf Deutsch und mit 30-Sekunden-Countdown

## Schrift

Texte verwenden **Inter** (© The Inter Project Authors), die großen Zahlen **Montserrat Black** (© The Montserrat Project Authors), beide unter der SIL Open Font License 1.1. Die Schriften sind als Ausschnitt in die Datei eingebettet. Dadurch sehen Texte, Zeilenumbrüche und Zahlen auf allen Geräten gleich aus, auch offline.

## Datenschutz und Speicherung

Alle Quizze und Spielstände werden **nur lokal im Browser des jeweiligen Geräts** gespeichert. Es werden keine Daten an einen Server übertragen. Browser können lokal gespeicherte Daten unter Umständen löschen, z. B. wenn eine Seite lange nicht geöffnet wurde. Wichtige Quizze daher regelmäßig über **☰ → Meine Quizze → Pfeil-Symbol** als Datei sichern.

## Tipp fürs iPad

In Safari öffnen und **Teilen → Zum Home-Bildschirm** wählen. Das Quiz startet dann wie eine App im Vollbild ohne Browserleiste. Nach dem ersten Öffnen mit Internet startet es auch ohne Netz, etwa bei schlechtem Schul-WLAN.

## Weiterentwickeln

Der Quellcode liegt in `src/`, gebaut wird die `index.html` mit `python3 tools/build.py`. Aufbau, Regeln, Designentscheidungen und Testablauf stehen in der [CLAUDE.md](CLAUDE.md).

## Lizenz

Der Code der App steht unter der [MIT-Lizenz](LICENSE): Kolleginnen, Kollegen und Schulen dürfen ihn frei verwenden, verändern und weitergeben, solange der Lizenzhinweis erhalten bleibt. Für die eingebetteten Schriften gilt die SIL Open Font License 1.1 (siehe „Schrift“).
