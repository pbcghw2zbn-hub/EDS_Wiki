/**
 * config.js – Zentrale Einstellungen der Wiki-App.
 * Inhalte (Titel, Kategorien, Artikel) stehen NICHT hier, sondern in /content/wiki.json.
 */
export const CONFIG = {
  /** Navigations- und Metadaten-Datei */
  manifestUrl: '/content/wiki.json',

  /** Ordner der Markdown-Artikel: /content/artikel/<kategorie>/<artikel>.md */
  articleBase: '/content/artikel',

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
    sessionEndpoint: '/auth/me',   // liefert z. B. { "name": "Max Muster", "email": "…" }
    logoutUrl: '/auth/logout',
  },
};
