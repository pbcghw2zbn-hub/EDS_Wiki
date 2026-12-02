Diese Seite ist eine Kopiervorlage. Für einen neuen Artikel sind **zwei Schritte** nötig.

## 1. Markdown-Datei anlegen

Lege eine neue Datei im Ordner der Kategorie an, z. B.:

```text
public/content/artikel/schulalltag/vertretungsplan.md
```

Der Dateiname (ohne `.md`) ist gleichzeitig die Adresse: `/wiki/schulalltag/vertretungsplan`. Nur Kleinbuchstaben, Zahlen und Bindestriche verwenden – keine Umlaute oder Leerzeichen.

Inhalt zum Kopieren:

```markdown
Ein bis zwei Sätze: Worum geht es und für wen ist das wichtig?

## Das Wichtigste in Kürze

- Punkt 1
- Punkt 2

## Ablauf

1. Erster Schritt
2. Zweiter Schritt

> [!TIPP]
> Ein hilfreicher Hinweis.

## Ansprechperson

Rolle, z. B. „Stundenplanung“ – Kontakt über Teams.
```

> [!HINWEIS]
> Den Titel **nicht** als `# Überschrift` in die Datei schreiben – er kommt aus `wiki.json`. Beginne mit `##` für Abschnitte.

## 2. Artikel in wiki.json eintragen

Öffne `public/content/wiki.json` und ergänze den Artikel in der passenden Kategorie:

```json
{
  "id": "vertretungsplan",
  "title": "Vertretungsplan",
  "description": "Wo der Vertretungsplan steht und wie er aktualisiert wird.",
  "tags": ["Vertretung", "Stundenplan"],
  "updated": "2026-12-02"
}
```

Soll der Artikel eine **Unterseite** eines anderen Artikels sein, trage ihn dort unter `"children": [ … ]` ein – so wie die Seite [Markdown-Beispiele](markdown-beispiele.md) unter dieser Vorlage.

## 3. Prüfen und hochladen

Vor dem Hochladen kannst du lokal prüfen, ob alles zusammenpasst:

```bash
npm run check
```

Danach die Änderungen auf GitHub hochladen – Netlify veröffentlicht sie automatisch nach etwa einer Minute.
