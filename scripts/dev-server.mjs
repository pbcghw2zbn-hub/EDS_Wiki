#!/usr/bin/env node
/**
 * dev-server.mjs – Kleiner lokaler Testserver ohne Abhängigkeiten.
 *
 *   npm run dev      →  http://localhost:8080
 *
 * Verhält sich wie Netlify: /wiki/* und /suche liefern index.html,
 * unbekannte Adressen liefern 404.html.
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../public/', import.meta.url));
const PORT = Number(process.env.PORT) || 8080;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.gif': 'image/gif', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
};

async function send(res, file, status = 200) {
  const body = await readFile(file);
  res.writeHead(status, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  res.end(body);
}

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const safe = normalize(path).replace(/^(\.\.[/\\])+/, '');
  try {
    if (path === '/suche' || path.startsWith('/wiki/')) return await send(res, join(ROOT, 'index.html'));
    let file = join(ROOT, safe);
    if (!file.startsWith(ROOT)) throw new Error('outside');
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
    return await send(res, file);
  } catch {
    return send(res, join(ROOT, '404.html'), 404).catch(() => { res.writeHead(404); res.end('404'); });
  }
}).listen(PORT, () => console.log(`Schul-Wiki läuft auf http://localhost:${PORT}`));
