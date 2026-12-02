/**
 * utils.js – Kleine Hilfsfunktionen, die überall gebraucht werden.
 */

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/** Schützt Text vor HTML-Einschleusung, bevor er in innerHTML landet. */
export function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** "Über uns & Kontakt" → "ueber-uns-kontakt" (für Überschriften-Anker) */
export function slugify(text = '') {
  return text.toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'abschnitt';
}

/**
 * Normalisiert Text für die Suche (klein, ohne Akzente/Umlaute-Punkte)
 * und liefert zusätzlich eine Positions-Tabelle zurück zum Originaltext,
 * damit Treffer im Original markiert werden können.
 */
export function normalizeWithMap(str = '') {
  let out = '';
  const map = [];
  for (let i = 0; i < str.length; i++) {
    const ch = str[i].toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    for (const c of ch) { out += c; map.push(i); }
  }
  return { text: out, map };
}
export const normalize = (str) => normalizeWithMap(str).text;

/** Sicherer Zugriff auf localStorage (z. B. im privaten Modus gesperrt). */
export const storage = {
  get(key, fallback = null) {
    try { const v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); }
    catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignorieren */ }
  },
};

export function debounce(fn, ms = 150) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

/** "2026-11-20" → "20. November 2026" */
export function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso + 'T00:00:00');
  return isNaN(d) ? iso : d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
}
