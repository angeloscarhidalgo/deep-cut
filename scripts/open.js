// npm run dev: starts the game on this computer and opens it in the browser.
// npm run review: the same, but opens the answer review page, already unlocked.
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { openDb } from '../server/db.js';
import { createServer } from '../server/index.js';
const review = process.argv[2] === 'review', port = Number(process.env.PORT || 3060), home = `http://localhost:${port}/`;
const show = url => { if (!process.env.NO_OPEN) spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [url]).on('error', () => console.log(`Open ${home}`)); };
// Checked before the database is opened: two servers must never share one data folder.
if (await fetch(home + 'api/config').then(r => r.ok, () => false)) {
  if (review) { console.log('Deep Cut is already running. Stop it (Ctrl+C), then run this again to review.'); process.exit(1); }
  console.log(`Already running. Opening ${home}`); show(home);
} else {
  const token = randomBytes(24).toString('hex');
  createServer(await openDb(process.env.DATA_DIR || '.data'), { adminToken: token }).listen(port, '127.0.0.1', () => {
    console.log(`Deep Cut: ${home}\nKeep this running while you play or review; press Ctrl+C to stop.`);
    show(review ? `${home}admin#${token}` : home);
  });
}
