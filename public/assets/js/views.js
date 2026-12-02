/**
 * views.js – Die einzelnen Seitentypen des Wikis.
 * Jede View schreibt HTML in <main> und gibt Infos für Titel/Navigation zurück:
 *   { title, key?, catId? }
 *
 * Neue Seitentypen: hier eine Funktion ergänzen und in app.js (ROUTES) eintragen.
 */
import {
  getManifest, getCategories, getCategory, getArticle, getArticleByKey,
  countArticles, getNeighbors, fetchMarkdown,
} from './store.js';
import { renderMarkdown } from './markdown.js';
import { attachSearch } from './search-ui.js';
import { tokenize } from './search.js';
import { escapeHtml, formatDate, storage, $, $$ } from './utils.js';
import { icon } from './icons.js';
import { CONFIG, url, stripBase } from './config.js';
import { hydrateImages } from './content-crypto.js';

const RECENT_KEY = 'wiki-recent';

/* ---------- Gemeinsame Bausteine ---------- */

function demoNotice() {
  const text = getManifest().site?.demoNotice;
  return text ? `<div class="demo-notice">${icon('triangle-alert', { size: 16 })}<span>${escapeHtml(text)}</span></div>` : '';
}

function footer() {
  const site = getManifest().site || {};
  const links = (site.footerLinks || [])
    .map((l) => `<a href="${escapeHtml(/^https?:/.test(l.url) ? l.url : url(l.url))}">${escapeHtml(l.title)}</a>`).join('');
  return `<footer class="site-footer"><span>${escapeHtml(site.footerText || '')}</span>${links}</footer>`;
}

function breadcrumbs(items) {
  const sep = icon('chevron-right', { size: 13 });
  return `<nav class="breadcrumbs" aria-label="Navigationspfad"><ol>
    ${items.map((it, i) => {
      const last = i === items.length - 1;
      return `<li>${i > 0 ? sep : ''}${last
        ? `<span aria-current="page">${escapeHtml(it.title)}</span>`
        : `<a href="${it.url}">${i === 0 ? icon('house', { size: 13 }) : escapeHtml(it.title)}</a>`}</li>`;
    }).join('')}
  </ol></nav>`;
}

function linkList(entries) {
  return `<ul class="link-list">${entries.map((e) => `
    <li><a href="${e.url}">
      <span class="ll-icon">${icon(e.category.icon || 'file-text', { size: 18 })}</span>
      <span class="ll-text">
        <span class="ll-title">${escapeHtml(e.article.title)}</span>
        <span class="ll-sub">${escapeHtml(e.category.title)}${e.article.description ? ' · ' + escapeHtml(e.article.description) : ''}</span>
      </span>
      ${icon('arrow-right', { size: 16, cls: 'll-arrow' })}
    </a></li>`).join('')}</ul>`;
}

/** Merkt sich besuchte Artikel (nur lokal im Browser des Nutzers). */
function rememberVisit(key) {
  const list = storage.get(RECENT_KEY, []).filter((k) => k !== key);
  list.unshift(key);
  storage.set(RECENT_KEY, list.slice(0, CONFIG.recentLimit));
}

/* ---------- Startseite ---------- */

export function renderHome(main, { navigate }) {
  const m = getManifest();
  const site = m.site || {};
  const featured = (m.featured || []).map(getArticleByKey).filter(Boolean);
  const recent = storage.get(RECENT_KEY, []).map(getArticleByKey).filter(Boolean);

  main.innerHTML = `
    <div class="view home">
      ${demoNotice()}
      <section class="hero">
        <h1>${escapeHtml(site.welcomeTitle || site.title)}</h1>
        <p>${escapeHtml(site.welcomeText || '')}</p>
        <div class="hero-search">
          <div class="search-box">
            ${icon('search', { size: 20 })}
            <input type="search" id="home-search" placeholder="Wonach suchst du? z. B. „WLAN“ oder „Krankmeldung“" autocomplete="off" aria-label="Wiki durchsuchen">
          </div>
          <div class="search-results" id="home-results"></div>
        </div>
      </section>

      <section class="home-section">
        <h2 class="section-title">${icon('compass', { size: 15 })} Kategorien</h2>
        <div class="card-grid">
          ${getCategories().map((c) => `
            <a class="card" href="${url(`/wiki/${c.id}`)}">
              <span class="card-icon">${icon(c.icon || 'file-text', { size: 20 })}</span>
              <h3>${escapeHtml(c.title)}</h3>
              <p>${escapeHtml(c.description || '')}</p>
              <span class="card-meta">${countArticles(c.id)} Artikel</span>
            </a>`).join('')}
        </div>
      </section>

      <div class="${recent.length ? 'two-col' : ''}">
        ${featured.length ? `<section class="home-section">
          <h2 class="section-title">${icon('star', { size: 15 })} Häufig besucht</h2>
          ${linkList(featured)}
        </section>` : ''}
        ${recent.length ? `<section class="home-section">
          <h2 class="section-title">${icon('history', { size: 15 })} Zuletzt angesehen</h2>
          ${linkList(recent)}
        </section>` : ''}
      </div>
      ${footer()}
    </div>`;

  attachSearch($('#home-search', main), $('#home-results', main), { navigate });
  return { title: null, key: '__home' };
}

/* ---------- Kategorieseite ---------- */

export function renderCategory(main, { params }) {
  const cat = getCategory(params.cat);
  if (!cat) return renderNotFound(main);

  const list = (articles = [], depth = 0) => articles.map((a) => {
    const e = getArticle(cat.id, a.id);
    return `<li style="margin-left:${depth * 20}px"><a href="${e.url}">
      <span class="ll-icon">${icon(depth ? 'chevron-right' : 'file-text', { size: 18 })}</span>
      <span class="ll-text"><span class="ll-title">${escapeHtml(a.title)}</span>
      <span class="ll-sub">${escapeHtml(a.description || '')}</span></span>
      ${icon('arrow-right', { size: 16, cls: 'll-arrow' })}</a></li>${list(a.children, depth + 1)}`;
  }).join('');

  main.innerHTML = `
    <div class="view category-page">
      ${breadcrumbs([{ title: 'Start', url: url('/') }, { title: cat.title }])}
      <header class="category-header">
        <span class="card-icon">${icon(cat.icon || 'file-text', { size: 24 })}</span>
        <div><h1>${escapeHtml(cat.title)}</h1><p>${escapeHtml(cat.description || '')}</p></div>
      </header>
      ${cat.articles?.length ? `<ul class="link-list">${list(cat.articles)}</ul>` : '<p>Noch keine Artikel in dieser Kategorie.</p>'}
      ${footer()}
    </div>`;
  return { title: cat.title, catId: cat.id };
}

/* ---------- Artikelseite ---------- */

export async function renderArticle(main, { params }) {
  const entry = getArticle(params.cat, params.article);
  if (!entry) return renderNotFound(main);

  let md;
  try { md = await fetchMarkdown(entry); }
  catch (err) { console.error(err); return renderNotFound(main, { missingFile: entry.file }); }

  const { html, headings, words } = renderMarkdown(md, entry.file);
  const a = entry.article;
  const { prev, next } = getNeighbors(entry);
  const minutes = Math.max(1, Math.round(words / 200));
  const editBase = getManifest().site?.editBaseUrl;

  const tocItems = headings.map((h) =>
    `<li class="lvl-${h.level}"><a href="#${h.id}" data-toc="${h.id}">${escapeHtml(h.text)}</a></li>`).join('');

  main.innerHTML = `
    <div class="view article-layout">
      <article class="article">
        ${breadcrumbs([
          { title: 'Start', url: url('/') },
          { title: entry.category.title, url: url(`/wiki/${entry.category.id}`) },
          ...entry.parents.map((p) => ({ title: p.article.title, url: p.url })),
          { title: a.title },
        ])}
        <header class="article-header">
          <h1>${escapeHtml(a.title)}</h1>
          ${a.description ? `<p class="article-lead">${escapeHtml(a.description)}</p>` : ''}
          <div class="article-meta">
            ${a.updated ? `<span>${icon('calendar', { size: 14 })} Aktualisiert am ${formatDate(a.updated)}</span>` : ''}
            <span>${icon('clock', { size: 14 })} ${minutes} Min. Lesezeit</span>
            ${a.tags?.length ? `<span class="tags">${a.tags.map((t) =>
              `<a class="tag" href="${url(`/suche?q=${encodeURIComponent(t)}`)}">${escapeHtml(t)}</a>`).join('')}</span>` : ''}
          </div>
          ${headings.length > 1 ? `<details class="toc-inline">
            <summary>${icon('list', { size: 16 })} Auf dieser Seite ${icon('chevron-right', { size: 15, cls: 'chevron' })}</summary>
            <ul>${tocItems}</ul></details>` : ''}
        </header>

        <div class="prose">${html}</div>

        <footer class="article-footer">
          <div class="article-edit">
            <span class="edit-links">
              <a href="${url(`/bearbeiten/?artikel=${encodeURIComponent(entry.category.id)}/${encodeURIComponent(a.id)}`)}" data-external>${icon('pencil', { size: 14 })} Diese Seite bearbeiten</a>
              ${editBase ? `<a href="${escapeHtml(editBase + entry.file.replace(/^\//, ''))}" target="_blank" rel="noopener">${icon('external-link', { size: 14 })} auf GitHub</a>` : ''}
            </span>
            ${a.updated ? `<span>Stand: ${formatDate(a.updated)}</span>` : ''}
          </div>
          <nav class="pager" aria-label="Weitere Artikel">
            ${prev ? `<a class="prev" href="${prev.url}"><small>${icon('arrow-left', { size: 13 })} Vorheriger Artikel</small><strong>${escapeHtml(prev.article.title)}</strong></a>` : ''}
            ${next ? `<a class="next" href="${next.url}"><small>Nächster Artikel ${icon('arrow-right', { size: 13 })}</small><strong>${escapeHtml(next.article.title)}</strong></a>` : ''}
          </nav>
        </footer>
        ${footer()}
      </article>

      ${headings.length > 1 ? `<aside class="toc" aria-label="Inhaltsverzeichnis">
        <div class="toc-title">${icon('list', { size: 14 })} Auf dieser Seite</div>
        <ul>${tocItems}</ul>
      </aside>` : ''}
    </div>`;

  setupCopyButtons(main);
  hydrateImages(main);
  setupScrollSpy(main);
  rememberVisit(entry.key);
  return { title: a.title, key: entry.key, catId: entry.category.id };
}

function setupCopyButtons(root) {
  $$('[data-copy]', root).forEach((btn) => btn.addEventListener('click', async () => {
    const code = btn.closest('.code-block').querySelector('code').innerText;
    try {
      await navigator.clipboard.writeText(code);
      btn.classList.add('copied');
      btn.innerHTML = `${icon('check', { size: 14 })}<span>Kopiert</span>`;
      setTimeout(() => {
        btn.classList.remove('copied');
        btn.innerHTML = `${icon('copy', { size: 14 })}<span>Kopieren</span>`;
      }, 1800);
    } catch { /* Zwischenablage nicht verfügbar */ }
  }));
}

/** Hebt im Inhaltsverzeichnis den gerade sichtbaren Abschnitt hervor. */
let observer = null;
function setupScrollSpy(root) {
  observer?.disconnect();
  const links = $$('.toc [data-toc]', root);
  if (!links.length) return;
  const visible = new Map();
  observer = new IntersectionObserver((entries) => {
    entries.forEach((e) => visible.set(e.target.id, e.isIntersecting));
    const firstVisible = links.find((l) => visible.get(l.dataset.toc));
    if (firstVisible) links.forEach((l) => l.classList.toggle('active', l === firstVisible));
  }, { rootMargin: '-70px 0px -65% 0px' });
  links.forEach((l) => { const h = document.getElementById(l.dataset.toc); if (h) observer.observe(h); });
}

/* ---------- Suchseite ---------- */

export function renderSearchPage(main, { query, navigate }) {
  const q = query.get('q') || '';
  main.innerHTML = `
    <div class="view search-page">
      ${breadcrumbs([{ title: 'Start', url: url('/') }, { title: 'Suche' }])}
      <h1>Suche</h1>
      <div class="search-box">
        ${icon('search', { size: 20 })}
        <input type="search" id="page-search" value="${escapeHtml(q)}" placeholder="Suchbegriff eingeben …" autocomplete="off" aria-label="Suchbegriff">
      </div>
      <div class="search-results" id="page-results"></div>
    </div>`;

  const input = $('#page-search', main);
  const ui = attachSearch(input, $('#page-results', main), {
    limit: 100, showCount: true, navigate,
    // Adresszeile mitführen, damit Suchergebnisse verlinkbar sind
    onQuery: (val) => history.replaceState(null, '', url(val ? `/suche?q=${encodeURIComponent(val)}` : '/suche')),
  });
  if (q) ui.render();
  setTimeout(() => input.focus(), 50);
  return { title: q ? `Suche: ${q}` : 'Suche' };
}

/* ---------- 404 ---------- */

export function renderNotFound(main, { missingFile } = {}) {
  // Vorschläge: Wörter aus der aufgerufenen Adresse als Suchbegriff
  const guess = tokenize(stripBase(decodeURIComponent(location.pathname)).replace(/^\/wiki\//, '').replace(/[-/]/g, ' ')).join(' ');
  main.innerHTML = `
    <div class="view notfound">
      <div class="notfound-code">404</div>
      <h1>Artikel nicht gefunden</h1>
      <p>Diesen Artikel gibt es (noch) nicht. Vielleicht wurde er umbenannt oder verschoben.</p>
      ${missingFile ? `<p><small>Technischer Hinweis: Die Datei <code>${escapeHtml(missingFile)}</code> fehlt.</small></p>` : ''}
      <div class="notfound-actions">
        <a class="btn btn-primary" href="${url('/')}">${icon('house', { size: 16 })} Zur Startseite</a>
        <a class="btn" href="${url('/suche')}${guess ? `?q=${encodeURIComponent(guess)}` : ''}">${icon('search', { size: 16 })} ${guess ? `Nach „${escapeHtml(guess)}“ suchen` : 'Wiki durchsuchen'}</a>
      </div>
    </div>`;
  return { title: 'Nicht gefunden', notFound: true };
}
