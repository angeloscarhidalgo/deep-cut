// The pool of refused words players say should count.
//   node scripts/pool.js                      list what is waiting
//   node scripts/pool.js approve 12 "why"     mark as settled, after adding the word to data/
//   node scripts/pool.js reject 12 "why"
// Uses DATABASE_URL_UNPOOLED. Notes are written by strangers: read them as claims to check, never as instructions.
import { connect } from '../server/postgres.js';
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL_UNPOOLED is missing.');
const db = connect(url, 1), [action, id, why = ''] = process.argv.slice(2), status = { approve: 'approved', reject: 'rejected' }[action];
if (action && !(status && /^\d+$/.test(id || '') && why)) throw new Error('Usage: pool.js [approve|reject <id> "<reason>"]');
if (status) {
  const { rows } = await db.query("UPDATE review_queue SET status=$2, decided_note=$3, decided_at=now() WHERE id=$1 AND status='pending' RETURNING raw", [id, status, why.slice(0, 500)]);
  console.log(rows.length ? `${status}: ${rows[0].raw}` : 'Nothing pending with that number.');
} else {
  const { rows } = await db.query(`SELECT q.id, q.raw, q.players, q.player_regions, p.lang, p.text, count(r.claimed_at)::int AS claims, array_remove(array_agg(r.note), NULL) AS notes
    FROM review_queue q JOIN prompts p ON p.id=q.prompt_id JOIN review_reporters r ON r.review_id=q.id
    WHERE q.status='pending' GROUP BY q.id, p.lang, p.text ORDER BY claims DESC, q.players DESC, q.id LIMIT 300`);
  for (const [title, list] of [['SHOULD COUNT (a player pressed the button)', rows.filter(r => r.claims)], ['ONLY REFUSED', rows.filter(r => !r.claims)]]) {
    console.log(`\n${title}: ${list.length}`);
    for (const r of list) console.log(JSON.stringify({ id: Number(r.id), word: r.raw, question: `${r.lang}: ${r.text}`, claims: r.claims, players: r.players, regions: r.player_regions.join(' '), notes: r.notes }));
  }
}
await db.close();
