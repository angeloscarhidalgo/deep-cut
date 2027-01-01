import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { openDb } from './db.js';
import { createGame, GameError } from './game.js';
import { LANGUAGES } from '../data/languages.js';

const FILES = { '/': ['index.html', 'text/html'], '/admin': ['admin.html', 'text/html'], '/game.js': ['game.js', 'text/javascript'], '/find-language.js': ['find-language.js', 'text/javascript'], '/helper.js': ['helper.js', 'text/javascript'], '/music.js': ['music.js', 'text/javascript'], '/style.css': ['style.css', 'text/css'], '/admin.css': ['admin.css', 'text/css'], '/admin.js': ['admin.js', 'text/javascript'], '/ui.json': ['ui.json', 'application/json'],
  '/ocean/ocean.js': ['ocean/ocean.js', 'text/javascript'], '/ocean/seascape.js': ['ocean/seascape.js', 'text/javascript'], '/ocean/sound.js': ['ocean/sound.js', 'text/javascript'],
  '/assets/vt323.woff2': ['assets/vt323-latin-400-normal.woff2', 'font/woff2'],
  ...Object.fromEntries(['krill', 'krill-gold', 'plankton', 'schooler', 'rare', 'deepcut', 'bubble'].map(n => [`/assets/${n}.svg`, [`assets/${n}.svg`, 'image/svg+xml']])) };
const sha = s => createHash('sha256').update(s).digest();
const HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'" };

export const createServer = (db, options) => http.createServer(createHandler(db, options));
/** address: finds the visitor's address, which only a trusted proxy may supply in a header. */
export function createHandler(db, { adminToken = '', secureCookies = false, perMinute = 120, salt = randomBytes(16).toString('hex'), address = req => req.socket.remoteAddress } = {}) {
  const game = createGame(db);
  return async (req, res) => {
    const send = (status, body, extra = {}) => { res.writeHead(status, { ...HEADERS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra }); res.end(JSON.stringify(body)); };
    try {
      const path = new URL(req.url, 'http://x').pathname;
      if (req.method === 'GET' && Object.hasOwn(FILES, path)) {
        const [file, type] = FILES[path];
        res.writeHead(200, { ...HEADERS, 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-cache' });
        return res.end(await readFile(new URL('../public/' + file, import.meta.url)));
      }
      if (req.method === 'GET' && path === '/api/config') return send(200, { languages: LANGUAGES });
      const isAdmin = path.startsWith('/api/admin/');
      const admin = adminToken && timingSafeEqual(sha(req.headers.authorization || ''), sha(`Bearer ${adminToken}`));
      const connection = sha(salt + address(req)).toString('hex');
      if (!await game.allow(connection, perMinute)) return send(429, { error: 'Too many requests. Wait a minute.' });
      if (isAdmin && !admin) return send(404, { error: 'Not found.' });
      if (req.method === 'GET' && path === '/api/admin/reviews') return send(200, await game.reviews());
      if (req.method !== 'POST') return send(404, { error: 'Not found.' });
      if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) return send(403, { error: 'Cross-origin request refused.' });
      let raw = '';
      for await (const chunk of req) { raw += chunk; if (raw.length > 4000) return send(413, { error: 'Request too large.' }); }
      let body; try { body = JSON.parse(raw); } catch { return send(400, { error: 'Invalid request.' }); }
      if (!body || typeof body !== 'object') return send(400, { error: 'Invalid request.' });
      if (path === '/api/admin/review') return send(200, await game.review(body));
      const existing = req.headers.cookie?.match(/(?:^|;\s*)dc_player=([0-9a-f-]{36})(?:;|$)/)?.[1];
      const player = existing || randomUUID();
      const cookie = existing ? {} : { 'Set-Cookie': `dc_player=${player}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${secureCookies ? '; Secure' : ''}` };
      if (path === '/api/start') return send(200, await game.start(player, body, connection), cookie);
      if (path === '/api/next') return send(200, await game.next(player, body.session));
      if (path === '/api/answer') return send(200, await game.answer(player, body.session, body.idx, body.text, body.timeout));
      if (path === '/api/claim') return send(200, await game.claim(player, body));
      return send(404, { error: 'Not found.' });
    } catch (e) {
      if (e instanceof GameError) return send(e.status, { error: e.message, code: e.code });
      console.error(e); return send(500, { error: 'Something went wrong.' });
    }
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const db = await openDb(process.env.DATA_DIR || '.data');
  const port = Number(process.env.PORT || 3060);
  createServer(db, { adminToken: process.env.ADMIN_TOKEN, secureCookies: process.env.NODE_ENV === 'production' })
    .listen(port, process.env.HOST || '127.0.0.1', () => console.log(`Deep Cut: http://localhost:${port}`));
}
