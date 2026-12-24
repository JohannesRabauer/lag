// A tiny static server for trying the game locally: npm start, then http://localhost:4173/lag/
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, normalize, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../public/', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
createServer(async (req, res) => {
  let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (!path.startsWith('/lag/')) { res.writeHead(302, { Location: '/lag/' }).end(); return; }
  path = path.slice(5) || 'index.html';
  const file = normalize(join(root, path));
  try {
    if (!file.startsWith(normalize(root))) throw new Error('outside');
    // Only here, never in the published game: a handle for trying things from the console,
    // and the bots, so that they can play the real page.
    const bots = path === 'dev/bots.js';
    let body = await readFile(bots ? fileURLToPath(new URL('bots.js', import.meta.url)) : file);
    if (bots) body = body.toString().replace('../public/js/', '../js/');
    if (path === 'js/main.js') body += '\nwindow.lag = { view, begin, handleEvents, get game() { return game; } };';
    res.writeHead(200, { 'Content-Type': (types[extname(file)] || 'application/octet-stream') + '; charset=utf-8', 'Cache-Control': 'no-store' }).end(body);
  } catch { res.writeHead(404).end('Not found'); }
}).listen(process.env.PORT || 4173, () => console.log('http://localhost:' + (process.env.PORT || 4173) + '/lag/'));
