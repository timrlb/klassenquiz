# Sprachen

Teil der Arbeitsanleitung (Kern: `CLAUDE.md`). Vor neuen oder geänderten Texten in `src/i18n.js` und vor Arbeit am Sprachwechsel lesen.

- **Menü und alle Lehrer-Dialoge immer Deutsch**: `t()` / `tn()`.
- **Spielbildschirm in der Sprache des Quiz** (`quiz.lang`, de/en/fr/es): `tg()` / `tng()`. Elemente mit `data-game` im Template folgen der Spielsprache.
- **Spieltexte** (alles, was per `tg()`/`tng()`/`tr(sprache, …)`, `PU`-Tabelle oder `data-game` erscheint) immer in allen vier Sprachen vollständig pflegen. Französisch in Sie-Form, Spanisch in Du-Form.
- **Menütexte** (nur über `t()`/`tn()` oder Template außerhalb von `data-game`) **nur auf Deutsch** (Tim, Dez. 2026: „Beim Menü muss nur noch Deutsch gepflegt werden“; vorher 188 Menütexte unnötig in vier Sprachen). Wird ein Menütext später auch im Spiel gebraucht, bekommt er alle vier Sprachen. `check_i18n.js` teilt die Schlüssel danach ein, meldet fehlende Spieltexte und Übersetzungen reiner Menütexte als Fehler. Schlüssel, die im Code nur über eine Variable gewählt werden, stehen dort in einer Liste (Spiel bzw. Menü) und müssen bei neuen Fällen ergänzt werden.
- **Sprachwechsel mitten im Spiel** (`setGameLang`, Seite „Quiz bearbeiten“) gilt sofort: Spielbildschirm, Teamkarten (Standardnamen wie „Team 2“ → „Equipo 2“, eigene Namen bleiben), Power-Up-Badges und die Rückgängig-Leiste werden neu gezeichnet, eine noch sichtbare Meldung verschwindet; Punkte und Spielstand bleiben. Wer Text im DOM zwischenspeichert (z. B. Badge über `dataset.key`), nimmt `gameLang()` in den Schlüssel (Fehler Dez. 2026: Badges blieben in der alten Sprache). `tests/test_game_language.py` prüft das.
