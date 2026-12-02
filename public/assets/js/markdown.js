/**
 * markdown.js – Wandelt Markdown in sicheres HTML um und ergänzt Wiki-Extras:
 *  - Überschriften bekommen IDs + #-Anker (für Inhaltsverzeichnis & Links)
 *  - Tabellen werden scrollbar (Handy)
 *  - Codeblöcke bekommen Sprach-Label und "Kopieren"-Knopf
 *  - Hinweisboxen:  > [!TIPP]  > [!HINWEIS]  > [!WARNUNG]  > [!WICHTIG]
 *  - Bilder: Lazy Loading, relative Pfade, Bildunterschrift über den Titel
 *  - Links auf andere .md-Dateien werden zu Wiki-Links, externe Links öffnen in neuem Tab
 *
 * Bibliotheken (lokal in /assets/vendor, kein CDN):
 *  - marked    → Markdown-Parser
 *  - DOMPurify → entfernt gefährliches HTML (Skripte o. Ä.)
 */
import { marked } from '../vendor/marked.esm.js';
import DOMPurify from '../vendor/purify.es.js';
import { slugify, escapeHtml } from './utils.js';
import { icon } from './icons.js';
import { CONFIG, url as siteUrl, BASE } from './config.js';
import { isEncrypted } from './content-crypto.js';

marked.setOptions({ gfm: true, breaks: false });

const CALLOUTS = {
  HINWEIS: { cls: 'info', icon: 'info', title: 'Hinweis' },
  NOTE: { cls: 'info', icon: 'info', title: 'Hinweis' },
  TIPP: { cls: 'tip', icon: 'lightbulb', title: 'Tipp' },
  TIP: { cls: 'tip', icon: 'lightbulb', title: 'Tipp' },
  WARNUNG: { cls: 'warn', icon: 'triangle-alert', title: 'Achtung' },
  WARNING: { cls: 'warn', icon: 'triangle-alert', title: 'Achtung' },
  WICHTIG: { cls: 'danger', icon: 'circle-alert', title: 'Wichtig' },
  IMPORTANT: { cls: 'danger', icon: 'circle-alert', title: 'Wichtig' },
};

/** Entfernt einen optionalen YAML-Kopf (--- … ---) und eine führende H1. */
function preprocess(md) {
  return md
    .replace(/^﻿/, '')
    .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '')
    .replace(/^\s*#\s+.+\r?\n/, ''); // Titel kommt aus wiki.json
}

/**
 * @param {string} md       Markdown-Text
 * @param {string} fileUrl  Pfad der .md-Datei (zum Auflösen relativer Bilder/Links)
 * @returns {{ html: string, headings: {id,text,level}[], words: number }}
 */
export function renderMarkdown(md, fileUrl) {
  const raw = marked.parse(preprocess(md));
  const clean = DOMPurify.sanitize(raw);

  const tpl = document.createElement('template');
  tpl.innerHTML = clean;
  const root = tpl.content;
  const base = new URL(fileUrl, location.origin);

  // Überschriften
  const used = new Set();
  const headings = [];
  root.querySelectorAll('h2, h3, h4').forEach((h) => {
    let id = slugify(h.textContent);
    let n = 2;
    while (used.has(id)) id = `${slugify(h.textContent)}-${n++}`;
    used.add(id);
    h.id = id;
    if (h.tagName !== 'H4') headings.push({ id, text: h.textContent, level: Number(h.tagName[1]) });
    const a = document.createElement('a');
    a.className = 'heading-anchor';
    a.href = `#${id}`;
    a.setAttribute('aria-label', 'Link zu diesem Abschnitt');
    a.textContent = '#';
    h.prepend(a);
  });

  // Tabellen
  root.querySelectorAll('table').forEach((t) => {
    const wrap = document.createElement('div');
    wrap.className = 'table-wrap';
    t.replaceWith(wrap);
    wrap.append(t);
  });

  // Codeblöcke
  root.querySelectorAll('pre > code').forEach((code) => {
    const pre = code.parentElement;
    const lang = (code.className.match(/language-([\w-]+)/) || [])[1] || 'text';
    const block = document.createElement('div');
    block.className = 'code-block';
    block.innerHTML = `<div class="code-header"><span>${escapeHtml(lang)}</span>
      <button class="copy-btn" type="button" data-copy>${icon('copy', { size: 14 })}<span>Kopieren</span></button></div>`;
    pre.replaceWith(block);
    block.append(pre);
  });

  // Hinweisboxen
  root.querySelectorAll('blockquote').forEach((bq) => {
    const first = bq.querySelector('p');
    const m = first?.innerHTML.match(/^\s*\[!(\w+)\][ \t]*([^\n<]*?)[ \t]*(<br>|\n|$)/i);
    const type = m && CALLOUTS[m[1].toUpperCase()];
    if (!type) return;
    first.innerHTML = first.innerHTML.slice(m[0].length).trim();
    if (!first.innerHTML) first.remove();
    const box = document.createElement('div');
    box.className = `callout callout-${type.cls}`;
    box.innerHTML = `${icon(type.icon)}<div class="callout-body"><div class="callout-title">${m[2] || type.title}</div></div>`;
    box.querySelector('.callout-body').append(...bq.childNodes);
    bq.replaceWith(box);
  });

  // Bilder
  root.querySelectorAll('img').forEach((img) => {
    const src = img.getAttribute('src') || '';
    if (!/^(https?:|data:|\/)/.test(src)) img.src = new URL(src, base).pathname;
    // Verschlüsselte Bilder erst nach dem Entschlüsseln laden (hydrateImages)
    if (isEncrypted() && img.getAttribute('src').startsWith(siteUrl('/content/'))) {
      img.dataset.src = img.getAttribute('src');
      img.removeAttribute('src');
    }
    img.loading = 'lazy';
    img.decoding = 'async';
    const title = img.getAttribute('title');
    const p = img.parentElement;
    if (title && p?.tagName === 'P' && p.childNodes.length === 1) {
      const fig = document.createElement('figure');
      fig.innerHTML = `<figcaption>${escapeHtml(title)}</figcaption>`;
      fig.prepend(img);
      p.replaceWith(fig);
    }
  });

  // Links
  root.querySelectorAll('a[href]').forEach((a) => {
    const href = a.getAttribute('href');
    if (a.classList.contains('heading-anchor') || href.startsWith('#') || href.startsWith('mailto:')) return;
    // Absolute Wiki-Pfade (z. B. "/wiki/a/b") an den Basis-Pfad anpassen
    if (href.startsWith('/') && !href.startsWith('//') && !href.startsWith(BASE)) a.setAttribute('href', siteUrl(href));
    const url = new URL(a.getAttribute('href'), base);
    if (url.origin !== location.origin) {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.classList.add('external');
      return;
    }
    // Link auf eine andere .md-Datei → Wiki-URL
    const m = url.pathname.match(new RegExp(`^${CONFIG.articleBase}/([^/]+)/([^/]+)\\.md$`));
    if (m) a.setAttribute('href', siteUrl(`/wiki/${m[1]}/${m[2]}${url.hash}`));
  });

  const words = (root.textContent || '').trim().split(/\s+/).length;
  const div = document.createElement('div');
  div.append(root);
  return { html: div.innerHTML, headings, words };
}

/** Wandelt Markdown in reinen Text um (für den Suchindex). */
export function markdownToText(md) {
  const tpl = document.createElement('template');
  tpl.innerHTML = DOMPurify.sanitize(marked.parse(preprocess(md)));
  const headings = Array.from(tpl.content.querySelectorAll('h2,h3,h4')).map((h) => h.textContent);
  tpl.content.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,td,th,pre,blockquote').forEach((el) => el.append(' '));
  const text = (tpl.content.textContent || '')
    .replace(/\[!(\w+)\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return { text, headings };
}
