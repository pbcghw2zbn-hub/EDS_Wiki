#!/usr/bin/env node
/**
 * check-content.mjs – Prüft die Wiki-Inhalte auf typische Fehler.
 *
 *   npm run check
 *
 * Läuft auch automatisch bei jedem Netlify-Deploy (siehe netlify.toml).
 * Fehler   → Abbruch (Exit-Code 1), damit kein kaputtes Wiki online geht.
 * Hinweise → nur Ausgabe, kein Abbruch.
 */
import { readFile, readdir, access } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../public/', import.meta.url));
const ARTICLES = join(ROOT, 'content/artikel');
const errors = [];
const warnings = [];
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const exists = (p) => access(p).then(() => true, () => false);

let manifest;
try {
  manifest = JSON.parse(await readFile(join(ROOT, 'content/wiki.json'), 'utf8'));
} catch (e) {
  console.error(`✖ content/wiki.json ist kein gültiges JSON:\n  ${e.message}`);
  process.exit(1);
}

// Verfügbare Icon-Namen aus icons.js lesen
const iconSrc = await readFile(join(ROOT, 'assets/js/icons.js'), 'utf8');
const icons = new Set([...iconSrc.matchAll(/^\s*'([a-z0-9-]+)':/gm)].map((m) => m[1]));

const keys = new Set();
const files = new Set();
const catIds = new Set();

for (const cat of manifest.categories || []) {
  const where = `Kategorie "${cat.id}"`;
  if (!cat.id || !ID.test(cat.id)) errors.push(`${where}: ungültige id (nur a-z, 0-9, Bindestrich)`);
  if (catIds.has(cat.id)) errors.push(`${where}: id doppelt vergeben`);
  catIds.add(cat.id);
  if (!cat.title) errors.push(`${where}: "title" fehlt`);
  if (cat.icon && !icons.has(cat.icon)) warnings.push(`${where}: Icon "${cat.icon}" gibt es nicht in icons.js`);

  const walk = async (list = []) => {
    for (const a of list) {
      const key = `${cat.id}/${a.id}`;
      if (!a.id || !ID.test(a.id)) errors.push(`Artikel "${key}": ungültige id (nur a-z, 0-9, Bindestrich)`);
      if (keys.has(key)) errors.push(`Artikel "${key}": doppelt vergeben`);
      keys.add(key);
      if (!a.title) errors.push(`Artikel "${key}": "title" fehlt`);
      if (a.updated && !/^\d{4}-\d{2}-\d{2}$/.test(a.updated)) warnings.push(`Artikel "${key}": "updated" bitte als JJJJ-MM-TT`);
      const file = join(ARTICLES, a.file || `${cat.id}/${a.id}.md`);
      files.add(file);
      if (!(await exists(file))) errors.push(`Artikel "${key}": Datei fehlt → ${relative(process.cwd(), file)}`);
      await walk(a.children);
    }
  };
  await walk(cat.articles);
}

for (const f of manifest.featured || []) {
  if (!keys.has(f)) errors.push(`"featured": Artikel "${f}" existiert nicht`);
}

// Markdown-Dateien, die nirgends eingetragen sind
async function listMd(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...await listMd(p));
    else if (e.name.endsWith('.md')) out.push(p);
  }
  return out;
}
for (const f of await listMd(ARTICLES)) {
  if (!files.has(f)) warnings.push(`Nicht in wiki.json eingetragen: ${relative(process.cwd(), f)}`);
}

warnings.forEach((w) => console.warn(`⚠ ${w}`));
errors.forEach((e) => console.error(`✖ ${e}`));
if (errors.length) {
  console.error(`\n${errors.length} Fehler gefunden.`);
  process.exit(1);
}
console.log(`✔ Inhalte in Ordnung: ${catIds.size} Kategorien, ${keys.size} Artikel.`);
