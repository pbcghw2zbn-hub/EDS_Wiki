/**
 * sidebar.js – Baut die Seitenleiste aus wiki.json.
 * Kategorien sind aufklappbar; der Zustand wird im Browser gespeichert.
 */
import { getCategories } from './store.js';
import { escapeHtml, storage, $, $$ } from './utils.js';
import { icon } from './icons.js';
import { url } from './config.js';

const STORAGE_KEY = 'wiki-nav-open';

export function renderSidebar(container) {
  const open = new Set(storage.get(STORAGE_KEY, []));

  const renderList = (catId, list = []) => `
    <ul class="nav-list">
      ${list.map((a) => `
        <li>
          <a href="${url(`/wiki/${catId}/${a.id}`)}" data-key="${catId}/${a.id}">${escapeHtml(a.title)}</a>
          ${a.children?.length ? renderList(catId, a.children) : ''}
        </li>`).join('')}
    </ul>`;

  container.innerHTML = `
    <a href="${url('/')}" class="nav-home" data-key="__home">${icon('house', { size: 16 })} Startseite</a>
    <div class="nav-label">Kategorien</div>
    ${getCategories().map((cat) => `
      <div class="nav-group ${open.has(cat.id) ? 'open' : ''}" data-cat="${cat.id}">
        <button class="nav-group-toggle" type="button" aria-expanded="${open.has(cat.id)}">
          <span class="nav-cat-icon">${icon(cat.icon || 'file-text', { size: 16 })}</span>
          <span class="nav-title">${escapeHtml(cat.title)}</span>
          ${icon('chevron-right', { size: 15, cls: 'chevron' })}
        </button>
        <div class="nav-group-body">
          ${renderList(cat.id, cat.articles)}
        </div>
      </div>`).join('')}
  `;

  container.addEventListener('click', (e) => {
    const btn = e.target.closest('.nav-group-toggle');
    if (!btn) return;
    const group = btn.parentElement;
    const isOpen = group.classList.toggle('open');
    btn.setAttribute('aria-expanded', isOpen);
    const ids = $$('.nav-group.open', container).map((g) => g.dataset.cat);
    storage.set(STORAGE_KEY, ids);
  });
}

/** Markiert den aktuellen Artikel und klappt seine Kategorie auf. */
export function setActive(container, { key = null, catId = null } = {}) {
  $$('a.active', container).forEach((a) => { a.classList.remove('active'); a.removeAttribute('aria-current'); });
  if (key) {
    const link = $(`a[data-key="${CSS.escape(key)}"]`, container);
    link?.classList.add('active');
    link?.setAttribute('aria-current', 'page');
  }
  if (catId) {
    const group = $(`.nav-group[data-cat="${CSS.escape(catId)}"]`, container);
    if (group && !group.classList.contains('open')) {
      group.classList.add('open');
      group.querySelector('.nav-group-toggle').setAttribute('aria-expanded', 'true');
    }
    // aktiven Link in den sichtbaren Bereich der Leiste holen
    requestAnimationFrame(() => $('a.active', container)?.scrollIntoView({ block: 'nearest' }));
  }
}
