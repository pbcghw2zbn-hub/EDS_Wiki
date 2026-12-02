/**
 * config.js – Zentrale Einstellungen der Wiki-App.
 * Inhalte (Titel, Kategorien, Artikel) stehen NICHT hier, sondern in /content/wiki.json.
 */
/**
 * Basis-Pfad der Seite. Wird automatisch erkannt:
 *   Netlify / lokal:  "/"
 *   GitHub Pages:     "/EDS_Wiki/"   (Seite liegt in einem Unterordner)
 * Alle internen Adressen werden mit url() gebildet, damit beides funktioniert.
 */
export const BASE = new URL('../../', import.meta.url).pathname;

/** url('/wiki/a/b') → '/EDS_Wiki/wiki/a/b' (bzw. unverändert, wenn BASE "/") */
export const url = (path = '/') => BASE + String(path).replace(/^\//, '');

/** Entfernt BASE wieder: '/EDS_Wiki/wiki/a' → '/wiki/a' */
export const stripBase = (path) => (path.startsWith(BASE) ? '/' + path.slice(BASE.length) : path);

export const CONFIG = {
  /** Navigations- und Metadaten-Datei */
  manifestUrl: url('/content/wiki.json'),

  /** Ordner der Markdown-Artikel: /content/artikel/<kategorie>/<artikel>.md */
  articleBase: url('/content/artikel'),

  /** Wie viele "Zuletzt angesehen"-Einträge gespeichert werden (nur lokal im Browser) */
  recentLimit: 5,

  /**
   * Vorbereitung für den späteren Microsoft-365-Login.
   *
   * WICHTIG: Das hier ist KEIN Zugangsschutz. Der Schutz muss serverseitig
   * passieren (z. B. Netlify Edge Function, siehe docs/ZUGANGSSCHUTZ.md).
   * Ist `enabled` true, fragt die App nur ab, WER angemeldet ist, um
   * den Namen und einen Abmelde-Link in der Kopfzeile anzuzeigen.
   */
  /**
   * Bearbeitungsmodus (/bearbeiten): Hier liegen die Wiki-Dateien auf GitHub.
   * Gespeichert wird direkt in dieses Repository – GitHub prüft dabei,
   * ob der eingegebene Zugangsschlüssel Schreibrechte hat.
   */
  github: {
    owner: 'pbcghw2zbn-hub',
    repo: 'EDS_Wiki',
    branch: 'main',
    contentRoot: 'public',   // Ordner im Repo, der /content enthält
  },

  auth: {
    enabled: false,
    sessionEndpoint: url('/auth/me'),   // liefert z. B. { "name": "Max Muster", "email": "…" }
    logoutUrl: url('/auth/logout'),
  },
};
