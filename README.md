# Schul-Wiki

Ein schlankes, lesbares Wiki für die Schule – als Ersatz für das bisherige OneNote-Wiki.
Reines HTML, CSS und JavaScript, Inhalte in Markdown. Kein Framework, keine Datenbank, kein Build-Schritt.

> **Beispielversion:** Alle Inhalte sind fiktiv. Echte schulinterne Inhalte erst einpflegen,
> wenn der Microsoft-365-Login serverseitig eingerichtet ist (siehe [docs/ZUGANGSSCHUTZ.md](docs/ZUGANGSSCHUTZ.md))
> **und das GitHub-Repository privat ist**.

## Funktionen

- Seitenleiste mit aufklappbaren Kategorien und Unterseiten
- Volltextsuche über alle Artikel (Strg/⌘ + K oder `/`), mit Trefferhervorhebung
- Light Mode / Dark Mode (folgt beim ersten Besuch dem System)
- Breadcrumbs, automatisches Inhaltsverzeichnis mit Hervorhebung des aktuellen Abschnitts
- Tabellen, Bilder mit Bildunterschrift, Codeblöcke mit Kopieren-Knopf, Hinweisboxen
- Startseite mit Suche, Kategorien, „Häufig besucht“ und „Zuletzt angesehen“
- Passwortschutz: Inhalte werden beim Veröffentlichen verschlüsselt, Anmeldeseite mit Schul-Logo
- 404-Seite für unbekannte Adressen und nicht vorhandene Artikel
- Responsive für PC, Tablet, Smartphone; druckfreundlich
- **Bearbeitungsmodus** unter `/bearbeiten/`: Artikel im Browser schreiben, mit Vorschau, Bild-Upload, neuen Artikeln und Kategorien. Speichert direkt in GitHub (siehe [docs/BEARBEITUNGSMODUS.md](docs/BEARBEITUNGSMODUS.md))
- Alle Bibliotheken lokal (kein CDN, keine Google Fonts, kein Tracking)

## Projektstruktur

```
schul-wiki/
├── .github/workflows/pages.yml  Automatische Veröffentlichung auf GitHub Pages
├── netlify.toml              Netlify-Einstellungen (Ordner, Weiterleitungen, Sicherheits-Header)
├── package.json              Befehle: npm run dev / npm run check
├── docs/
│   ├── BEARBEITUNGSMODUS.md  Anleitung zum Bearbeiten im Browser
│   └── ZUGANGSSCHUTZ.md      Plan für den Microsoft-365-Login
├── scripts/
│   ├── build-pages.mjs       Baut die Version für GitHub Pages
│   ├── dev-server.mjs        Lokaler Testserver
│   └── check-content.mjs     Prüft wiki.json und Artikel (läuft auch bei jedem Deploy)
└── public/                   ← nur dieser Ordner wird veröffentlicht
    ├── index.html            Grundgerüst der App
    ├── 404.html              Fehlerseite
    ├── favicon.svg
    ├── bearbeiten/index.html Bearbeitungsmodus
    ├── assets/
    │   ├── css/style.css     Komplettes Design (Farben oben als Variablen)
    │   ├── css/editor.css    Design des Bearbeitungsmodus
    │   ├── js/
    │   │   ├── app.js        Start, Router, Such-Dialog, Dark Mode, Menü
    │   │   ├── editor/       Bearbeitungsmodus (editor.js, github.js)
    │   │   ├── views.js      Seitentypen: Start, Kategorie, Artikel, Suche, 404
    │   │   ├── sidebar.js    Seitenleiste
    │   │   ├── markdown.js   Markdown → HTML (+ Hinweisboxen, Code, Tabellen …)
    │   │   ├── search.js     Suchindex und Bewertung
    │   │   ├── search-ui.js  Suchfeld + Trefferliste
    │   │   ├── store.js      Lädt wiki.json und Artikel
    │   │   ├── config.js     Einstellungen (inkl. Login-Vorbereitung)
    │   │   ├── icons.js      Icon-Sammlung (Lucide)
    │   │   ├── utils.js      Hilfsfunktionen
    │   │   └── theme-init.js Verhindert Aufblitzen im Dark Mode
    │   └── vendor/           marked (Markdown), DOMPurify (Sicherheit) + Lizenzen
    └── content/
        ├── wiki.json         ★ Titel, Kategorien, Artikelliste
        ├── artikel/          ★ Artikel als .md, ein Ordner pro Kategorie
        └── bilder/           ★ Bilder für Artikel
```

★ = Hier pflegt ihr die Inhalte. Am Code muss dafür nichts geändert werden.

## Inhalte bearbeiten

**Am einfachsten:** im Bearbeitungsmodus unter `/bearbeiten/` (Anmeldung mit persönlichem GitHub-Zugangsschlüssel, siehe [docs/BEARBEITUNGSMODUS.md](docs/BEARBEITUNGSMODUS.md)). Alternativ direkt in den Dateien:

**Neuer Artikel** – zwei Schritte:

1. Datei anlegen: `public/content/artikel/<kategorie>/<artikel-id>.md`
   (nur `a-z`, `0-9`, `-`; Titel **nicht** als `#` in die Datei, mit `##` beginnen)
2. In `public/content/wiki.json` bei der Kategorie eintragen:

```json
{ "id": "vertretungsplan", "title": "Vertretungsplan", "description": "Kurzbeschreibung",
  "tags": ["Vertretung"], "updated": "2026-12-02" }
```

Unterseiten: unter `"children": [ … ]` eines Artikels eintragen.
**Neue Kategorie:** Objekt in `"categories"` mit `id`, `title`, `icon`, `description`, `articles` ergänzen und Ordner anlegen.
**Häufig besucht:** Liste `"featured"` in `wiki.json` (Format `kategorie/artikel`).
**Icons:** Namen aus `assets/js/icons.js`; weitere Icons von [lucide.dev](https://lucide.dev) ergänzen.

Eine ausführliche Anleitung mit allen Formatierungen steht im Wiki selbst unter
*Erste Schritte → Vorlage für neue Artikel* und *Markdown-Beispiele*.

Bearbeiten geht direkt auf GitHub im Browser (Datei öffnen → Stift-Symbol). Wenn ihr in `wiki.json`
`"editBaseUrl": "https://github.com/<konto>/<repo>/edit/main/public/"` setzt, erscheint unter jedem
Artikel ein Link „Diese Seite bearbeiten“.

## Lokal testen

Benötigt [Node.js](https://nodejs.org) ab Version 18 (keine weiteren Pakete nötig):

```bash
npm run dev      # http://localhost:8080
npm run check    # Inhalte prüfen
```

> Einfach `index.html` doppelklicken funktioniert nicht – die Seite braucht einen Webserver.

## Veröffentlichen mit GitHub Pages (eingerichtet)

Das Wiki wird automatisch von GitHub veröffentlicht, ein zweiter Dienst ist nicht nötig:

1. Repository → **Settings → Pages → Source: „GitHub Actions“** (einmalig).
2. Jede Änderung auf `main` (auch aus dem Bearbeitungsmodus) startet den Workflow
   `.github/workflows/pages.yml`: Inhalte prüfen → Seite bauen → veröffentlichen.
3. Adresse: `https://<konto>.github.io/<repository>/`. Den Fortschritt siehst du im Reiter **Actions**.

**Passwortschutz:** Beim Veröffentlichen werden alle Inhalte mit dem Wiki-Passwort verschlüsselt
(Repository-Secret `WIKI_PASSWORD`). Ohne Passwort sieht man nur die Anmeldeseite. Details: [docs/ZUGANGSSCHUTZ.md](docs/ZUGANGSSCHUTZ.md).

Hinweise:
- Ohne Secret `WIKI_PASSWORD` bricht die Veröffentlichung ab. So geht nie etwas unverschlüsselt online.
- Für private Repositories braucht GitHub Pages einen GitHub-Tarif, der das unterstützt (z. B. über GitHub Education).
- Eigene Domain: in den Actions-Variablen `BASE_PATH` auf `/` setzen.
- Wie es technisch funktioniert, steht in `scripts/build-pages.mjs` (Pfade für den Unterordner, 404-Trick für saubere Adressen).

## Alternativ: Veröffentlichen mit Netlify

1. Auf GitHub ein neues Repository anlegen – **bei echten Inhalten unbedingt „Private“**.
2. Den kompletten Projektordner hochladen (oder per `git push`).
3. Auf [netlify.com](https://www.netlify.com) → *Add new project* → *Import an existing project* → GitHub → Repository wählen.
4. Netlify übernimmt die Einstellungen automatisch aus `netlify.toml` (Publish directory `public`). *Deploy* klicken.
5. Ab jetzt wird jede Änderung auf GitHub nach etwa einer Minute automatisch veröffentlicht.
   Schlägt die Inhaltsprüfung fehl, bleibt die alte Version online – der Fehler steht im Netlify-Deploy-Log.

## Weiterentwickeln

- **Neue Seitentypen:** Funktion in `views.js` schreiben, Route in `ROUTES` in `app.js` eintragen.
- **Design anpassen:** Farbvariablen ganz oben in `style.css` (`--accent` = Schulfarbe).
- **Größere Wikis:** Statt die Artikel beim ersten Suchen zu laden, kann ein Build-Skript eine `search-index.json` erzeugen (`search.js` → `buildIndex`).
- **Login:** siehe [docs/ZUGANGSSCHUTZ.md](docs/ZUGANGSSCHUTZ.md).

## Lizenzen der Bibliotheken

[marked](https://github.com/markedjs/marked) (MIT), [DOMPurify](https://github.com/cure53/DOMPurify) (Apache-2.0/MPL-2.0),
[Lucide Icons](https://lucide.dev) (ISC). Lizenztexte in `public/assets/vendor/`.
