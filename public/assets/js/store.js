/**
 * store.js – Lädt /content/wiki.json und die Markdown-Dateien.
 *
 * Jeder Artikel bekommt einen eindeutigen Schlüssel "<kategorie>/<artikel>"
 * und die URL /wiki/<kategorie>/<artikel>. Unterseiten (children) liegen
 * im selben Kategorie-Ordner; die Verschachtelung wirkt sich nur auf
 * Navigation und Breadcrumbs aus.
 */
import { CONFIG, url } from './config.js';

let manifest = null;
const articles = new Map();   // key → Eintrag
const ordered = [];           // Reihenfolge wie in der Navigation (für Vor/Zurück)
const mdCache = new Map();

export async function loadManifest() {
  if (manifest) return manifest;
  const res = await fetch(CONFIG.manifestUrl, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`wiki.json konnte nicht geladen werden (${res.status})`);
  manifest = await res.json();

  for (const cat of manifest.categories || []) {
    const walk = (list = [], parents = []) => {
      for (const a of list) {
        const key = `${cat.id}/${a.id}`;
        const entry = {
          key,
          category: cat,
          article: a,
          parents,
          url: url(`/wiki/${cat.id}/${a.id}`),
          file: a.file ? `${CONFIG.articleBase}/${a.file}` : `${CONFIG.articleBase}/${cat.id}/${a.id}.md`,
        };
        articles.set(key, entry);
        ordered.push(entry);
        walk(a.children, [...parents, entry]);
      }
    };
    walk(cat.articles);
  }
  return manifest;
}

export const getManifest = () => manifest;
export const getCategories = () => manifest?.categories || [];
export const getCategory = (id) => getCategories().find((c) => c.id === id) || null;
export const getArticle = (catId, artId) => articles.get(`${catId}/${artId}`) || null;
export const getArticleByKey = (key) => articles.get(key) || null;
export const getAllArticles = () => ordered;

/** Anzahl Artikel einer Kategorie inkl. Unterseiten */
export const countArticles = (catId) => ordered.filter((e) => e.category.id === catId).length;

export function getNeighbors(entry) {
  const i = ordered.indexOf(entry);
  return { prev: ordered[i - 1] || null, next: ordered[i + 1] || null };
}

/** Lädt den Markdown-Text eines Artikels (mit Zwischenspeicher). */
export async function fetchMarkdown(entry) {
  if (mdCache.has(entry.file)) return mdCache.get(entry.file);
  const res = await fetch(entry.file, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Artikel-Datei fehlt: ${entry.file}`);
  const text = await res.text();
  mdCache.set(entry.file, text);
  return text;
}
