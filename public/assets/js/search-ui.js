/**
 * search-ui.js – Verbindet ein Eingabefeld mit einer Trefferliste.
 * Wird für den Such-Dialog (Strg+K), die Startseite und die Suchseite genutzt.
 * Tastatur: ↑/↓ wählen, Enter öffnen, Esc schließen.
 */
import { ensureIndex, search } from './search.js';
import { escapeHtml, debounce } from './utils.js';
import { icon } from './icons.js';
import { url } from './config.js';

/**
 * @param {HTMLInputElement} input
 * @param {HTMLElement} resultsEl
 * @param {object} opt
 *   limit       – max. Trefferzahl
 *   navigate    – function(url) zum Öffnen eines Treffers
 *   onEscape    – optional, wird bei Esc aufgerufen
 *   showCount   – Trefferanzahl anzeigen (Suchseite)
 *   onQuery     – optional, function(query) nach jeder Suche
 */
export function attachSearch(input, resultsEl, { limit = 8, navigate, onEscape, showCount = false, onQuery } = {}) {
  let selected = -1;

  const render = async () => {
    const q = input.value.trim();
    onQuery?.(q);
    if (!q) { resultsEl.innerHTML = ''; selected = -1; return; }
    if (!document.body.dataset.indexReady) resultsEl.innerHTML = `<div class="search-hint">Suche wird vorbereitet …</div>`;
    await ensureIndex();
    document.body.dataset.indexReady = '1';
    if (input.value.trim() !== q) return; // Eingabe hat sich inzwischen geändert

    const hits = search(q, limit);
    selected = -1;
    if (!hits.length) {
      resultsEl.innerHTML = `<div class="search-hint">Keine Treffer für „${escapeHtml(q)}“.</div>`;
      return;
    }
    resultsEl.innerHTML =
      (showCount ? `<div class="search-count">${hits.length} Treffer</div>` : '') +
      hits.map((h) => {
        const path = [h.entry.category.title, ...h.entry.parents.map((p) => p.article.title)];
        return `<a class="result" href="${h.entry.url}">
          <span class="result-path">${path.map(escapeHtml).join(` ${icon('chevron-right', { size: 12 })} `)}</span>
          <span class="result-title">${h.titleHtml}</span>
          <span class="result-snippet">${h.snippet}</span>
        </a>`;
      }).join('');
  };

  const debounced = debounce(render, 120);
  input.addEventListener('input', debounced);
  input.addEventListener('focus', () => ensureIndex()); // Index schon mal vorbereiten

  input.addEventListener('keydown', (e) => {
    const items = Array.from(resultsEl.querySelectorAll('.result'));
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!items.length) return;
      e.preventDefault();
      selected = (selected + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items.forEach((el, i) => el.classList.toggle('selected', i === selected));
      items[selected].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const q = input.value.trim();
      if (selected >= 0 && items[selected]) navigate(items[selected].getAttribute('href'));
      else if (items.length === 1) navigate(items[0].getAttribute('href'));
      else if (q) navigate(url(`/suche?q=${encodeURIComponent(q)}`));
    } else if (e.key === 'Escape') {
      if (onEscape) onEscape();
      else { input.value = ''; resultsEl.innerHTML = ''; }
    }
  });

  return { render };
}
