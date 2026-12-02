/**
 * app.js – Einstiegspunkt der Wiki-App.
 *
 * Aufgaben:
 *  - wiki.json laden und Seitenleiste aufbauen
 *  - Router: Adresse (URL) → passende View (Startseite, Kategorie, Artikel, Suche, 404)
 *  - Klicks auf interne Links abfangen (kein Neuladen der Seite)
 *  - Such-Dialog (Strg/⌘+K oder "/"), Dark Mode, mobiles Menü
 *
 * URL-Schema:
 *   /                          Startseite
 *   /wiki/<kategorie>          Kategorie-Übersicht
 *   /wiki/<kategorie>/<artikel> Artikel
 *   /suche?q=…                 Suchergebnisse
 * Netlify leitet /wiki/* und /suche auf index.html um (siehe netlify.toml).
 */
import { loadManifest, getManifest } from './store.js';
import { renderSidebar, setActive } from './sidebar.js';
import { renderHome, renderCategory, renderArticle, renderSearchPage, renderNotFound } from './views.js';
import { attachSearch } from './search-ui.js';
import { icon } from './icons.js';
import { $, $$, storage, escapeHtml } from './utils.js';
import { CONFIG, url, stripBase } from './config.js';
import { detectMode, unlock, unlockFromStorage, lockAgain } from './content-crypto.js';

const main = $('#main');
const nav = $('#nav');

/* ---------- Router ---------- */

const ROUTES = [
  { pattern: /^\/$/, view: renderHome },
  { pattern: /^\/suche\/?$/, view: renderSearchPage },
  { pattern: /^\/wiki\/(?<cat>[\w-]+)\/?$/, view: renderCategory },
  { pattern: /^\/wiki\/(?<cat>[\w-]+)\/(?<article>[\w-]+)\/?$/, view: renderArticle },
];

let renderToken = 0;

async function route() {
  const token = ++renderToken;
  const path = stripBase(decodeURIComponent(location.pathname));
  const match = ROUTES.map((r) => ({ r, m: path.match(r.pattern) })).find((x) => x.m);
  const ctx = {
    params: match?.m.groups || {},
    query: new URLSearchParams(location.search),
    navigate,
  };

  const result = match ? await match.r.view(main, ctx) : renderNotFound(main);
  if (token !== renderToken) return; // inzwischen wurde schon weiter navigiert

  const siteTitle = getManifest().site?.title || 'Wiki';
  document.title = result?.title ? `${result.title} · ${siteTitle}` : siteTitle;
  setActive(nav, { key: result?.key, catId: result?.catId });
  closeNav();

  // Zu einem Abschnitt springen (#anker) oder nach oben
  if (location.hash) {
    document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
  } else {
    window.scrollTo(0, 0);
  }
}

export function navigate(url, { replace = false } = {}) {
  const target = new URL(url, location.origin);
  if (target.href === location.href) return;
  history[replace ? 'replaceState' : 'pushState'](null, '', target.pathname + target.search + target.hash);
  route();
}

/** Fängt Klicks auf interne Links ab, damit die Seite nicht neu lädt. */
function interceptLinks() {
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (a.target === '_blank' || a.hasAttribute('download') || a.hasAttribute('data-external')) return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin) return;
    if (/^\/(content|assets|bearbeiten)\//.test(stripBase(url.pathname))) return; // Dateien normal öffnen

    // Reiner Sprung innerhalb der Seite
    if (url.pathname === location.pathname && url.search === location.search && url.hash) {
      e.preventDefault();
      history.replaceState(null, '', url.hash);
      document.getElementById(decodeURIComponent(url.hash.slice(1)))?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    e.preventDefault();
    closeModal();
    navigate(url.href);
  });
  window.addEventListener('popstate', route);
}

/* ---------- Such-Dialog ---------- */

const modal = $('#search-modal');
const modalInput = $('#modal-search-input');
let lastFocus = null;

function openModal() {
  lastFocus = document.activeElement;
  modal.hidden = false;
  modalInput.select();
  modalInput.focus();
}
function closeModal() {
  if (modal.hidden) return;
  modal.hidden = true;
  lastFocus?.focus?.();
}

function setupSearchModal() {
  attachSearch(modalInput, $('#modal-search-results'), {
    navigate: (url) => { closeModal(); navigate(url); },
    onEscape: closeModal,
  });
  $('#search-trigger').addEventListener('click', openModal);
  modal.addEventListener('click', (e) => { if (e.target.closest('[data-close-modal]')) closeModal(); });

  document.addEventListener('keydown', (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
    if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      modal.hidden ? openModal() : closeModal();
    } else if (e.key === '/' && !typing) {
      e.preventDefault();
      openModal();
    } else if (e.key === 'Escape') {
      closeModal();
      closeNav();
    }
  });

  if (/Mac|iPhone|iPad/.test(navigator.platform)) $('#search-trigger .kbd').textContent = '⌘ K';
}

/* ---------- Dark Mode ---------- */

function setupTheme() {
  $('#theme-btn').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('wiki-theme', next); } catch { /* ignorieren */ }
  });
  // Systemwechsel übernehmen, solange der Nutzer nichts selbst gewählt hat
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    let saved = null;
    try { saved = localStorage.getItem('wiki-theme'); } catch { /* ignorieren */ }
    if (!saved) document.documentElement.dataset.theme = e.matches ? 'dark' : 'light';
  });
}

/* ---------- Mobiles Menü ---------- */

function openNav() { document.body.classList.add('nav-open'); $('#menu-btn').setAttribute('aria-expanded', 'true'); }
function closeNav() { document.body.classList.remove('nav-open'); $('#menu-btn').setAttribute('aria-expanded', 'false'); }

function setupMobileNav() {
  $('#menu-btn').addEventListener('click', () =>
    document.body.classList.contains('nav-open') ? closeNav() : openNav());
  $('#sidebar-overlay').addEventListener('click', closeNav);
}

/* ---------- Anmeldung (nur Anzeige) ---------- */

/**
 * Zeigt den angemeldeten Nutzer an, sobald serverseitiger Schutz eingerichtet ist.
 * Schützt selbst NICHTS – siehe docs/ZUGANGSSCHUTZ.md.
 */
async function setupUser() {
  if (!CONFIG.auth.enabled) return;
  try {
    const res = await fetch(CONFIG.auth.sessionEndpoint, { credentials: 'same-origin' });
    if (!res.ok) return;
    const user = await res.json();
    const slot = $('#user-slot');
    slot.innerHTML = `${icon('users', { size: 16 })}<span>${escapeHtml(user.name || user.email || '')}</span>
      <a href="${CONFIG.auth.logoutUrl}">Abmelden</a>`;
    slot.hidden = false;
  } catch { /* nicht angemeldet oder Endpunkt fehlt */ }
}

/* ---------- Passwort-Anmeldung ---------- */

/** Zeigt die Anmeldeseite und wartet, bis das richtige Passwort eingegeben wurde. */
function showLock() {
  const lock = $('#lock');
  const form = $('#lock-form');
  const input = $('#lock-password');
  const err = $('#lock-error');
  const btn = $('#lock-submit');
  lock.hidden = false;
  document.body.classList.add('locked');
  setTimeout(() => input.focus(), 50);

  return new Promise((resolve) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      err.hidden = true;
      btn.disabled = true;
      btn.textContent = 'Wird geprüft …';
      try {
        await unlock(input.value, $('#lock-remember').checked);
        input.value = '';
        lock.hidden = true;
        document.body.classList.remove('locked');
        resolve();
      } catch (ex) {
        err.textContent = ex.message;
        err.hidden = false;
        input.select();
      } finally {
        btn.disabled = false;
        btn.textContent = 'Anmelden';
      }
    });
  });
}

/* ---------- Start ---------- */

async function init() {
  // Statische Icons in index.html einsetzen (<span data-icon="search">)
  $$('[data-icon]').forEach((el) => { el.innerHTML = icon(el.dataset.icon, { size: 18 }); });
  setupTheme();
  setupMobileNav();

  // Passwortschutz: Ist das Wiki verschlüsselt veröffentlicht, erst entsperren
  if ((await detectMode()) === 'encrypted') {
    if (!(await unlockFromStorage())) await showLock();
    const btn = $('#lock-btn');
    btn.hidden = false;
    btn.addEventListener('click', () => { lockAgain(); location.reload(); });
  }

  try {
    const m = await loadManifest();
    $('#brand-title').textContent = m.site?.title || 'Wiki';
    $('#brand-subtitle').textContent = m.site?.subtitle || '';
  } catch (err) {
    console.error(err);
    main.innerHTML = `<div class="view notfound"><h1>Wiki konnte nicht geladen werden</h1>
      <p>Die Datei <code>${CONFIG.manifestUrl}</code> fehlt oder enthält einen Fehler.</p></div>`;
    return;
  }

  renderSidebar(nav);
  setupSearchModal();
  interceptLinks();
  setupUser();
  await route();
}

init();
