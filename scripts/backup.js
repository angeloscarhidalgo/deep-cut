// Saves everything players created, in one gzipped file. Questions and answers from data/ are rebuilt by the setup script.
//   DATABASE_URL=… node scripts/backup.js [folder]                 save (default ~/DeepCutBackups; newest 30 are kept)
//   DATABASE_URL=… node scripts/backup.js --restore <file>         put a backup into a database with no players
import { gzipSync, gunzipSync } from 'node:zlib';
import { mkdirSync, writeFileSync, renameSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const KEEP = 30, NAME = /^deep-cut-\d{4}-\d\d-\d\dT[\d-]+Z\.json\.gz$/;
// In the order they must be restored. Answers here are only those accepted through review.
const TABLES = {
  answers: "SELECT * FROM answers a WHERE EXISTS (SELECT 1 FROM answer_forms f WHERE f.answer_id=a.id AND f.origin='community')",
  answer_regions: "SELECT * FROM answer_regions r WHERE EXISTS (SELECT 1 FROM answer_forms f WHERE f.answer_id=r.answer_id AND f.origin='community')",
  answer_forms: "SELECT * FROM answer_forms WHERE origin='community'",
  ...Object.fromEntries(['players', 'daily_challenges', 'sessions', 'session_results', 'answer_votes', 'review_queue', 'review_reporters'].map(t => [t, `SELECT * FROM ${t}`])),
};

export const dump = db => db.transaction(async tx => {
  await tx.exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY'); // one consistent moment
  const tables = {};
  for (const [name, sql] of Object.entries(TABLES)) tables[name] = JSON.parse((await tx.query(`SELECT COALESCE(json_agg(t),'[]')::text AS rows FROM (${sql}) t`)).rows[0].rows);
  return { version: 1, savedAt: new Date().toISOString(), tables };
});

export const restore = (db, { version, tables }) => db.transaction(async tx => {
  if (version !== 1) throw new Error('Unknown backup version.');
  if ((await tx.query('SELECT 1 FROM players LIMIT 1')).rows.length) throw new Error('This database already has players; restore only into one without.');
  await tx.query('DELETE FROM review_queue'); // setup adds its own waiting words; the backup has them too
  for (const name of Object.keys(TABLES)) {
    if (!tables[name].length) continue;
    // answer_forms gets new ids; nothing refers to them. Review ids are kept because reporters do.
    const columns = Object.keys(tables[name][0]).filter(c => !(name === 'answer_forms' && c === 'id')).join(',');
    await tx.query(`INSERT INTO ${name}(${columns}) ${name === 'review_queue' ? 'OVERRIDING SYSTEM VALUE' : ''} SELECT ${columns} FROM json_populate_recordset(NULL::${name}, $1::json)
      ${/^answer(s|_regions|_forms)$/.test(name) ? 'ON CONFLICT DO NOTHING' : ''}`, [JSON.stringify(tables[name])]);
  }
  await tx.query("SELECT setval(pg_get_serial_sequence('review_queue','id'), (SELECT COALESCE(max(id),0)+1 FROM review_queue), false)");
});

export function save(data, folder) {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const file = join(folder, `deep-cut-${data.savedAt.replace(/[:.]/g, '-')}.json.gz`);
  writeFileSync(file + '.part', gzipSync(JSON.stringify(data)), { mode: 0o600 });
  renameSync(file + '.part', file); // never leaves a half-written backup
  for (const old of readdirSync(folder).filter(f => NAME.test(f)).sort().slice(0, -KEEP)) rmSync(join(folder, old));
  return file;
}
export const load = file => JSON.parse(gunzipSync(readFileSync(file)));

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!url) { console.error('DATABASE_URL is missing.'); process.exit(1); }
  const { connect } = await import('../server/postgres.js');
  const db = connect(url, 1), [first, second] = process.argv.slice(2);
  try {
    if (first === '--restore') { await restore(db, load(second)); console.log('Restored.'); }
    else {
      const data = await dump(db), file = save(data, first || join(homedir(), 'DeepCutBackups'));
      console.log(`${data.savedAt} saved ${file}: ${data.tables.players.length} players, ${data.tables.answer_votes.length} votes, ${data.tables.review_queue.length} words in review`);
    }
  } finally { await db.close(); }
}
