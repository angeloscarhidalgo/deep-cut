// Creates the tables and adds any new questions and answers. Runs on every deploy; safe to repeat.
import { connect } from '../server/postgres.js';
import { prepare } from '../server/db.js';
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) { console.error('DATABASE_URL is missing: connect a Postgres database first.'); process.exit(1); }
const db = connect(url, 1);
try { await prepare(db); console.log('Database ready.'); } finally { await db.close(); }
