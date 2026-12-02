/**
 * search.js – Volltextsuche über alle Artikel, komplett im Browser.
 *
 * Beim ersten Suchen werden alle Markdown-Dateien geladen und ein Index
 * aufgebaut. Für ein Schul-Wiki mit bis zu einigen hundert Artikeln ist das
 * schnell genug. Bei sehr vielen Artikeln kann man später ein Build-Skript
 * ergänzen, das vorab eine search-index.json erzeugt.
 *
 * Gewichtung: Titel > Stichworte > Zwischenüberschriften > Beschreibung > Text.
 * Alle Suchbegriffe müssen vorkommen (UND-Suche).
 */
import { getAllArticles, fetchMarkdown } from './store.js';
import { markdownToText } from './markdown.js';
import { normalize, normalizeWithMap, escapeHtml } from './utils.js';

let index = null;
let building = null;

export function ensureIndex() {
  if (index) return Promise.resolve(index);
  if (!building) building = buildIndex();
  return building;
}

async function buildIndex() {
  const entries = getAllArticles();
  const docs = await Promise.all(entries.map(async (entry) => {
    let text = '', headings = [];
    try { ({ text, headings } = markdownToText(await fetchMarkdown(entry))); } catch { /* Datei fehlt */ }
    const a = entry.article;
    return {
      entry, text,
      n: {
        title: normalize(a.title),
        tags: normalize((a.tags || []).join(' ')),
        headings: normalize(headings.join(' ')),
        desc: normalize(a.description || ''),
        cat: normalize(entry.category.title),
        text: normalize(text),
      },
    };
  }));
  index = docs;
  return index;
}

export function tokenize(query) {
  return normalize(query).split(/[\s,.;:!?()"']+/).filter((t) => t.length > 0);
}

function countOccurrences(hay, needle, max = 5) {
  let n = 0, i = 0;
  while (n < max && (i = hay.indexOf(needle, i)) !== -1) { n++; i += needle.length; }
  return n;
}

/** @returns {{ entry, score, snippet: string(HTML), titleHtml: string(HTML) }[]} */
export function search(query, limit = 50) {
  if (!index) return [];
  const terms = tokenize(query);
  if (!terms.length) return [];

  const results = [];
  for (const doc of index) {
    let score = 0;
    let all = true;
    for (const t of terms) {
      let s = 0;
      if (doc.n.title.startsWith(t)) s += 14;
      else if (doc.n.title.includes(t)) s += 9;
      if (doc.n.tags.includes(t)) s += 7;
      if (doc.n.headings.includes(t)) s += 5;
      if (doc.n.desc.includes(t)) s += 4;
      if (doc.n.cat.includes(t)) s += 2;
      s += countOccurrences(doc.n.text, t);
      if (s === 0) { all = false; break; }
      score += s;
    }
    if (!all) continue;
    results.push({
      entry: doc.entry,
      score,
      titleHtml: highlight(doc.entry.article.title, terms),
      snippet: makeSnippet(doc.text || doc.entry.article.description || '', terms),
    });
  }
  return results.sort((a, b) => b.score - a.score).slice(0, limit);
}

/** Markiert Suchbegriffe mit <mark> (Text wird vorher escaped). */
export function highlight(text, terms) {
  const { text: norm, map } = normalizeWithMap(text);
  const ranges = [];
  for (const t of terms) {
    let i = 0;
    while ((i = norm.indexOf(t, i)) !== -1) {
      ranges.push([map[i], map[i + t.length - 1] + 1]);
      i += t.length;
    }
  }
  if (!ranges.length) return escapeHtml(text);
  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [ranges[0]];
  for (const r of ranges.slice(1)) {
    const last = merged[merged.length - 1];
    if (r[0] <= last[1]) last[1] = Math.max(last[1], r[1]); else merged.push(r);
  }
  let out = '', pos = 0;
  for (const [s, e] of merged) {
    out += escapeHtml(text.slice(pos, s)) + '<mark>' + escapeHtml(text.slice(s, e)) + '</mark>';
    pos = e;
  }
  return out + escapeHtml(text.slice(pos));
}

function makeSnippet(text, terms, radius = 80) {
  const { text: norm, map } = normalizeWithMap(text);
  let hit = -1;
  for (const t of terms) { const i = norm.indexOf(t); if (i !== -1 && (hit === -1 || i < hit)) hit = i; }
  let start = 0;
  if (hit > radius) start = map[hit] - radius;
  let snippet = text.slice(start, start + radius * 2.5);
  if (start > 0) snippet = '… ' + snippet.replace(/^\S*\s/, '');
  if (start + radius * 2.5 < text.length) snippet += ' …';
  return highlight(snippet, terms);
}
