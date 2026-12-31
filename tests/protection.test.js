import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb } from '../server/db.js';
import { createGame, NEW_PER_HOUR, NEW_PER_DAY, PREVIEW_MS } from '../server/game.js';
import { createServer } from '../server/index.js';
import { dump, restore, save, load } from '../scripts/backup.js';

const db = await openDb();
after(() => db.close());
const EN = { lang: 'en', mode: 'language', regions: [], primary: null, practice: true };
const crowded = e => e.status === 429 && e.code === 'crowded';

test('one connection can add only so many new players per hour and per day', async () => {
  let clock = Date.UTC(2030, 0, 1);
  const game = createGame(db, { now: () => clock }), fill = n => db.query('UPDATE new_players SET count=$1 WHERE key=$2 AND hour=$3', [n, 'a', Math.floor(clock / 3600000)]);
  const known = randomUUID();
  await game.start(known, EN, 'a');
  await fill(NEW_PER_HOUR - 1);
  await game.start(randomUUID(), EN, 'a');
  const refused = randomUUID();
  await assert.rejects(game.start(refused, EN, 'a'), crowded);
  assert.equal((await db.query('SELECT 1 FROM players WHERE id=$1', [refused])).rows.length, 0, 'a refused player is not saved');
  await game.start(known, EN, 'a'); // people already playing are never blocked
  await game.start(randomUUID(), EN, 'b'); // nor are other connections
  clock += 3600000; await game.start(randomUUID(), EN, 'a');
  await db.query('UPDATE new_players SET count=$1 WHERE key=$2 AND hour=$3', [NEW_PER_DAY, 'a', Math.floor(clock / 3600000) - 1]);
  await assert.rejects(game.start(randomUUID(), EN, 'a'), crowded);
  clock += 25 * 3600000; await game.start(randomUUID(), EN, 'a');
});

test('HTTP: made-up player cookies count towards the limit', async t => {
  const server = createServer(db, { perMinute: 10000 }).listen(0); await new Promise(r => server.once('listening', r));
  t.after(() => server.close());
  const go = () => fetch(`http://127.0.0.1:${server.address().port}/api/start`, { method: 'POST', body: JSON.stringify(EN), headers: { cookie: `dc_player=${randomUUID()}` } });
  let ok = 0, last;
  for (let i = 0; i <= NEW_PER_HOUR; i++) { last = await go(); if (last.status === 200) ok++; await last.clone().arrayBuffer(); }
  assert.equal(ok, NEW_PER_HOUR); assert.equal(last.status, 429); assert.equal((await last.json()).code, 'crowded');
});

test('a backup restores players, votes, reviews and approved words exactly', async () => {
  let clock = Date.UTC(2031, 0, 1);
  const game = createGame(db, { now: () => clock }), player = randomUUID();
  let s = await game.start(player, EN); clock += PREVIEW_MS + 100;
  await game.answer(player, s.session, 0, 'zzqx “unheard” of');
  const item = (await db.query("SELECT id FROM review_queue WHERE raw LIKE 'zzqx%'")).rows[0];
  await game.review({ id: item.id, decision: 'new' });
  s = (await game.answer(player, s.session, 0, 'zzqx “unheard” of')).state;
  assert.equal(s.idx, 1);
  const folder = mkdtempSync(join(tmpdir(), 'deep-cut-')), other = await openDb();
  try {
    for (let i = 10; i < 45; i++) writeFileSync(join(folder, `deep-cut-2020-01-01T00-00-${i}-000Z.json.gz`), '');
    writeFileSync(join(folder, 'mine.txt'), '');
    const before = await dump(db), file = save(before, folder);
    assert.equal(readdirSync(folder).length, 31, 'newest 30 plus the file that is not ours');
    await restore(other, load(file));
    const after = await dump(other), plain = d => Object.fromEntries(Object.entries(d.tables).map(([k, rows]) => [k, rows.map(r => JSON.stringify(k === 'answer_forms' ? { ...r, id: 0 } : r)).sort()]));
    assert.ok(before.tables.answer_votes.length && before.tables.review_reporters.length);
    assert.deepEqual(plain(after), plain(before));
    await assert.rejects(restore(other, before), /already has players/);
  } finally { await other.close(); rmSync(folder, { recursive: true }); }
});
