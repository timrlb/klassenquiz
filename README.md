# Klassenquiz

Ein Team-Quiz im Stil von „Jeopardy“ für den Unterricht, gemacht für die Live-Moderation auf dem iPad oder am Beamer. Die ganze App ist eine einzige Datei (`index.html`) und läuft ohne Installation und ohne Server im Browser.

**Spielen:** https://timrlb.github.io/klassenquiz/ (sobald GitHub Pages aktiviert ist, siehe unten)

## Funktionen

- **Modernes Spielbrett** im Stil einer Game-App: runde Schrift, Farbverlauf über die Kategorien, weiche Tiefe
- **Karteikarte zum Umdrehen:** Frage vorne, Antwort und Punktevergabe auf der Rückseite
- **Fragetypen:** offen, Multiple Choice (2–4 Antworten) und Wahr/Falsch, jeweils mit optionalem Bild zur Frage und zur Antwort
- **„Wer ist dran?“:** Das aktive Team leuchtet und bekommt den großen Punkte-Knopf; danach ist automatisch das nächste Team dran
- **Bepunktung:** großer Knopf für das aktive Team, andere Teams, keine Punkte, Aufteilen oder freie Verteilung (auch Teil- und Minuspunkte); Vergaben lassen sich korrigieren
- **Versteckte Joker** (Anzahl und ×2/×3 einstellbar) mit eigener Joker-Karte
- **Optionaler Countdown** als dezente Linie auf der Fragekarte
- **Animationen und Sounds:** fliegende Punkte, umdrehende Felder, Führungswechsel, Podest mit Trommelwirbel (abschaltbar, respektiert „Bewegung reduzieren“)
- **1–8 Teams** mit eigener Farbe
- **Frei einstellbar:** Thema, 1–8 Kategorien, 1–8 Punktwerte; Zeichenzähler und Warnung bei zu langen Kategorienamen
- **Mehrere Quizze** mit jeweils eigenem Spielstand, Export/Import als Datei
- **Fragen aus Tabelle oder KI einfügen** (Excel, Numbers, Word, Google Tabellen), inklusive fertigem KI-Auftrag für gemischte Fragetypen
- **Lehrerschlüssel** mit Druck-/PDF-Ansicht
- **Oberfläche und Titel** auf Deutsch, Englisch, Französisch und Spanisch

## Datenschutz und Speicherung

Alle Quizze und Spielstände werden **nur lokal im Browser des jeweiligen Geräts** gespeichert. Es werden keine Daten an einen Server übertragen. Browser können lokal gespeicherte Daten unter Umständen löschen, z. B. wenn eine Seite lange nicht geöffnet wurde. Wichtige Quizze daher regelmäßig über **☰ → Meine Quizze → Pfeil-Symbol** als Datei sichern.

## Tipp fürs iPad

In Safari öffnen und **Teilen → Zum Home-Bildschirm** wählen. Das Quiz startet dann wie eine App im Vollbild ohne Browserleiste.

## GitHub Pages aktivieren

Im Repository unter **Settings → Pages** bei „Build and deployment“ die Quelle **Deploy from a branch**, Branch **main** und Ordner **/ (root)** wählen und speichern. Nach ein bis zwei Minuten ist das Quiz unter der oben genannten Adresse erreichbar.
