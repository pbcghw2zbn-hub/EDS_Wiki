/**
 * github.js – Kleiner Wrapper um die GitHub-REST-API (Contents API).
 *
 * Sicherheit: Ob jemand speichern darf, entscheidet GitHub anhand des
 * Zugangsschlüssels (Personal Access Token). Ohne gültigen Schlüssel mit
 * Schreibrecht auf das Repository lehnt GitHub jede Änderung ab.
 * Der Schlüssel wird nur an api.github.com geschickt.
 */
const API = 'https://api.github.com';

export class GitHubError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

/** UTF-8-Text ↔ Base64 (GitHub liefert und erwartet Base64) */
export function toBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
export function fromBase64(b64) {
  const bin = atob(b64.replace(/\s/g, ''));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}
export function bytesToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export class GitHubClient {
  /** @param {{owner, repo, branch, token}} opt */
  constructor({ owner, repo, branch, token }) {
    Object.assign(this, { owner, repo, branch, token });
  }

  async request(method, path, body) {
    let res;
    try {
      res = await fetch(`${API}${path}`, {
        method,
        cache: 'no-store',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${this.token}`,
          'X-GitHub-Api-Version': '2022-11-28',
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new GitHubError('GitHub ist nicht erreichbar. Bitte Internetverbindung prüfen.', 0);
    }
    if (res.ok) return res.status === 204 ? null : res.json();

    const data = await res.json().catch(() => ({}));
    const messages = {
      401: 'Der Zugangsschlüssel ist ungültig oder abgelaufen.',
      403: 'Keine Berechtigung. Hat der Schlüssel Schreibrecht („Contents: Read and write“) für dieses Repository?',
      404: 'Nicht gefunden – Repository, Branch oder Datei existiert nicht oder der Schlüssel hat keinen Zugriff.',
      409: 'Die Datei wurde inzwischen von jemand anderem geändert. Bitte die Seite neu laden.',
      422: 'GitHub hat die Änderung abgelehnt (ungültige Daten).',
    };
    throw new GitHubError(messages[res.status] || data.message || `GitHub-Fehler ${res.status}`, res.status);
  }

  repoPath(p = '') { return `/repos/${encodeURIComponent(this.owner)}/${encodeURIComponent(this.repo)}${p}`; }
  contentPath(file) { return this.repoPath(`/contents/${file.split('/').map(encodeURIComponent).join('/')}`); }

  /** Prüft Schlüssel + Rechte. Liefert { user, canPush }. */
  async verify() {
    const [user, repo] = await Promise.all([this.request('GET', '/user'), this.request('GET', this.repoPath())]);
    return { user, canPush: !!repo.permissions?.push };
  }

  /** @returns {{ text: string, sha: string } | null} null, wenn die Datei nicht existiert */
  async readFile(file) {
    try {
      const d = await this.request('GET', `${this.contentPath(file)}?ref=${encodeURIComponent(this.branch)}`);
      return { text: fromBase64(d.content || ''), sha: d.sha };
    } catch (e) {
      if (e.status === 404) return null;
      throw e;
    }
  }

  /** Liest eine Datei als Base64 (z. B. Bilder für die Vorschau). null, wenn nicht vorhanden. */
  async readBase64(file) {
    try {
      const d = await this.request('GET', `${this.contentPath(file)}?ref=${encodeURIComponent(this.branch)}`);
      return (d.content || '').replace(/\s/g, '');
    } catch (e) {
      if (e.status === 404) return null;
      throw e;
    }
  }

  /** Schreibt eine Datei (Text oder bereits Base64). Liefert neuen sha. */
  async writeFile(file, { text, base64, sha, message }) {
    const d = await this.request('PUT', this.contentPath(file), {
      message,
      content: base64 ?? toBase64(text),
      branch: this.branch,
      ...(sha ? { sha } : {}),
    });
    return d.content.sha;
  }
}
