/**
 * content-crypto.js – Lädt Wiki-Inhalte, bei Bedarf verschlüsselt.
 *
 * Zwei Betriebsarten (wird automatisch erkannt):
 *  - "plain":     Inhalte liegen offen unter /content/ (lokal, Netlify ohne Passwort)
 *  - "encrypted": Beim Veröffentlichen hat scripts/build-pages.mjs alle Dateien aus
 *                 /content/ mit dem Wiki-Passwort verschlüsselt und unter /c/ abgelegt.
 *                 Erkennbar an /c/meta.json.
 *
 * Verfahren (Web Crypto API, im Browser eingebaut):
 *  - Schlüssel aus Passwort: PBKDF2-SHA256, 600.000 Durchläufe, zufälliges Salz
 *    → 64 Byte: 32 Byte AES-256-GCM-Schlüssel + 32 Byte HMAC-Schlüssel
 *  - Dateien: AES-256-GCM (Inhalt + Echtheitsprüfung), Datei = IV(12) | Chiffre | Tag
 *  - Dateinamen: HMAC-SHA256 des Pfads → verrät keine Artikelnamen
 *
 * Ohne Passwort sind die Dateien unter /c/ nur unlesbarer Datensalat.
 * Das Passwort selbst steht nirgends im Code (GitHub-Secret WIKI_PASSWORD).
 */
import { url, stripBase } from './config.js';

const KEY_STORE = 'wiki-key';
const enc = new TextEncoder();
let mode = null;      // 'plain' | 'encrypted'
let meta = null;      // { v, salt, iterations, check }
let aesKey = null;
let macKey = null;

const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const toB64 = (bytes) => { let s = ''; bytes.forEach((b) => { s += String.fromCharCode(b); }); return btoa(s); };
const toHex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');

/** Prüft einmalig, ob das Wiki verschlüsselt veröffentlicht wurde. */
export async function detectMode() {
  if (mode) return mode;
  try {
    const res = await fetch(url('/c/meta.json'), { cache: 'no-cache' });
    if (res.ok) { meta = await res.json(); mode = 'encrypted'; } else mode = 'plain';
  } catch { mode = 'plain'; }
  return mode;
}
export const isEncrypted = () => mode === 'encrypted';
export const isUnlocked = () => mode === 'plain' || !!aesKey;

async function useBits(bits) {
  aesKey = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['decrypt']);
  macKey = await crypto.subtle.importKey('raw', bits.slice(32, 64), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
}

async function decrypt(data) {
  const bytes = new Uint8Array(data);
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, aesKey, bytes.slice(12)));
}

async function checkKey() {
  try { await decrypt(fromB64(meta.check)); return true; }
  catch { aesKey = null; macKey = null; return false; }
}

function storage(remember) { return remember ? localStorage : sessionStorage; }
function clearStored() { try { localStorage.removeItem(KEY_STORE); sessionStorage.removeItem(KEY_STORE); } catch { /* ignorieren */ } }

/** Entsperrt mit Passwort. Wirft einen Fehler bei falschem Passwort. */
export async function unlock(password, remember = false) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromB64(meta.salt), iterations: meta.iterations }, base, 512));
  await useBits(bits);
  if (!(await checkKey())) throw new Error('Das Passwort ist leider falsch.');
  clearStored();
  try { storage(remember).setItem(KEY_STORE, JSON.stringify({ salt: meta.salt, bits: toB64(bits) })); } catch { /* ignorieren */ }
}

/** Versucht einen gespeicherten Schlüssel (bleibt nach Passwortwechsel automatisch ungültig). */
export async function unlockFromStorage() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY_STORE) || sessionStorage.getItem(KEY_STORE) || 'null'); } catch { /* ignorieren */ }
  if (!saved || saved.salt !== meta.salt) { clearStored(); return false; }
  await useBits(fromB64(saved.bits));
  if (await checkKey()) return true;
  clearStored();
  return false;
}

export function lockAgain() { clearStored(); aesKey = null; macKey = null; }

/** Lädt eine Datei als Bytes. sitePath z. B. url('/content/wiki.json') */
export async function fetchBytes(sitePath) {
  if (mode !== 'encrypted') {
    const res = await fetch(sitePath, { cache: 'no-cache' });
    if (!res.ok) throw Object.assign(new Error(`Datei fehlt: ${sitePath}`), { status: res.status });
    return new Uint8Array(await res.arrayBuffer());
  }
  const rel = decodeURIComponent(stripBase(new URL(sitePath, location.origin).pathname)).replace(/^\//, '');
  const name = toHex(await crypto.subtle.sign('HMAC', macKey, enc.encode(rel))).slice(0, 32);
  const res = await fetch(url(`/c/${name}`), { cache: 'no-cache' });
  if (!res.ok) throw Object.assign(new Error(`Datei fehlt: ${rel}`), { status: res.status });
  return decrypt(await res.arrayBuffer());
}

export async function fetchText(sitePath) {
  return new TextDecoder().decode(await fetchBytes(sitePath));
}

const MIME = { svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };

/** Ersetzt verschlüsselte Bilder in einem Bereich durch entschlüsselte Blob-Adressen. */
export async function hydrateImages(root) {
  if (mode !== 'encrypted') return;
  await Promise.all(Array.from(root.querySelectorAll('img[data-src]')).map(async (img) => {
    const src = img.dataset.src;
    if (!stripBase(src).startsWith('/content/')) return;
    try {
      const bytes = await fetchBytes(src);
      const ext = (src.match(/\.(\w+)$/)?.[1] || '').toLowerCase();
      img.src = URL.createObjectURL(new Blob([bytes], { type: MIME[ext] || 'application/octet-stream' }));
    } catch { img.alt = `[Bild fehlt: ${img.alt || src}]`; }
  }));
}
