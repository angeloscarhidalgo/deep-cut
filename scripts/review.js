// npm run review: starts the game on this computer and opens the answer review page, already unlocked.
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { openDb } from '../server/db.js';
import { createServer } from '../server/index.js';
const token = randomBytes(24).toString('hex'), port = Number(process.env.PORT || 3060);
const server = createServer(await openDb(process.env.DATA_DIR || '.data'), { adminToken: token });
server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? 'Deep Cut is already running. Stop it first, then try again.' : e); process.exit(1); });
server.listen(port, '127.0.0.1', () => {
  console.log(`Review page opening in your browser. Game: http://localhost:${port}\nKeep this running while you review; press Ctrl+C to stop.`);
  if (!process.env.NO_OPEN) spawn('open', [`http://localhost:${port}/admin#${token}`]);
});
