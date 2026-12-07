# Klassenquiz – Arbeitsanleitung für Claude

Team-Quiz im Stil von „Jeopardy“ für den Unterricht. Die Lehrkraft moderiert es live auf einem **iPad Pro 12,9"** (Safari, auch als Home-Bildschirm-App) per Beamer vor der Klasse.
Live: https://timrlb.github.io/klassenquiz/ (GitHub Pages, Branch `main`, Ordner `/`). Die App ist **eine einzige HTML-Datei**, läuft offline und speichert alles lokal im Browser. Dazu kommt `sw.js` (Service Worker), damit die gehostete App auch ohne Internet startet.

## Zusammenarbeit

- Antworten auf **Deutsch, in Du-Form, knapp und handyfreundlich**. Kein Nacherzählen der Arbeitsschritte, sondern: was geändert wurde und warum, plus offene Fragen.
- Klare Aufträge direkt umsetzen. Nur bei echten Zielkonflikten oder unklarer Absicht kurz nachfragen (dann mit Empfehlung).
- Design kommt in Feedback-Runden: Vorschläge begründen, Entscheidungen der Lehrkraft übernehmen und hier dokumentieren.
- Nach jeder Änderung: bauen → prüfen → testen → Screenshots ansehen → committen → pushen → Deploy prüfen → die fertige `index.html` als **`Klassenquiz.html`** an die Lehrkraft schicken.
- Neue Regeln, Designentscheidungen und verworfene Ideen hier in die passenden Abschnitte eintragen.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `src/template.html` | HTML-Gerüst mit Platzhaltern `/*__CSS__*/` und `/*__JS__*/` |
| `src/style.css` | gesamtes Design |
| `src/fonts.css` | eingebettete Schriften (generiert von `tools/fonts.py`, nicht von Hand ändern) |
| `src/i18n.js` | alle Texte in de/en/fr/es, Schlüssel alphabetisch |
| `src/app/*.js` | gesamte Logik, nach Themen aufgeteilt (`01-core` … `14-boot`). `build.py` hängt die Dateien in Namensreihenfolge aneinander und legt **eine** Funktion darum: alle Teile teilen sich einen Gültigkeitsbereich, Reihenfolge zählt (z. B. `boot()` zuletzt). Neue Datei = neue Nummer oder Buchstaben-Zusatz (`08b-powerups.js`), damit nichts umnummeriert wird. |
| `src/quizzes/*.json` | Beispielquizze für neue Geräte (Reihenfolge in `tools/build.py`, `DEFAULTS`) |
| `index.html` | **gebaute** App, wird von Pages ausgeliefert. Nie direkt bearbeiten. |
| `src/sw.js` → `sw.js` | Service Worker für den Offline-Start, ebenfalls von `build.py` gebaut (Version = Hash der index.html, Dateiliste aus Template und Manifest). |
| `manifest.webmanifest`, `*.png` | Home-Bildschirm-App und Icons |
| `LICENSE` | MIT für den Code (Entscheidung Dez. 2026, damit Kolleginnen und Schulen die App weiterverwenden dürfen); Schriften unter OFL |
| `tools/` | `build.py`, `i18n.js`, `check_i18n.js`, `fonts.py`, `icons.py` + `icon.svg` |
| `tests/` | Browser-Tests (Playwright) mit echten Prüfungen (`check()` aus `_common.py`), Start mit `tests/run.py` |

## Befehle

```bash
python3 tools/build.py                      # src/ -> index.html
node tools/check_i18n.js                    # alle Schlüssel in allen 4 Sprachen, Platzhalter gleich
node tools/i18n.js set key "de" "en" "fr" "es"   # Text setzen (Plural: zweiter Schlüssel key_1)
node tools/i18n.js del key1 key2            # Texte löschen
python3 tests/run.py                        # alle Tests parallel, eigener Server auf Port 8765
python3 tests/run.py ai_quiz joker_scoring  # nur einzelne Tests
git push origin main                        # Pages baut automatisch
gh api "repos/timrlb/klassenquiz/actions/runs?per_page=1" --jq '.workflow_runs[0] | [.head_sha[0:7], .status, .conclusion]'
```

- Tests brauchen Playwright (Python) und Chrome/Chromium (gefunden werden `/usr/bin/google-chrome`, `/opt/pw-browsers/chromium` oder `KQ_CHROME`). Jeder Test prüft Erwartungen mit `check(errors, 'Beschreibung', bedingung)`; ein Test gilt nur als bestanden, wenn alle Prüfungen halten und die Seite keinen Fehler warf. Neue Funktionen bekommen neue Prüfungen, besonders alles rund um Punkte und gespeicherte Daten (`test_scoring`, `test_joker_*`, `test_powerups`, `test_storage`). Screenshots landen in `shots/` (nicht im Repo) und sollten bei UI-Änderungen angesehen werden, Viewport 1366×1024 = iPad quer.
- `window.__cq` stellt für Tests Interna bereit: `quiz`, `game`, `settings`, `store`, `quizzes`, `games`, `teamScore`, `isComplete`, `startGame`, `flush`, `parseTable`, `ensureJokers`, `jokerCount`, `keyPages` (Seitenbilder des Lehrerschlüssels), `mode`, `puCheck`, `roundsDone`, `valueFor`, `swapCandidates`, `decidedWinner`, `showPuReveal`, `render`.
- **Offline-Start:** `sw.js` holt die Seite immer zuerst aus dem Netz (neue Versionen sofort, ohne Browser-Cache) und nimmt die gespeicherte Kopie, wenn kein Netz da ist oder nach 3 s nichts kommt. Manifest und Icons kommen aus dem Speicher. Der Service Worker fasst IndexedDB/localStorage nie an. Registrierung nur über http(s), nicht bei der Datei „Klassenquiz.html“. `tests/test_offline.py` prüft Offline-Start, Update und hängendes Netz.
- Pages und Safari cachen bis ca. 10 Minuten. Bei geänderten Icons oder Manifest `?v=N` in `src/template.html` und `manifest.webmanifest` hochzählen.
- Commit-Nachrichten auf Englisch.

## Daten (Vorsicht: echte Daten auf den Geräten der Lehrkraft)

- IndexedDB `classroom-quiz`, Store `kv`, Schlüssel `meta`, `quiz:<id>`, `game:<id>`; Ausweichlösung localStorage bzw. nur Arbeitsspeicher. **Namen nie ändern.**
- Änderungen über `markMeta()`, `markQuiz()`, `markGame()` vormerken, `flush()` schreibt.
- `sanitizeQuiz`/`sanitizeGame` müssen **alte Formate weiter lesen** (z. B. `title`/`subtitle`, alte `jokers`-Felder je Quiz). Nichts darf verloren gehen. `tests/test_storage.py` spielt alte Formate, Speichernamen und die localStorage-Ausweichlösung durch; bei jeder Änderung am Datenmodell dort ein Beispiel im alten Format ergänzen.
- meta: `{order, activeId, sound, timer, jokers, allAnswer, powerUps, seed}`
- Quiz: `{id, topic, lang, points[], categories[{id, name, items[{id, q, a, img, aimg, type: 'open'|'mc'|'tf', opts[{t, ok}], tf}]}], updated}`
- Spiel: `{teams[{id, name, adjust}], played{itemId: {alloc{teamId: punkte}, at, rt, jk, turn, all, tb[teamIds], base, sw, sc, xt}}, jokers[itemIds], pu{teamId: art}, puDone, puLast, turbo[teamIds], extra, seen[itemIds], swap{from, to, base, team}, started, turnSet, turn, finishedShown, decidedShown, ended}`. Teamstand = `adjust` + Summe der `alloc` (Turbo steckt schon in `alloc`).
- Power-Up-Felder: `pu` gehaltene, `turbo`/`extra` eingesetzte, noch nicht verbrauchte; `puDone` Runde der letzten Prüfung, `puLast` Runde des letzten vergebenen Power-Ups (bis Dez. 2026 war `puDone` die Zahl der Prüfungen nach je Fragen/5; ein alter Wert schadet nicht, `puLast` fehlt dann = 0); `seen` weggetauschte, offene Fragen; `swap` die eingetauschte Frage bis zur nächsten Antwort. Im gespielten Eintrag: `tb` Teams mit Turbo, `base` gezählter Wert einer eingetauschten Frage, `sw` die weggetauschte Frage, `sc` Team mit Zweiter Chance, `xt` Extrazug.
- Export: `{app: 'classroom-quiz', format: 2, quiz: {topic, lang, points, categories}}`, Dateiname immer „Klassenquiz - <Thema>.json“.
- Neue Beispielquizze: JSON in `src/quizzes`, in `DEFAULTS` eintragen, `SEED_VERSION` in `src/app/04-model.js` erhöhen (bestehende Geräte bekommen fehlende Quizze einmalig, Abgleich über das Thema). Wird das Thema eines Beispielquiz geändert, den alten Titel in `SEED_OLD_TOPICS` eintragen, sonst bekommen alte Geräte es beim nächsten Abgleich doppelt. Vorhandene Quizze auf den Geräten werden nie umbenannt (z. B. „Kommas“ → „Kommata“, Dez. 2026, nur für neue Geräte).

## Sprachen

- **Menü und alle Lehrer-Dialoge immer Deutsch**: `t()` / `tn()`.
- **Spielbildschirm in der Sprache des Quiz** (`quiz.lang`, de/en/fr/es): `tg()` / `tng()`. Elemente mit `data-game` im Template folgen der Spielsprache.
- Alle vier Sprachen immer vollständig pflegen (`check_i18n.js`). Französisch in Sie-Form, Spanisch in Du-Form.
- **Sprachwechsel mitten im Spiel** (`setGameLang`, Seite „Quiz bearbeiten“) gilt sofort: Spielbildschirm, Teamkarten (Standardnamen wie „Team 2“ → „Equipo 2“, eigene Namen bleiben), Power-Up-Badges und die Rückgängig-Leiste werden neu gezeichnet, eine noch sichtbare Meldung verschwindet; Punkte und Spielstand bleiben. Wer Text im DOM zwischenspeichert (z. B. Badge über `dataset.key`), nimmt `gameLang()` in den Schlüssel (Fehler Dez. 2026: Badges blieben in der alten Sprache). `tests/test_game_language.py` prüft das.

## Spielregeln und Entscheidungen

- **Startbildschirm:** Kategorien lesbar, Felder ausgegraut; „Spiel starten“ (Pill-Button mit weißem Dreieck) lost per Roulette „Wer beginnt?“ aus. „Spiel zurücksetzen“ im Menü führt dorthin zurück.
- **„Wer ist dran?“** ist immer an (nicht abschaltbar); nach jeder Frage ist das nächste Team dran.
- **Teams:** 1–6, Farben fest nach Position: Koralle, Himmelblau, Grün, Orange, Türkis, Violett (`TEAM_COLORS`). Keine freie Farbwahl, kein Farbpunkt vor den Namen, Namenslänge begrenzt.
- **Punktwertung muss fehlerfrei sein:** 5 s „Rückgängig“, spätere Korrektur über das Feld, Teil- und Minuspunkte über freie Verteilung, Gesamtstand direkt änderbar.
- **Gespielte Felder** zeigen die Farbe des Teams, das gepunktet hat. Bei geteilten Punkten diagonale Streifen, Fläche anteilig zu den Punkten (mindestens 4 %, damit kleine Anteile sichtbar bleiben); Minuspunkte färben nicht.
- **Spielende:** Meldung, sobald ein Team uneinholbar ist; Siegerehrung mit Podest (bessere Plätze eher links) und Highlights. Beenden jederzeit über den Pokal.
- **Joker** (Menüseite „Spielmodus & Joker“, ein Schalter für alle Quizze, Standard an):
  - immer ×2, Anzahl `round(Fragen / 6)`, höchstens 10 (25 → 4, 30 → 5);
  - eher auf niedrigen Punktwerten (Gewicht je Zeile (Zeilen − Index)^1,5; Joker auf dem höchsten Wert nur in ca. 20 % der Spiele);
  - höchstens 2 je Zeile und je Spalte;
  - vor der ersten Antwort wird voll verteilt. Im laufenden Spiel kommen Joker nur bei Einschalten oder Brettänderung dazu, und nur anteilig zu den offenen Feldern (25 von 30 gespielt → 1; 10 Fragen, 8 gespielt → 2 × 2/10 = 0,4 → 0). Kommt keiner dazu, sagt die Meldung das („zu wenige Fragen offen, ab dem nächsten Spiel dabei“). Neuladen fügt nie welche hinzu;
  - Ausschalten entfernt offene Joker; gespielte behalten ihre Punkte. Aus und gleich wieder an (ohne Neuladen, ohne Zurücksetzen) bringt dieselben offenen Joker zurück (`parkedJokers`, nicht gespeichert).
- **Spielmodus** (Entscheidung Dez. 2026: Menüseite + Startbildschirm, für alle Quizze): Die Lehrkräfte der Schule sollen die App ohne Erklärung bedienen können, deshalb nichts Verstecktes. Menüzeile „Spielmodus & Joker“ zeigt den Stand („Ein Team · Joker an · Power-Ups an“) und öffnet eine Seite mit zwei Auswahlkarten mit Erklärtext: „Ein Team ist dran“ (Standard) und „Alle Teams antworten“, darunter Joker & Power-Ups. Die Startkarte nennt den Modus („2 Teams · 30 Fragen · Alle Teams antworten“) und hat neben „Teams anpassen“ den Link „Spielmodus“. Verworfen: eigener Schalter „Alle antworten“ im Hauptmenü (zu versteckt, unerklärt), Abfrage bei jedem Spielstart (ein Tippen mehr pro Spiel).
- **„Alle Teams antworten“** (`allAnswer`, Standard aus): Alle Teams schreiben ihre Antwort auf. Auf der Antwortseite tippt die Lehrkraft alle richtigen Teams an (Umschalter mit Haken, 2–3 Spalten) und bestätigt mit „Punkte vergeben“. Jedes richtige Team bekommt den vollen Wert, Joker ×2 für alle. Die Reihenfolge beim Aussuchen der Fragen bleibt. Der Eintrag bekommt `all: true`; Highlights „Punkteklau“ und „Blitzantwort“ zählen solche Fragen nicht, „Siegesserie“ nur bei eindeutigem Spitzenreiter. Korrektur über das Feld startet mit den vorher gewählten Teams.
- **Aufhol-Power-Ups** (Entscheidungen der Lehrkraft Dez. 2026; Konzept: Claude Doc „Aufhol-Power-Ups – Konzept“):
  - **Ein Schalter** auf „Spielmodus & Joker“, Standard an, für alle Quizze. Die vier Arten stehen darunter nur als Erklärliste („so einfach wie möglich für andere Lehrkräfte“). Verworfen: einzelne Schalter je Power-Up.
  - **Vergabe nach Runden** (Tim, Dez. 2026, ersetzt „alle Fragen / 5“): Geprüft wird am Ende einer Runde (jedes Team war einmal dran, gezählt in Antwortreihenfolge über `turn` und `at`, `roundsDone()`; Extrazüge, von Hand gesetzte Züge und später hinzugefügte Teams bringen die Zählung nicht durcheinander). Bei 2–3 Teams frühestens 2 Runden nach Spielbeginn bzw. nach dem letzten vergebenen Power-Up (4 bzw. 6 Züge), bei 4–6 Teams jede Runde. Liegen die Teams zu nah beieinander, wird die nächste Runde geprüft, usw. („frühestens alle 2 Runden, nicht starr alle x Runden“). Bei 1 Team nie. Nur solange noch mindestens 2 × Teams Fragen offen sind. Rückstand zur Spitze in Ø-Fragewerten: unter 1 nichts, ab 1 leicht (Frage tauschen, Zweite Chance), ab 2,5 stark (Turbo ×2, Extrazug). Geprüft wird vom letzten Team aufwärts; hat es schon eins, kommt das nächste dran, sofern es weit genug zurückliegt. Höchstens eins pro Prüfung und eins pro Team (gehalten oder eingesetzt). Bei „Alle Teams antworten“ nur Tauschen und Turbo. Beim Einschalten mitten im Spiel zählt erst das nächste Rundenende.
  - **Fair nach Zügen** (Tim, Dez. 2026: „manchmal ist ein Team nur hinten, weil alle anderen schon zweimal dran waren“): Bei „Ein Team ist dran“ wird jeder Zug, den ein Team weniger hatte als der Spitzenreiter (`turn` im gespielten Eintrag, `turnsTaken()`), mit einem Ø-Fragewert vom Rückstand abgezogen. Wer mehr Züge hatte, bekommt keinen Zuschlag; der Spitzenreiter nach Punkten bekommt nie eins.
  - **Abwechslung** (Tim: „bisher nur Rakete und Tauschen“): Innerhalb der Stufe ist eine Art, die in diesem Spiel schon vergeben wurde (gehalten, eingesetzt oder benutzt, abgeleitet aus `pu`, `turbo`, `extra`, `tb`/`sw`/`sc`/`xt`), 5-mal seltener (`puPick`: Gewicht 1 / (1 + 4 × Anzahl)). Kein neues Speicherfeld.
  - Neues Power-Up erscheint erst mit seinem großen Auftritt („Team 1 holt auf!“), nach einer Führungsmeldung; Rückgängig bricht ihn ab.
  - **Turbo ×2**: vor dem Aussuchen auf dem Brett einsetzen (eigener Zug; bei „Alle antworten“ jedes Team). Die nächste Frage zählt für das Team doppelt. **Landet es auf einem Joker, bleibt der Turbo für später** (kein ×4; Joker heimlich zu verschieben würde das Lösungsblatt verfälschen).
  - **Extrazug**: vor dem Aussuchen einsetzen, danach ist das Team gleich noch einmal dran (`xt`).
  - **Zweite Chance**: Knopf auf der Fragekarte, solange die Frage zu sehen ist (vor „Antwort zeigen“); Countdown startet neu. Nicht bei Wahr/Falsch und Multiple Choice mit 2 Optionen.
  - **Frage tauschen**: Knopf auf der Fragekarte. Zugelost wird eine offene Frage derselben Zeile, sonst der nächst niedrigeren, sonst der nächst höheren; nie ein Joker, schon gesehene und leere Fragen nur als letzte Wahl. Die neue Frage **zählt den Wert der gewählten** (z. B. nur noch 500er offen: zählt 200). Die erste Frage **bleibt offen** und ist als „schon gesehen“ markiert (Lerneffekt: alle Fragen sollen drankommen). Keine Joker-Frage tauschen.
  - Antippen des Badges erklärt das Power-Up und bietet „Jetzt einsetzen“ nur im passenden Moment, sonst den Grund. Eingesetzte Turbo/Extrazug lassen sich bis zur Wirkung „Zurücknehmen“.
  - Rückgängig stellt alle Power-Up-Felder wieder her; Korrektur über das Feld behält `tb` (Turbo-Team bekommt weiter doppelt). „Uneinholbar“ rechnet einen gehaltenen oder eingesetzten Turbo der Verfolger mit ein. Ausschalten blendet gehaltene nur aus.
  - Abgeraten/verworfen: Angriffe auf andere Teams (½×, Punkteklau, Schutzschild), Wetten mit Minuspunkten, versteckte Pechfelder, 50:50.
- **Countdown** Standard 30 s (`TIMER_DEFAULT`), Töne Standard an, **keine Hintergrundmusik**. Einstellung als eigene Seite in der Seitenleiste (Auswahlliste wie „Spielmodus“), nicht als Pop-up über dem Brett (Wunsch der Lehrkraft Dez. 2026: alle Einstellungen links). Pop-ups nur für Rückfragen, Team-Aktionen und Power-Ups. Der Lehrerschlüssel bleibt ein großes Fenster (braucht Platz für alle Lösungen, Drucken, Handy). iOS: Web Audio mit `navigator.audioSession = 'playback'`, Freischaltung bei Berührung.
- **Lautstärke der Töne** (Dez. 2026, Tim: „viel leiser als andere Sounds im System“): Die Töne lagen 15–30 dB unter Videos/Apps (Master 0,55, kleine Einzelpegel, viel Bass, den iPad und Beamer nicht wiedergeben). Jetzt Pegel je Ton in `LEVEL` (`05-sound.js`), gemessen wie bei Streamingdiensten (Momentan-LUFS) über „kleine Lautsprecher“ (unter 200 Hz weg): große Momente ca. −14, Punkte −15, normale Rückmeldungen −16 bis −20, Ticken/Roulette leiser; Kick und Bass sparsam; Begrenzer (DynamicsCompressor, −3 dB) gegen Übersteuern, wenn Töne zusammenfallen. `tests/test_sound.py` misst jeden Ton offline (Lautheit im Bereich, keine Übersteuerung); neuer Ton = neuer `LEVEL`-Eintrag.
- **Neues Quiz mit KI** (in „Meine Quizze“): Formular mit Thema und Klasse (Pflicht), Spielsprache, Kategorien (Standard 6), Punktwerten (Standard 100–500), Fragetypen und Hinweisen. Daraus entsteht ein deutscher KI-Auftrag; die Antworttabelle (Markdown, TSV, CSV oder HTML-Tabelle) wird eingefügt und ergibt **immer ein neues Quiz**. Entwurf in localStorage `klassenquiz-ai-draft`. CSV-Dateien über „Datei öffnen“ werden ebenfalls direkt ein neues Quiz.
- **Lehrerschlüssel** am Bildschirm und zum Drucken (sparsam mit Druckerfarbe, keine gefüllten Flächen); Überschrift „Lösung“, nicht „Musterantwort“. „Aufs Handy schicken“ erzeugt dieselbe Papier-Ansicht als HTML-Datei ohne Skripte („Klassenquiz - Lösung - <Thema>.html“, iPad: Teilen-Menü/AirDrop, sonst Download), damit die Lehrkraft bei gespiegeltem Bildschirm die Lösungen auf dem Handy hat. Verworfen: Lehreransicht im zweiten Fenster oder per Server (Hardware-abhängig bzw. nicht offline/privat).
- **Drucken in der Home-Bildschirm-App** (Dez. 2026): iOS ignoriert dort `window.print()` (auch in Frames), der Knopf tat nichts. In diesem Fall (`printBlocked()`: iOS und `navigator.standalone`/`display-mode: standalone`) macht „Drucken“ ein A4-PDF aus dem Papier-Layout und öffnet das Teilen-Menü („Drucken“, „In Dateien sichern“); Hinweis per Toast. Das PDF besteht aus Seitenbildern (240 dpi, verlustfrei per `CompressionStream`, sonst JPEG): Der Schlüssel wird mit den Druckregeln in einem versteckten Shadow Root gesetzt und Zeichen für Zeichen an die vom Browser berechnete Stelle gemalt, deshalb stimmen Umbrüche, Schriften, Sonderzeichen (H₂O, π, Emoji) und Seitenumbrüche mit dem Browserdruck überein. Es entsteht beim Öffnen des Schlüssels, weil iOS das Teilen-Menü nur direkt nach einem Tippen erlaubt; ist es beim Tippen noch nicht fertig, kommt „wird vorbereitet“ und notfalls „noch einmal tippen“. Safari-Tab und Computer drucken wie bisher. `tests/test_print.py` prüft das PDF selbst. Verworfen: Text-PDF mit Standardschrift (kein H₂O/π/Emoji), Bild per SVG-foreignObject (Safari sperrt das Canvas), Seite in Safari öffnen (Safari hat eigene Daten, die App kann keine Adresse an Safari übergeben).
- **Dateien aus dem iOS-Teilen-Menü direkt an die App schicken** (Web Share Target) geht nicht: Safari/iOS unterstützt `share_target` für Web-Apps nicht (Stand Dez. 2026, nur Chrome/Android). Weg: „In Dateien sichern“, dann in der App „Datei öffnen“.
- **Meine Quizze:** Spielsprache als kleine Flaggen-Ecke oben links (`CORNER_FLAGS`).

## Design

- Moderner, hochwertiger **Game-App-Look, überall einheitlich**.
- **Indigo** für Struktur (`--g1 #2a2672`, `--g2 #3730a3`, `--g3 #4f46e5`, Verlauf `--brand`); **Gold** (`--gold`, `--goldl`, `--goldd`) **nur für Belohnungen** (Joker, Führung, Sieg). **Power-Ups** haben eigene Farben, nie Gold: der Menüschalter Pink → Violett (`--pug`), jedes Power-Up seine eigene (Klasse `pk-<art>`: Tauschen Violett, Zweite Chance Pink, Turbo Orange-Rot, Extrazug Cyan-Blau; Variablen `--k1/--k2` fürs Emblem, `--kp1/--kp2` für Flächen mit weißer Schrift ≥ 4,5 : 1).
- **Schriften eingebettet** als WOFF2, keine Systemschrift: „KQ Text“ = Inter 400/700/800/900 für alle Texte (Zwischenwerte wie 650 oder 850 nehmen die nächst fettere Stufe; 600 ist bewusst weggelassen, spart 30 KB), „KQ Num“ = Montserrat Black nur für Ziffern, ohne Tabellenziffern (schlanke 1). Neu erzeugen mit `tools/fonts.py` (braucht fontTools, brotli und die Systemschriften Inter/Montserrat).
- **Kontrast:** Texte mindestens 4,5 : 1 (WCAG AA), Symbole mindestens 3 : 1. Grauer Text immer `--muted` (#646883), keine helleren Grautöne für Text. Ausnahme: absichtlich ausgegraute, inaktive Elemente (z. B. Felder vor Spielbeginn).
- **CSS-Ordnung:** wiederkehrende Farben als Variablen in `:root` (`--g1…--g3`, `--ok/--okm/--okd`, `--goldt`, `--tint`, `--surface`, `--surface2`, …), Seitenebenen als `--z-*` (Overlay 10 bis Undo-Leiste 95); kleine z-index-Werte (2, 3) nur innerhalb einer Komponente. `!important` nur für `.hidden`/`.vh` und Druck. CSS-Umbauten ohne gewollte Änderung mit `tests/style_snapshot.py` vorher/nachher vergleichen.
- **Knöpfe nebeneinander** sind gleich groß; der Hauptknopf unterscheidet sich nur durch die Farbe (z. B. Siegerehrung: „Zurück zum Spielbrett“ und „Neues Spiel“).
- **Symbole:** Linien-Icons in `ICONS` (24er-Raster, Strich 2, runde Enden). Gefüllt sind nur das Start-Dreieck, der goldene Joker-Stern (der Menü-Stern hat dieselbe Form) und die Power-Up-Embleme (`PU_GLYPH`: Rakete, Neustart-Pfeil mit Play, Herz mit Plus, Tauschpfeile; weiß auf glänzender Münze, `puEmblem()`).
- **Menü:** Zeilen mit Indigo-Icon-Kachel. Jede Zeile, die etwas öffnet, hat einen Pfeil; Zeilen mit Schalter haben keinen. Überschriften einheitlich (`.msec-title` / `.sublabel`). Auf der Seite „Spielmodus & Joker“ stehen oben die Modi als Auswahlkarten (Radio, Erklärtext, „Standard“-Etikett), darunter erscheint jedes Joker-/Power-Up-Element in seiner Spielfarbe (Joker gold), eine kompakte Zeile mit Schalter.
- **Spielbrett (Entscheidung Dez. 2026, Variante A):** „KLASSENQUIZ“ bleibt groß, das Quizthema steht darunter in normaler Schreibung, dunkel (`--ink2`), ohne Sperrung. Kategorien groß (bis 28 px, Zeile bis 132 px hoch), weil die Teams nach Kategorie wählen; Punktzahlen höchstens 50 px; Teamnamen 15–22 px. Verworfen: Thema als große Überschrift mit kleinem App-Namen darüber (Variante B).
- **Zielgerät** iPad Pro 12,9" quer (1366×1024); schmale Breiten (≤ 640 px) mitprüfen.
- **„Animationen reduzieren“ (`prefers-reduced-motion`) wird bewusst nicht beachtet**: Alle Animationen laufen immer voll, Spieleffekte (Power-Ups, Joker-Auftritt, Siegerehrung, Konfetti, fliegende Punkte, Brett, Roulette) genauso wie Menü, Seitenleiste und Dialoge (Entscheidungen Tim Dez. 2026: Schul-PCs haben die Einstellung oft an, die Klasse soll die Show sehen; seine eigene Ansicht war nur ein stehender Kreis mit Balken; danach „auch Menü und Dialoge“). Keine `prefers-reduced-motion`-Regeln einbauen. Verworfen: stehende Ersatzversion, sanfte Version. `tests/test_powerups.py` prüft das mit eingeschalteter Einstellung.
- **Hover-Effekte nur in `@media(hover:hover)`**: iPad-Safari lässt `:hover` nach dem Antippen am Element unter dem Finger hängen (z. B. graue Menüzeile nach dem Seitenwechsel). `tests/test_menu.py` prüft das mit Touch-Emulation.
- **Power-Ups (Feedback der Lehrkraft Dez. 2026: spannender, eigene Farben, eigene Animation wie beim Joker, viel kürzere Texte in Beamer-Größe):**
  - Badge: Emblem-Münze + Kurzname als Pille über der rechten oberen Ecke der Teamkarte (Scorebar bekommt dann `has-pu` mit mehr Abstand nach oben), bei vielen Teams und schmalen Bildschirmen (≤ 640 px) nur die Münze; eingesetzt pulsiert sie und zeigt „· aktiv“.
  - Großer Auftritt (`showPuReveal`, Ebene `--z-pu`) beim Bekommen („Team 1 holt auf!“) und beim Einsetzen, als Vollbild-Szene in der Farbe des Power-Ups, **keine Karte und keine Münze** (Tim, Dez. 2026: „zu schnell, nur eine lila Karte, die aufploppt“, dann „nur ein großer Button, die Rakete soll ohne Button ins Bild sausen“). Ablauf: Das Symbol selbst (`PU_PARTS`, weiß mit Leuchten) macht die Show und kommt bei 1,4 s mit Lichtblitz zur Ruhe (`PUR_FORM`), Name und Wirkung bleiben dann 3 s (Bekommen) bzw. 2,4 s (Einsetzen) stehen, ohne Zeitbalken (wirkte wie Warten). Danach fliegt das Symbol in 1,2 s auf einer Kurve mit Leuchtspur dorthin, wo es wirkt: zum Badge der Teamkarte (Bekommen, Turbo, Extrazug; das Badge wartet unsichtbar, `incoming`, die Karte leuchtet bei der Landung auf) bzw. zur eingetauschten Frage, die sich dann von dort öffnet; die Zweite Chance löst sich über der Fragekarte auf. Antippen startet sofort den Flug, zweites Antippen oder Escape beendet; Rückgängig bricht ab (`cancelPuReveal`).
  - Animation je Art, Klang (`pu_<art>`) im selben Takt: Tauschen – beide Pfeile fliegen von links und rechts herein, kreisen umeinander (Wischspuren) und rasten zum Emblem ein; Turbo – Rakete rast mit Speed-Streifen von links unten herein, rüttelt, schwebt mit flackernder Flamme; Extrazug – der Kreispfeil zeichnet sich drehend, das Play-Zeichen springt hinein, Ringwellen; Zweite Chance – eine Herzlinie läuft durchs Bild, das Herz schlägt zweimal mit, Herzen steigen auf.
  - Läuft auch bei „Animationen reduzieren“ voll (siehe Design). `tests/test_powerups.py` prüft Lesezeit, Flug, Landung und diesen Fall.
  - Badge-Fenster: großes Emblem, Name 30–40 px, Wirkung in einem Satz (22–28 px), darunter wann man es einsetzt oder warum gerade nicht (18 px).
  - Weggetauschte Fragen: violetter Rand und Augen-Münze oben rechts im Feld. Fragekarte: Turbo-Hinweis als Pille neben dem Joker-Hinweis, Tauschen/Zweite Chance als Knopf mit Emblem links neben „Antwort zeigen“.
- **App-Icon:** `tools/icon.svg` (kein „K“ wie bei Kahoot, keine Sternchen in den Ecken), PNGs mit `tools/icons.py`.

## Offene Themen

- **App-Name** noch offen, vorerst „Klassenquiz“ (eine Konstante `APP_NAME` plus Manifest). Wunsch: griffig, ohne Übersetzung in jede Sprache. Verworfen: Qlasse (klingt im Satz merkwürdig), Qlash (Esport-Marke), Quizlieb (zu niedlich), Kletti/Qlettgau (Klett-Assoziation). Diskutiert: Quizzly (US-Marke existiert; Idee: Grizzly als Maskottchen).
