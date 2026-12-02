/**
 * editor.js – Bearbeitungsmodus des Wikis (/bearbeiten)
 *
 * Funktionsweise:
 *  1. Anmeldung mit einem persönlichen GitHub-Zugangsschlüssel (Fine-grained Token).
 *     GitHub prüft serverseitig, ob der Schlüssel Schreibrechte auf das Repository hat.
 *  2. Artikel und wiki.json werden direkt aus dem Repository gelesen (immer aktueller Stand).
 *  3. "Speichern" schreibt die Änderungen als Commit ins Repository.
 *     Netlify (falls verbunden) veröffentlicht sie danach automatisch.
 *
 * Es gibt hier KEIN eigenes Passwort im Code – ohne gültigen Schlüssel kann
 * niemand etwas ändern, auch wenn er diese Seite aufruft.
 */
import { CONFIG, url, stripBase } from '../config.js';
import { GitHubClient, bytesToBase64 } from './github.js';
import { renderMarkdown } from '../markdown.js';
import { icon, ICONS } from '../icons.js';
import { $, $$, escapeHtml, slugify, debounce, storage } from '../utils.js';

const GH = CONFIG.github;
const ROOT = GH.contentRoot ? `${GH.contentRoot}/` : '';
const MANIFEST_FILE = `${ROOT}content/wiki.json`;
const ARTICLE_DIR = `${ROOT}content/artikel`;
const IMAGE_DIR = `${ROOT}content/bilder`;
const TOKEN_KEY = 'wiki-editor-token';
const VIEW_KEY = 'wiki-editor-view';
const MAX_IMAGE_MB = 5;

const state = {
  client: null,
  manifest: null,
  manifestSha: null,
  current: null,   // { cat, article, parents, list, file, sha, isNew, metaBefore }
  dirty: false,
  saving: false,
  blobImages: new Map(), // frisch hochgeladene Bilder für die Vorschau
};

const today = () => new Date().toISOString().slice(0, 10);

/* =====================================================================
   Anmeldung
   ===================================================================== */

function getStoredToken() {
  try { return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY); } catch { return null; }
}
function storeToken(token, remember) {
  try {
    (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
    (remember ? sessionStorage : localStorage).removeItem(TOKEN_KEY);
  } catch { /* ignorieren */ }
}
function clearToken() {
  try { localStorage.removeItem(TOKEN_KEY); sessionStorage.removeItem(TOKEN_KEY); } catch { /* ignorieren */ }
}

async function login(token, remember) {
  const client = new GitHubClient({ owner: GH.owner, repo: GH.repo, branch: GH.branch, token: token.trim() });
  const { user, canPush } = await client.verify();
  if (!canPush) throw new Error('Dieser Schlüssel darf das Repository nur lesen. Bitte „Contents: Read and write“ aktivieren.');
  storeToken(token.trim(), remember);
  state.client = client;

  $('#ed-user').innerHTML = `${icon('users', { size: 16 })}<span class="hide-sm">${escapeHtml(user.name || user.login)}</span>`;
  $('#ed-user').hidden = false;
  $('#ed-logout').hidden = false;
  await loadManifest();
  $('#ed-login').hidden = true;
  $('#ed-app').hidden = false;

  const wanted = new URLSearchParams(location.search).get('artikel');
  if (wanted) {
    const [catId, artId] = wanted.split('/');
    openArticle(catId, artId);
  }
}

function showLogin(error) {
  $('#ed-app').hidden = true;
  $('#ed-login').hidden = false;
  $('#ed-repo-name').textContent = `${GH.owner}/${GH.repo}`;
  $('#ed-repo-short').textContent = GH.repo;
  // Vorausgefülltes GitHub-Formular (Name, Konto, 90 Tage, Schreibrecht auf Inhalte)
  const params = new URLSearchParams({
    name: `Schul-Wiki ${new Date().toLocaleDateString('de-DE')}`,
    description: `Bearbeitungsmodus ${GH.repo}`,
    target_name: GH.owner,
    expires_in: '90',
    contents: 'write',
  });
  $('#ed-create-token').href = `https://github.com/settings/personal-access-tokens/new?${params}`;
  const err = $('#ed-login-error');
  err.hidden = !error;
  err.textContent = error || '';
  $('#ed-token').focus();
}

function setupLogin() {
  $('#ed-login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#ed-login-btn');
    btn.disabled = true;
    btn.textContent = 'Wird geprüft …';
    try {
      await login($('#ed-token').value, $('#ed-remember').checked);
      $('#ed-token').value = '';
    } catch (err) {
      showLogin(err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Anmelden';
    }
  });

  $('#ed-logout').addEventListener('click', async () => {
    if (state.dirty && !(await ask({ title: 'Abmelden?', text: 'Ungespeicherte Änderungen gehen verloren.', ok: 'Abmelden' }))) return;
    state.dirty = false;
    clearToken();
    location.href = url('/bearbeiten/');
  });
}

/* =====================================================================
   wiki.json & Artikelliste
   ===================================================================== */

async function loadManifest() {
  const f = await state.client.readFile(MANIFEST_FILE);
  if (!f) throw new Error(`${MANIFEST_FILE} wurde im Repository nicht gefunden.`);
  state.manifest = JSON.parse(f.text);
  state.manifestSha = f.sha;
  renderList();
}

async function saveManifest(message) {
  const text = JSON.stringify(state.manifest, null, 2) + '\n';
  state.manifestSha = await state.client.writeFile(MANIFEST_FILE, { text, sha: state.manifestSha, message });
}

/** Sucht einen Artikel und liefert Kategorie, Eltern und die Liste, in der er steht. */
function findArticle(catId, artId) {
  const cat = state.manifest.categories.find((c) => c.id === catId);
  if (!cat) return null;
  let found = null;
  const walk = (list, parents) => {
    for (const a of list || []) {
      if (found) return;
      if (a.id === artId) { found = { cat, article: a, parents, list }; return; }
      walk(a.children, [...parents, a]);
    }
  };
  walk(cat.articles, []);
  return found;
}

/** Alle Artikel einer Kategorie als flache Liste [{ article, depth }] */
function flatArticles(cat) {
  const out = [];
  const walk = (list, depth) => (list || []).forEach((a) => { out.push({ article: a, depth }); walk(a.children, depth + 1); });
  walk(cat.articles, 0);
  return out;
}

function renderList() {
  const q = $('#ed-filter').value.trim().toLowerCase();
  const cur = state.current;
  $('#ed-list').innerHTML = state.manifest.categories.map((cat) => {
    const items = flatArticles(cat).filter(({ article }) => !q || article.title.toLowerCase().includes(q));
    if (q && !items.length) return '';
    return `<div class="ed-cat">
      <div class="ed-cat-title">${icon(cat.icon || 'file-text', { size: 15 })}<span>${escapeHtml(cat.title)}</span></div>
      <ul>${items.map(({ article, depth }) => `
        <li><button type="button" class="ed-item ${cur && cur.cat.id === cat.id && cur.article === article ? 'active' : ''}"
          style="padding-left:${12 + depth * 14}px" data-cat="${cat.id}" data-id="${article.id}">
          ${escapeHtml(article.title)}</button></li>`).join('') || '<li class="ed-none">Noch keine Artikel</li>'}
      </ul></div>`;
  }).join('');
}

function setupList() {
  $('#ed-list').addEventListener('click', (e) => {
    const b = e.target.closest('.ed-item');
    if (b) openArticle(b.dataset.cat, b.dataset.id);
  });
  $('#ed-filter').addEventListener('input', renderList);
}

/* =====================================================================
   Artikel öffnen & bearbeiten
   ===================================================================== */

const metaOf = (a) => JSON.stringify({ t: a.title, d: a.description || '', g: a.tags || [] });

async function confirmLeave() {
  if (!state.dirty) return true;
  const ok = await ask({ title: 'Änderungen verwerfen?', text: 'Der aktuelle Artikel hat ungespeicherte Änderungen.', ok: 'Verwerfen' });
  if (ok) discardCurrent();
  return ok;
}

/** Entfernt einen neu angelegten, nie gespeicherten Artikel wieder aus der Liste. */
function discardCurrent() {
  const c = state.current;
  if (c?.isNew) {
    const i = c.list.indexOf(c.article);
    if (i !== -1) c.list.splice(i, 1);
    renderList();
  }
  state.dirty = false;
}

async function openArticle(catId, artId) {
  if (state.current && state.current.cat.id === catId && state.current.article.id === artId) return;
  if (!(await confirmLeave())) return;
  const found = findArticle(catId, artId);
  if (!found) { toast('Artikel nicht gefunden.', 'error'); return; }

  const file = `${ARTICLE_DIR}/${found.article.file || `${catId}/${artId}.md`}`;
  setStatus('Wird geladen …');
  let data;
  try { data = await state.client.readFile(file); }
  catch (err) { toast(err.message, 'error'); setStatus(''); return; }

  state.current = { ...found, file, sha: data?.sha || null, isNew: false, metaBefore: metaOf(found.article) };
  fillEditor(data?.text ?? '');
  history.replaceState(null, '', url(`/bearbeiten/?artikel=${catId}/${artId}`));
}

function fillEditor(text) {
  const { cat, article, parents, file } = state.current;
  $('#ed-empty').hidden = true;
  $('#ed-editor').hidden = false;
  $('#ed-title').value = article.title || '';
  $('#ed-desc').value = article.description || '';
  $('#ed-tags').value = (article.tags || []).join(', ');
  $('#ed-text').value = text;
  $('#ed-message').value = '';
  $('#ed-path').innerHTML = `
    ${[cat.title, ...parents.map((p) => p.title), article.title].map(escapeHtml).join(` ${icon('chevron-right', { size: 12 })} `)}
    <span class="ed-file">${escapeHtml(file)}${article.updated ? ` · Stand ${escapeHtml(article.updated)}` : ''}</span>`;
  $('#ed-to-wiki').href = url(`/wiki/${cat.id}/${article.id}`);
  state.dirty = !!state.current.isNew;
  setStatus(state.dirty ? 'Neu – noch nicht gespeichert' : '');
  renderList();
  renderPreview();
}

const renderPreview = debounce(() => {
  if (!state.current) return;
  const { html } = renderMarkdown($('#ed-text').value, url(state.current.file.replace(new RegExp(`^${ROOT}`), '')));
  const prev = $('#ed-preview');
  prev.innerHTML = html;
  // gerade hochgeladene Bilder sind noch nicht veröffentlicht → lokal anzeigen
  // Bilder direkt aus dem Repository laden (online liegen sie ggf. nur verschlüsselt)
  $$('img', prev).forEach(async (img) => {
    const src = img.getAttribute('src') || '';
    if (!state.blobImages.has(src)) {
      const rel = stripBase(src);
      if (!rel.startsWith('/content/')) return;
      state.blobImages.set(src, null); // nur einmal laden
      try {
        const b64 = await state.client.readBase64(ROOT + rel.slice(1));
        if (!b64) return;
        const ext = (rel.match(/\.(\w+)$/)?.[1] || 'png').toLowerCase();
        const type = { svg: 'image/svg+xml', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' }[ext] || 'image/png';
        state.blobImages.set(src, `data:${type};base64,${b64}`);
      } catch { return; }
    }
    const data = state.blobImages.get(src);
    if (data) img.src = data;
  });
}, 150);

function setupEditorFields() {
  ['#ed-title', '#ed-desc', '#ed-tags', '#ed-text'].forEach((sel) =>
    $(sel).addEventListener('input', () => {
      state.dirty = true;
      setStatus('Ungespeicherte Änderungen');
      if (sel === '#ed-text') renderPreview();
    }));

  window.addEventListener('beforeunload', (e) => { if (state.dirty) { e.preventDefault(); e.returnValue = ''; } });

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
  });

  // Ansicht: Schreiben / Geteilt / Vorschau
  const setView = (v) => {
    $('#ed-panes').className = `ed-panes view-${v}`;
    $$('.ed-tabs button').forEach((b) => b.classList.toggle('active', b.dataset.view === v));
    if (v !== 'write') renderPreview();
    storage.set(VIEW_KEY, v);
  };
  $$('.ed-tabs button').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));
  const small = window.matchMedia('(max-width: 900px)').matches;
  const saved = storage.get(VIEW_KEY, small ? 'write' : 'split');
  setView(small && saved === 'split' ? 'write' : saved);
}

/* =====================================================================
   Formatierungs-Werkzeugleiste
   ===================================================================== */

function insert(textarea, { before = '', after = '', placeholder = '', linePrefix = null, block = null }) {
  const { selectionStart: s, selectionEnd: e, value } = textarea;
  const sel = value.slice(s, e);
  textarea.focus();
  if (block) {
    const needNl = s > 0 && value[s - 1] !== '\n' ? '\n\n' : '';
    textarea.setRangeText(needNl + block + '\n', s, e, 'end');
  } else if (linePrefix) {
    const lineStart = value.lastIndexOf('\n', s - 1) + 1;
    const lines = value.slice(lineStart, e).split('\n');
    const out = lines.map((l, i) => (typeof linePrefix === 'function' ? linePrefix(i) : linePrefix) + l.replace(/^(#{1,6} |[-*] |\d+\. )/, '')).join('\n');
    textarea.setRangeText(out, lineStart, e, 'end');
  } else {
    const text = sel || placeholder;
    textarea.setRangeText(before + text + after, s, e, 'select');
    textarea.setSelectionRange(s + before.length, s + before.length + text.length);
  }
  textarea.dispatchEvent(new Event('input'));
}

const FORMATS = {
  h2: { linePrefix: '## ' },
  h3: { linePrefix: '### ' },
  bold: { before: '**', after: '**', placeholder: 'fetter Text' },
  italic: { before: '*', after: '*', placeholder: 'kursiver Text' },
  ul: { linePrefix: '- ' },
  ol: { linePrefix: (i) => `${i + 1}. ` },
  link: { before: '[', after: '](https://)', placeholder: 'Linktext' },
  table: { block: '| Spalte 1 | Spalte 2 |\n|---|---|\n| Inhalt | Inhalt |' },
  code: { block: '```text\nCode hier einfügen\n```' },
  tip: { block: '> [!TIPP]\n> Hinweistext' },
};

function setupToolbar() {
  const ta = $('#ed-text');
  $('#ed-toolbar').addEventListener('click', (e) => {
    const b = e.target.closest('[data-fmt]');
    if (!b) return;
    if (b.dataset.fmt === 'image') $('#ed-image-input').click();
    else insert(ta, FORMATS[b.dataset.fmt]);
  });
  ta.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    if (e.key.toLowerCase() === 'b') { e.preventDefault(); insert(ta, FORMATS.bold); }
    if (e.key.toLowerCase() === 'i') { e.preventDefault(); insert(ta, FORMATS.italic); }
  });
  $('#ed-image-input').addEventListener('change', (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (file) uploadImage(file);
  });
}

async function uploadImage(file) {
  if (file.size > MAX_IMAGE_MB * 1024 * 1024) { toast(`Bild ist größer als ${MAX_IMAGE_MB} MB. Bitte vorher verkleinern.`, 'error'); return; }
  const ext = (file.name.match(/\.(\w+)$/)?.[1] || 'png').toLowerCase();
  const name = `${slugify(file.name.replace(/\.\w+$/, ''))}-${Date.now().toString(36)}.${ext}`;
  setStatus('Bild wird hochgeladen …');
  try {
    const base64 = bytesToBase64(await file.arrayBuffer());
    await state.client.writeFile(`${IMAGE_DIR}/${name}`, { base64, message: `Wiki: Bild ${name} hochgeladen` });
    state.blobImages.set(url(`/content/bilder/${name}`), URL.createObjectURL(file));
    const alt = file.name.replace(/\.\w+$/, '').replace(/[-_]+/g, ' ');
    insert($('#ed-text'), { block: `![${alt}](../../bilder/${name} "Bildunterschrift")` });
    toast('Bild hochgeladen und eingefügt.');
    setStatus('Ungespeicherte Änderungen');
  } catch (err) {
    toast(err.message, 'error');
    setStatus(state.dirty ? 'Ungespeicherte Änderungen' : '');
  }
}

/* =====================================================================
   Speichern
   ===================================================================== */

async function save() {
  const c = state.current;
  if (!c || state.saving) return;
  const title = $('#ed-title').value.trim();
  if (!title) { toast('Bitte einen Titel eingeben.', 'error'); $('#ed-title').focus(); return; }

  state.saving = true;
  $('#ed-save').disabled = true;
  setStatus('Wird gespeichert …');

  const a = c.article;
  a.title = title;
  a.description = $('#ed-desc').value.trim();
  a.tags = $('#ed-tags').value.split(',').map((t) => t.trim()).filter(Boolean);
  a.updated = today();
  const message = $('#ed-message').value.trim() || `Wiki: „${title}“ ${c.isNew ? 'angelegt' : 'aktualisiert'}`;

  try {
    // 1. Markdown-Datei (zuerst, damit wiki.json nie auf eine fehlende Datei zeigt)
    c.sha = await state.client.writeFile(c.file, { text: $('#ed-text').value, sha: c.sha, message });
    // 2. wiki.json – immer, da sich mindestens das Datum geändert hat
    await saveManifest(message);
    c.isNew = false;
    c.metaBefore = metaOf(a);
    state.dirty = false;
    $('#ed-message').value = '';
    fillEditor($('#ed-text').value);
    setStatus(`Gespeichert um ${new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`);
    toast('Gespeichert! Das Wiki aktualisiert sich nach etwa einer Minute.');
  } catch (err) {
    setStatus('Nicht gespeichert');
    toast(err.message, 'error');
  } finally {
    state.saving = false;
    $('#ed-save').disabled = false;
  }
}

/* =====================================================================
   Neuer Artikel / neue Kategorie
   ===================================================================== */

async function newArticleDialog() {
  if (!(await confirmLeave())) return;
  const cats = state.manifest.categories;
  if (!cats.length) { toast('Bitte zuerst eine Kategorie anlegen.', 'error'); return; }
  const preselect = state.current?.cat.id || cats[0].id;

  const parentOptions = (catId) => {
    const cat = cats.find((c) => c.id === catId);
    return `<option value="">– keiner (Hauptartikel) –</option>` + flatArticles(cat)
      .map(({ article, depth }) => `<option value="${article.id}">${'  '.repeat(depth)}${escapeHtml(article.title)}</option>`).join('');
  };

  const form = openDialog(`
    <h2>${icon('file-plus', { size: 18 })} Neuer Artikel</h2>
    <label class="ed-field"><span>Titel</span><input name="title" required autofocus></label>
    <label class="ed-field"><span>Kategorie</span><select name="cat">${cats.map((c) =>
      `<option value="${c.id}" ${c.id === preselect ? 'selected' : ''}>${escapeHtml(c.title)}</option>`).join('')}</select></label>
    <label class="ed-field"><span>Unterseite von <small>(optional)</small></span><select name="parent">${parentOptions(preselect)}</select></label>
    <label class="ed-field"><span>Adresse</span><input name="id" pattern="[a-z0-9]+(-[a-z0-9]+)*" required>
      <small class="ed-hint" data-url></small></label>
    <p class="ed-error" data-error hidden></p>
    <div class="ed-dialog-actions"><button type="button" class="btn" data-close-dialog>Abbrechen</button>
      <button class="btn btn-primary">Anlegen</button></div>`);

  const f = form.elements;
  let idTouched = false;
  const updateUrl = () => { form.querySelector('[data-url]').textContent = url(`/wiki/${f.cat.value}/${f.id.value || '…'}`); };
  f.title.addEventListener('input', () => { if (!idTouched) f.id.value = slugify(f.title.value); updateUrl(); });
  f.id.addEventListener('input', () => { idTouched = true; updateUrl(); });
  f.cat.addEventListener('change', () => { f.parent.innerHTML = parentOptions(f.cat.value); updateUrl(); });
  updateUrl();

  form.onsubmit = (e) => {
    e.preventDefault();
    const cat = cats.find((c) => c.id === f.cat.value);
    const id = f.id.value.trim();
    if (findArticle(cat.id, id)) {
      const err = form.querySelector('[data-error]');
      err.textContent = 'Diese Adresse gibt es in der Kategorie schon. Bitte eine andere wählen.';
      err.hidden = false;
      return;
    }
    const article = { id, title: f.title.value.trim(), description: '', tags: [], updated: today() };
    let list = cat.articles ||= [];
    let parents = [];
    if (f.parent.value) {
      const p = findArticle(cat.id, f.parent.value);
      list = p.article.children ||= [];
      parents = [...p.parents, p.article];
    }
    list.push(article);
    closeDialog();
    state.current = { cat, article, parents, list, file: `${ARTICLE_DIR}/${cat.id}/${id}.md`, sha: null, isNew: true, metaBefore: '' };
    fillEditor('Ein bis zwei Sätze: Worum geht es und für wen ist das wichtig?\n\n## Das Wichtigste in Kürze\n\n- Punkt 1\n- Punkt 2\n\n## Ablauf\n\n1. Erster Schritt\n2. Zweiter Schritt\n');
    history.replaceState(null, '', url(`/bearbeiten/?artikel=${cat.id}/${id}`));
    $('#ed-text').focus();
  };
}

function newCategoryDialog() {
  const iconNames = Object.keys(ICONS).sort();
  const form = openDialog(`
    <h2>${icon('folder-plus', { size: 18 })} Neue Kategorie</h2>
    <label class="ed-field"><span>Name</span><input name="title" required autofocus></label>
    <label class="ed-field"><span>Kurzbeschreibung</span><input name="desc"></label>
    <label class="ed-field"><span>Symbol</span>
      <div class="ed-icon-grid">${iconNames.map((n, i) => `<label title="${n}"><input type="radio" name="icon" value="${n}" ${n === 'file-text' ? 'checked' : ''}>${icon(n, { size: 18 })}</label>`).join('')}</div></label>
    <p class="ed-error" data-error hidden></p>
    <div class="ed-dialog-actions"><button type="button" class="btn" data-close-dialog>Abbrechen</button>
      <button class="btn btn-primary">Anlegen &amp; speichern</button></div>`);

  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = form.elements;
    const id = slugify(f.title.value);
    const err = form.querySelector('[data-error]');
    if (state.manifest.categories.some((c) => c.id === id)) { err.textContent = 'Diese Kategorie gibt es schon.'; err.hidden = false; return; }
    const cat = { id, title: f.title.value.trim(), icon: f.icon.value, description: f.desc.value.trim(), articles: [] };
    state.manifest.categories.push(cat);
    try {
      await saveManifest(`Wiki: Kategorie „${cat.title}“ angelegt`);
      closeDialog();
      renderList();
      toast(`Kategorie „${cat.title}“ angelegt. Jetzt einen ersten Artikel hinzufügen.`);
    } catch (ex) {
      state.manifest.categories.pop();
      err.textContent = ex.message;
      err.hidden = false;
    }
  };
}

/* =====================================================================
   Dialoge, Status, Hinweise
   ===================================================================== */

function openDialog(html) {
  const form = $('#ed-dialog-form');
  form.innerHTML = html;
  form.onsubmit = null;
  $('#ed-dialog').onCancel = null;
  $('#ed-dialog').hidden = false;
  setTimeout(() => form.querySelector('[autofocus], input, button')?.focus(), 30);
  return form;
}
function closeDialog() { $('#ed-dialog').hidden = true; }

/** Eigener Bestätigungsdialog (statt window.confirm) */
function ask({ title, text, ok = 'OK' }) {
  return new Promise((resolve) => {
    const form = openDialog(`<h2>${escapeHtml(title)}</h2><p>${escapeHtml(text)}</p>
      <div class="ed-dialog-actions"><button type="button" class="btn" data-ask="no">Abbrechen</button>
      <button class="btn btn-primary" data-ask="yes">${escapeHtml(ok)}</button></div>`);
    const done = (v) => { closeDialog(); resolve(v); };
    form.onsubmit = (e) => { e.preventDefault(); done(true); };
    form.querySelector('[data-ask="no"]').onclick = () => done(false);
    $('#ed-dialog').onCancel = () => done(false);
  });
}

function setupDialog() {
  const dlg = $('#ed-dialog');
  dlg.addEventListener('click', (e) => {
    if (e.target.closest('[data-close-dialog]')) { dlg.onCancel?.(); dlg.onCancel = null; closeDialog(); }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !dlg.hidden) { dlg.onCancel?.(); dlg.onCancel = null; closeDialog(); }
  });
}

function setStatus(text) { $('#ed-status').textContent = text; }

let toastTimer;
function toast(msg, type = 'ok') {
  const t = $('#ed-toast');
  t.textContent = msg;
  t.className = `ed-toast show ${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), type === 'error' ? 7000 : 4000);
}

/* =====================================================================
   Start
   ===================================================================== */

function setupTheme() {
  $('#theme-btn').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('wiki-theme', next); } catch { /* ignorieren */ }
  });
}

async function init() {
  $$('[data-icon]').forEach((el) => { el.innerHTML = icon(el.dataset.icon, { size: 18 }); });
  setupTheme();
  setupLogin();
  setupList();
  setupEditorFields();
  setupToolbar();
  setupDialog();
  $('#ed-save').addEventListener('click', save);
  $('#ed-new-article').addEventListener('click', newArticleDialog);
  $('#ed-new-cat').addEventListener('click', newCategoryDialog);

  const token = getStoredToken();
  if (!token) return showLogin();
  try {
    await login(token, !!(() => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } })());
  } catch (err) {
    clearToken();
    showLogin(err.message);
  }
}

init();
