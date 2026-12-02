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
 *  3. index.html wird zusätzlich als 404.html gespeichert. GitHub Pages kennt
 *     keine Weiterleitungen – so öffnet jede Adresse wie /wiki/... die App,
 *     und die App zeigt selbst an, ob es den Artikel gibt.
 *
 * JavaScript-Pfade passt die App selbst an (siehe BASE in assets/js/config.js).
 */
import { cp, readdir, readFile, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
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
