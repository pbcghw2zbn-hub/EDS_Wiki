# Bearbeitungsmodus (`/bearbeiten`)

Im Bearbeitungsmodus können Artikel direkt auf der Webseite geschrieben werden, ohne GitHub-Kenntnisse.
Gespeichert wird trotzdem in GitHub, dort liegt jede Version und lässt sich wiederherstellen.

Aufruf: `https://<eure-wiki-adresse>/bearbeiten/` oder unter jedem Artikel **„Diese Seite bearbeiten“**.

## Warum kein einfaches Passwort?

Ein Passwort, das nur im JavaScript der Seite geprüft wird, kann jeder umgehen. Es steht im Quelltext.
Außerdem könnte eine statische Seite ohne Server gar nichts speichern.

Deshalb meldet man sich mit einem **persönlichen GitHub-Zugangsschlüssel** an. Den prüft GitHub selbst:
Ohne gültigen Schlüssel mit Schreibrecht lehnt GitHub jede Änderung ab, egal wer die Seite aufruft.
Jede Änderung ist in GitHub mit dem Namen der Person gespeichert.

## Einrichtung pro Person (einmalig, ca. 3 Minuten)

1. **GitHub-Konto** anlegen (falls nicht vorhanden).
2. Der Repository-Besitzer lädt die Person ein: Repository → *Settings → Collaborators → Add people*.
3. Die Person erstellt einen Schlüssel: GitHub → Profilbild → *Settings → Developer settings →
   Personal access tokens → Fine-grained tokens → Generate new token*
   - **Resource owner:** der Besitzer des Repositories
   - **Expiration:** z. B. 90 Tage
   - **Repository access:** *Only select repositories* → nur das Wiki
   - **Permissions → Repository permissions → Contents:** *Read and write*
4. Schlüssel kopieren, unter `/bearbeiten/` einfügen, fertig.

> Den Schlüssel wie ein Passwort behandeln: nie weitergeben, nicht in Artikel schreiben.
> „Angemeldet bleiben“ nur auf eigenen Geräten anhaken. Bei Verlust auf GitHub sofort löschen.

## Was man tun kann

| Funktion | So geht's |
|---|---|
| Artikel bearbeiten | Links auswählen → Titel, Beschreibung, Stichworte, Text ändern → **Speichern** (oder Strg+S) |
| Vorschau | Oben rechts „Schreiben / Geteilt / Vorschau“ |
| Formatieren | Werkzeugleiste: Überschriften, fett, kursiv, Listen, Link, Tabelle, Code, Hinweisbox |
| Bild einfügen | Bild-Symbol → Datei wählen (max. 5 MB). Wird sofort hochgeladen und eingefügt |
| Neuer Artikel | „Neuer Artikel“ → Titel, Kategorie, optional „Unterseite von“ |
| Neue Kategorie | Ordner-Symbol neben „Neuer Artikel“ |

Das Datum „Stand“ wird beim Speichern automatisch auf heute gesetzt.

## Wann ist die Änderung im Wiki sichtbar?

- **Mit GitHub Pages oder Netlify:** etwa eine Minute nach dem Speichern, automatisch.
- **Ohne Netlify (lokal mit `npm run dev`):** Die Änderung ist sofort auf GitHub, euer lokaler Ordner
  aber noch nicht. Erst das Repository neu herunterladen bzw. `git pull`.
- Der Bearbeitungsmodus selbst liest immer direkt von GitHub, zeigt also stets den neuesten Stand.

## Noch nicht enthalten (kann ergänzt werden)

Artikel löschen, umbenennen oder verschieben, Kategorien bearbeiten. Das geht vorerst direkt auf GitHub
in `public/content/wiki.json`.

## Technik (für Entwickler)

- `public/bearbeiten/index.html` – Oberfläche
- `public/assets/js/editor/editor.js` – Logik (Anmeldung, Liste, Editor, Dialoge)
- `public/assets/js/editor/github.js` – GitHub Contents API (lesen/schreiben)
- `public/assets/css/editor.css` – Design
- Einstellungen (Repository, Branch): `CONFIG.github` in `public/assets/js/config.js`
- Konflikte: Hat jemand anderes die Datei zwischendurch geändert, lehnt GitHub das Speichern ab
  (Hinweis „bitte neu laden“). So wird nichts unbemerkt überschrieben.
- `netlify.toml` erlaubt per Content-Security-Policy nur Verbindungen zu `api.github.com`.
