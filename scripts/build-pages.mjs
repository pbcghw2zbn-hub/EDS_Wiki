#!/usr/bin/env node
/**
 * build-pages.mjs – Bereitet das Wiki für GitHub Pages vor.
 *
 *   BASE_PATH=/EDS_Wiki/ node scripts/build-pages.mjs
 *
 * Wird automatisch vom GitHub-Workflow (.github/workflows/pages.yml) ausgeführt.
 * Ergebnis landet im Ordner _site/ (wird nicht ins Repository übernommen).
 *
 * Was passiert:
 *  1. public/ wird nach _site/ kopiert.
 *  2. In den HTML-Dateien werden Pfade wie "/assets/…" auf den Unterordner
 *     angepasst, z. B. "/EDS_Wiki/assets/…" (GitHub Pages veröffentlicht
 *     Projekte unter https://<konto>.github.io/<repository>/).
 *  4. Mit WIKI_PASSWORD: alle Dateien aus content/ werden verschlüsselt (siehe unten).
 *  3. index.html wird zusätzlich als 404.html gespeichert. GitHub Pages kennt
 *     keine Weiterleitungen – so öffnet jede Adresse wie /wiki/... die App,
 *     und die App zeigt selbst an, ob es den Artikel gibt.
 *
 * JavaScript-Pfade passt die App selbst an (siehe BASE in assets/js/config.js).
 */
import { cp, readdir, readFile, writeFile, rm, mkdir } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { randomBytes, pbkdf2Sync, createCipheriv, createHmac } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC = join(ROOT, 'public');
const OUT = join(ROOT, '_site');

let base = process.env.BASE_PATH || '/';
if (!base.startsWith('/')) base = '/' + base;
if (!base.endsWith('/')) base += '/';

await rm(OUT, { recursive: true, force: true });
await cp(SRC, OUT, { recursive: true });

async function* htmlFiles(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* htmlFiles(p);
    else if (e.name.endsWith('.html')) yield p;
  }
}

let count = 0;
for await (const file of htmlFiles(OUT)) {
  const html = await readFile(file, 'utf8');
  // href="/…" und src="/…" → href="/EDS_Wiki/…" (aber nicht "//…")
  const fixed = html.replace(/\b(href|src)="\/(?!\/)/g, `$1="${base}`);
  await writeFile(file, fixed);
  count++;
}

// App-Grundgerüst auch als 404-Seite (für /wiki/... und /suche)
await writeFile(join(OUT, '404.html'), await readFile(join(OUT, 'index.html'), 'utf8'));

console.log(`✔ GitHub-Pages-Version in _site/ erstellt (Basis-Pfad "${base}", ${count} HTML-Dateien angepasst).`);

/* ------------------------------------------------------------------------
   Passwortschutz: Inhalte verschlüsseln
   Passwort kommt aus der Umgebungsvariable WIKI_PASSWORD (GitHub-Secret).
   Gegenstück zum Entschlüsseln im Browser: public/assets/js/content-crypto.js
   ------------------------------------------------------------------------ */
// Reihenfolge: 1. GitHub-Secret WIKI_PASSWORD (empfohlen)  2. Datei config/wiki-passwort.txt
// Die Datei liegt außerhalb von public/ und wird NICHT veröffentlicht.
let password = process.env.WIKI_PASSWORD || '';
if (!password) {
  try { password = (await readFile(join(ROOT, 'config', 'wiki-passwort.txt'), 'utf8')).trim(); } catch { /* keine Datei */ }
  if (password) console.log('ℹ Passwort aus config/wiki-passwort.txt (ein GitHub-Secret WIKI_PASSWORD hätte Vorrang).');
}
if (!password) {
  if (process.env.REQUIRE_PASSWORD === '1') {
    console.error('✖ Kein Wiki-Passwort gesetzt. Bitte ein Repository-Secret "WIKI_PASSWORD" anlegen'
      + ' (Settings → Secrets and variables → Actions) oder config/wiki-passwort.txt füllen. Es wurde nichts veröffentlicht.');
    process.exit(1);
  }
  console.warn('⚠ Ohne WIKI_PASSWORD gebaut – Inhalte sind NICHT verschlüsselt.');
} else {
  if (password.length < 12) {
    console.error('✖ WIKI_PASSWORD ist zu kurz (mindestens 12 Zeichen). Es wurde nichts veröffentlicht.');
    process.exit(1);
  }
  const ITERATIONS = 600000;
  const salt = randomBytes(16);
  const bits = pbkdf2Sync(password, salt, ITERATIONS, 64, 'sha256');
  const aesKey = bits.subarray(0, 32);
  const macKey = bits.subarray(32, 64);

  const encrypt = (data) => {
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', aesKey, iv);
    return Buffer.concat([iv, c.update(data), c.final(), c.getAuthTag()]);
  };

  const CONTENT = join(OUT, 'content');
  const ENC = join(OUT, 'c');
  await mkdir(ENC, { recursive: true });

  async function* allFiles(dir) {
    for (const e of await readdir(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) yield* allFiles(p); else yield p;
    }
  }
  let n = 0;
  for await (const file of allFiles(CONTENT)) {
    const rel = relative(OUT, file).split(sep).join('/');           // z. B. "content/wiki.json"
    const name = createHmac('sha256', macKey).update(rel).digest('hex').slice(0, 32);
    await writeFile(join(ENC, name), encrypt(await readFile(file)));
    n++;
  }
  await rm(CONTENT, { recursive: true, force: true });               // Klartext entfernen
  await writeFile(join(ENC, 'meta.json'), JSON.stringify({
    v: 1,
    salt: salt.toString('base64'),
    iterations: ITERATIONS,
    check: encrypt(Buffer.from('EDS-Wiki-OK')).toString('base64'),
  }));
  console.log(`🔒 ${n} Inhaltsdateien verschlüsselt, Klartext aus _site/ entfernt.`);
}
