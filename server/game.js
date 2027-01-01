import { randomUUID } from 'node:crypto';
import { LANGUAGES } from '../data/languages.js';
import { normalize, matchAnswer } from '../core/match.js';
import { rarity, MIN_PLAYERS, TIERS } from '../core/rarity.js';
import { ESTIMATES } from './db.js';
import { COUNTRY_NAMES } from './short-names.js';
import { makeScope, pickDaily, answerFits } from '../core/scope.js';

export const ROUND_MS = 25000, GRACE_MS = 2000, PREVIEW_MS = 3000, ROUND_SIZE = 7, MAX_CLAIMS = 40;
export const NEW_PER_HOUR = 200, NEW_PER_DAY = 600; // per connection; loose because a campus can share one
export class GameError extends Error { constructor(message, status = 400, code) { super(message); this.status = status; this.code = code; } }
const rows = async (db, sql, args) => (await db.query(sql, args)).rows;
const one = async (db, sql, args) => (await rows(db, sql, args))[0];

export function createGame(db, { now = () => Date.now() } = {}) {
  const today = () => new Date(now()).toISOString().slice(0, 10);

  async function promptsFor(q, lang) {
    return rows(q, `SELECT p.id, p.text_wide IS NOT NULL AS wide, COALESCE(array_agg(r.region) FILTER (WHERE r.region IS NOT NULL), '{}') AS regions
      FROM prompts p LEFT JOIN prompt_regions r ON r.prompt_id=p.id WHERE p.lang=$1 AND p.active GROUP BY p.id ORDER BY p.id`, [lang]);
  }
  const regionNames = (lang, codes) => {
    const names = new Intl.DisplayNames([lang], { type: 'region' });
    return new Intl.ListFormat(lang, { type: 'conjunction' }).format(codes.map(c => names.of(c)));
  };

  async function view(q, s) {
    const results = await rows(q, `SELECT r.idx, r.raw, r.score, r.provisional, r.estimated, r.sample, r.share, r.tier, a.canonical AS answer, p.text AS prompt, p.text_wide AS wide
      FROM session_results r LEFT JOIN answers a ON a.id=r.answer_id
      JOIN sessions s ON s.id=r.session_id JOIN prompts p ON p.id=s.prompt_ids[r.idx+1] WHERE r.session_id=$1 ORDER BY r.idx`, [s.id]);
    const fill = p => s.scope_regions.length ? p.text.replace('{regions}', () => regionNames(s.lang, s.scope_regions)) : p.wide || p.text;
    const finished = s.idx >= s.prompt_ids.length;
    const p = finished || !s.started_at ? null : await one(q, 'SELECT text, text_wide AS wide FROM prompts WHERE id=$1', [s.prompt_ids[s.idx]]);
    return {
      session: s.id, kind: s.kind, day: new Date(s.day).toISOString().slice(0, 10), lang: s.lang, scopeKey: s.scope_key,
      pool: s.scope_regions.length ? regionNames(s.lang, s.scope_regions) : null,
      idx: s.idx, size: s.prompt_ids.length, finished, prompt: p && fill(p),
      previewMs: p ? Math.max(0, new Date(s.started_at).getTime() - now()) : null,
      remainingMs: p ? Math.min(ROUND_MS, Math.max(0, new Date(s.started_at).getTime() + ROUND_MS - now())) : null,
      results: results.map(({ wide, ...r }) => ({ ...r, prompt: fill({ text: r.prompt, wide }) })), total: results.reduce((n, r) => n + r.score, 0),
      provisional: results.some(r => r.provisional), minPlayers: MIN_PLAYERS,
    };
  }

  // Counts players the first time they are saved, so made-up player cookies count too.
  async function admit(player, connection) {
    if (await one(db, 'SELECT 1 FROM players WHERE id=$1', [player])) return;
    const hour = Math.floor(now() / 3600000);
    const r = await one(db, 'INSERT INTO new_players VALUES ($1,$2,1) ON CONFLICT (key,hour) DO UPDATE SET count=new_players.count+1 RETURNING count', [connection, hour]);
    if (r.count === 1) await db.query('DELETE FROM new_players WHERE hour<=$1', [hour - 24]);
    const day = await one(db, 'SELECT sum(count)::int AS count FROM new_players WHERE key=$1 AND hour>$2', [connection, hour - 24]);
    if (r.count > NEW_PER_HOUR || day.count > NEW_PER_DAY) throw new GameError('Too many new players from this connection. Try again later.', 429, 'crowded');
  }

  async function start(player, { lang, mode, regions = [], primary, practice }, connection) {
    const allowed = Object.hasOwn(LANGUAGES, lang) ? LANGUAGES[lang].regions : null;
    if (!allowed) throw new GameError('Unknown language.');
    if (!Array.isArray(regions)) throw new GameError('Invalid regions.');
    let scope; try { scope = makeScope({ lang, mode, regions, primary }, allowed); } catch (e) { throw new GameError(e.message); }
    const identity = [...new Set([...regions, primary])].filter(r => allowed.includes(r)).sort();
    const kind = practice ? 'practice' : 'daily', day = today();
    if (connection) await admit(player, connection);
    return db.transaction(async tx => {
      await tx.query('INSERT INTO players(id) VALUES ($1) ON CONFLICT DO NOTHING', [player]);
      if (kind === 'daily') {
        const existing = await one(tx, "SELECT * FROM sessions WHERE player_id=$1 AND day=$2 AND scope_key=$3 AND kind='daily'", [player, day, scope.key]);
        if (existing) return view(tx, existing);
      }
      let ids;
      const pick = async (seed, used) => pickDaily(await promptsFor(tx, lang), scope, seed, ROUND_SIZE, used.flatMap(r => r.prompt_ids));
      if (kind === 'practice') ids = await pick(randomUUID(), await rows(tx, 'SELECT prompt_ids FROM sessions WHERE player_id=$1 AND lang=$2 ORDER BY created_at DESC LIMIT 12', [player, lang]));
      else { // Stored once, so later content edits never change a day already played.
        await tx.query('INSERT INTO daily_challenges VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [day, scope.key, await pick(`${day}|${scope.key}`,
          await rows(tx, 'SELECT prompt_ids FROM daily_challenges WHERE scope_key=$1 AND day<$2 ORDER BY day DESC LIMIT 12', [scope.key, day]))]);
        ids = (await one(tx, 'SELECT prompt_ids FROM daily_challenges WHERE day=$1 AND scope_key=$2', [day, scope.key])).prompt_ids;
      }
      const created = await one(tx, `INSERT INTO sessions(id,player_id,kind,day,lang,scope_key,scope_regions,player_regions,prompt_ids,started_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT DO NOTHING RETURNING *`, [randomUUID(), player, kind, day, lang, scope.key, scope.regions, identity, ids, new Date(now() + PREVIEW_MS).toISOString()]);
      // A double click can start the same daily twice at once: both get the one that was saved.
      return view(tx, created || await one(tx, "SELECT * FROM sessions WHERE player_id=$1 AND day=$2 AND scope_key=$3 AND kind='daily'", [player, day, scope.key]));
    });
  }

  async function lock(tx, player, id) {
    if (!/^[0-9a-f-]{36}$/.test(id || '')) throw new GameError('Session not found.', 404);
    const s = await one(tx, 'SELECT * FROM sessions WHERE id=$1 AND player_id=$2 FOR UPDATE', [id, player]);
    if (!s) throw new GameError('Session not found.', 404);
    return s;
  }

  const next = (player, id) => db.transaction(async tx => {
    const s = await lock(tx, player, id);
    if (s.started_at || s.idx >= s.prompt_ids.length) return view(tx, s);
    return view(tx, await one(tx, 'UPDATE sessions SET started_at=$2 WHERE id=$1 RETURNING *', [id, new Date(now() + PREVIEW_MS).toISOString()]));
  });

  async function measure(tx, s, promptId, answerId, player) {
    const pool = await one(tx, `SELECT count(*)::int AS total, count(*) FILTER (WHERE answer_id=$2)::int AS same FROM answer_votes
      WHERE prompt_id=$1 AND player_id<>$3 AND (cardinality($4::text[])=0 OR player_regions && $4::text[])`, [promptId, answerId, player, s.scope_regions]);
    return rarity(pool.same + 1, pool.total + 1, ESTIMATES.get(answerId));
  }

  // Accepted wordings change only through review, so keep them in memory.
  // Other servers may review too, so refresh now and then.
  const cache = new Map(); let cachedAt = Date.now();
  async function vocabulary(q, promptId, lang) {
    if (Date.now() - cachedAt > 300000) { cache.clear(); cachedAt = Date.now(); }
    if (!cache.has(promptId)) cache.set(promptId, await rows(q, `SELECT f.answer_id AS "answerId", f.text, f.regions, a.canonical,
      COALESCE((SELECT array_agg(region) FROM answer_regions ar WHERE ar.answer_id=a.id), '{}') AS "answerRegions"
      FROM answer_forms f JOIN answers a ON a.id=f.answer_id WHERE a.prompt_id=$1 AND f.review_status<>'outdated'`, [promptId])
      .then(list => list.map(f => ({ ...f, key: normalize(f.text, lang), level: Object.keys(TIERS).indexOf(ESTIMATES.get(f.answerId)) }))));
    return cache.get(promptId);
  }
  // Every wording in the language is a lot to read, and only a suspected typo needs it.
  async function knownElsewhere(q, lang, key) {
    if (!cache.has('#' + lang)) cache.set('#' + lang, new Set((await rows(q, 'SELECT f.text, f.answer_id FROM answer_forms f JOIN answers a ON a.id=f.answer_id JOIN prompts p ON p.id=a.prompt_id WHERE p.lang=$1', [lang])).filter(w => ['plankton', 'schooler', 'rare'].includes(ESTIMATES.get(w.answer_id))).map(w => normalize(w.text, lang))));
    return cache.get('#' + lang).has(key);
  }

  // Refused guesses wait for a person: each could be a real answer that is missing.
  async function report(tx, s, promptId, raw, player) {
    const norm = normalize(raw, s.lang);
    if (!norm) return null;
    const item = await one(tx, `INSERT INTO review_queue(prompt_id,norm,raw,scope_key,player_regions,players) VALUES ($1,$2,$3,$4,$5,0)
      ON CONFLICT (prompt_id,norm) DO UPDATE SET norm=excluded.norm RETURNING id`, [promptId, norm, raw, s.scope_key, s.player_regions]);
    const fresh = await one(tx, 'INSERT INTO review_reporters VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING review_id', [item.id, player]);
    if (fresh) await tx.query('UPDATE review_queue SET players=players+1 WHERE id=$1', [item.id]);
    return item.id;
  }

  /** "This should count": puts a refused guess from the player's own round in the pool. Calling again can add a note. It never changes a score. */
  const claim = (player, { session, idx, text, note }) => db.transaction(async tx => {
    const s = await lock(tx, player, session);
    const raw = typeof text === 'string' ? text.trim().slice(0, 80) : '', promptId = Number.isInteger(idx) && idx >= 0 && idx <= s.idx ? s.prompt_ids[idx] : null;
    if (!promptId || !normalize(raw, s.lang)) throw new GameError('Nothing to review.');
    if ((await vocabulary(tx, promptId, s.lang)).some(f => f.key === normalize(raw, s.lang) && answerFits(f.answerRegions, { regions: s.scope_regions }))) return { status: 'claimed' }; // already accepted: nothing to review
    const { n } = await one(tx, "SELECT count(*)::int AS n FROM review_reporters WHERE player_id=$1 AND claimed_at > now() - interval '1 day'", [player]);
    const reviewId = await report(tx, s, promptId, raw, player);
    const old = await one(tx, 'SELECT claimed_at FROM review_reporters WHERE review_id=$1 AND player_id=$2', [reviewId, player]);
    if (!old.claimed_at && n >= MAX_CLAIMS) throw new GameError('That is a lot of words for one day. Come back tomorrow.', 429);
    await tx.query('UPDATE review_reporters SET claimed_at=COALESCE(claimed_at, now()), note=COALESCE($3, note) WHERE review_id=$1 AND player_id=$2',
      [reviewId, player, typeof note === 'string' && note.trim() ? note.trim().slice(0, 200) : null]);
    return { status: 'claimed' };
  });

  const answer = (player, id, idx, text, timeout = false) => db.transaction(async tx => {
    const s = await lock(tx, player, id);
    if (idx !== s.idx || !s.started_at) return { status: 'stale', state: await view(tx, s) };
    const raw = typeof text === 'string' ? text.trim().slice(0, 80) : '';
    const elapsed = now() - new Date(s.started_at).getTime();
    if (elapsed < 0) throw new GameError('The answer window has not opened yet.', 409);
    const open = elapsed < ROUND_MS && !(timeout === true && elapsed > ROUND_MS - 1500);
    const promptId = s.prompt_ids[idx], scope = { regions: s.scope_regions };
    let hit = null;
    if (raw && elapsed <= ROUND_MS + GRACE_MS) {
      const forms = await vocabulary(tx, promptId, s.lang);
      hit = matchAnswer(raw, forms.filter(f => answerFits(f.answerRegions, scope)), { lang: s.lang, scope: s.scope_regions });
      // "UAE" for an airline: read it as the country's name, which may lead to the answer.
      if (!hit && open) {
        const full = COUNTRY_NAMES.get(`${s.lang}.${normalize(raw, s.lang)}`);
        const meant = full && matchAnswer(full, forms.filter(f => answerFits(f.answerRegions, scope)), { lang: s.lang, scope: s.scope_regions });
        if (meant && meant.kind !== 'typo') hit = { ...meant, kind: 'part' };
      }
      // A well-known word that is right elsewhere is not a misspelling: Austria must not become Australia.
      if (hit?.kind === 'typo' && await knownElsewhere(tx, s.lang, normalize(raw, s.lang))) hit = null;
    }
    if (hit?.kind === 'part' && !open) hit = null;
    const queue = () => report(tx, s, promptId, raw, player);
    // A guess that needed fixing is shown first; the player sends it again to accept it.
    if (['typo', 'part'].includes(hit?.kind) && open) { if (hit.kind === 'part') await queue(); return { status: 'correction', text: hit.text }; }
    if (!hit && raw && open) {
      await queue();
      return { status: 'unknown', remainingMs: ROUND_MS - elapsed };
    }
    if (!raw && open) throw new GameError('Type an answer first.');
    let r = { tier: null, score: 0, provisional: false, estimated: false, sample: 0, share: null };
    if (hit) {
      await tx.query('INSERT INTO answer_votes(prompt_id,player_id,answer_id,player_regions,raw) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING', [promptId, player, hit.answerId, s.player_regions, raw]);
      r = await measure(tx, s, promptId, hit.answerId, player);
    }
    await tx.query('INSERT INTO session_results(session_id,idx,raw,answer_id,score,provisional,sample,share,tier,estimated) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', [id, idx, raw || null, hit?.answerId || null, r.score, r.provisional, r.sample, r.share, r.tier, r.estimated]);
    const updated = await one(tx, 'UPDATE sessions SET idx=idx+1, started_at=NULL WHERE id=$1 RETURNING *', [id]);
    return { status: hit ? 'accepted' : 'timeout', state: await view(tx, updated) };
  });

  const reviews = () => rows(db, `SELECT q.id, q.raw, q.prompt_id, q.scope_key, q.player_regions, q.players, p.text AS prompt, p.lang, (count(*) OVER ())::int AS waiting,
    (SELECT count(*)::int FROM review_reporters r WHERE r.review_id=q.id AND r.claimed_at IS NOT NULL) AS claims,
    ARRAY(SELECT r.note FROM review_reporters r WHERE r.review_id=q.id AND r.note IS NOT NULL LIMIT 10) AS notes
    FROM review_queue q JOIN prompts p ON p.id=q.prompt_id WHERE q.status='pending' ORDER BY claims DESC, q.players DESC, q.id LIMIT 100`);

  /** decision: reject | alias (of the existing answer worded sameAs) | new. native: the reviewer states they speak this variety natively. */
  const review = async args => { const r = await decide(args); cache.clear(); return r; };
  const decide = ({ id, decision, sameAs = '', regions = [], native = false, note = '' }) => db.transaction(async tx => {
    const item = await one(tx, "SELECT * FROM review_queue WHERE id=$1 AND status='pending' FOR UPDATE", [id]);
    if (!item) throw new GameError('Review item not found.', 404);
    if (!['reject', 'alias', 'new'].includes(decision)) throw new GameError('Unknown decision.');
    if (decision !== 'reject') {
      const { lang } = await one(tx, 'SELECT lang FROM prompts WHERE id=$1', [item.prompt_id]);
      if (!Array.isArray(regions) || regions.some(r => !LANGUAGES[lang].regions.includes(r))) throw new GameError('Invalid regions.');
      let target;
      if (decision === 'alias') {
        const forms = await vocabulary(tx, item.prompt_id, lang), wanted = normalize(String(sameAs), lang);
        const found = wanted ? forms.filter(f => normalize(f.text, lang) === wanted) : [];
        const ids = new Set(found.map(f => f.answerId));
        if (ids.size !== 1) throw new GameError(ids.size ? 'That word belongs to more than one answer; type another wording.' : 'That word is not an answer to this question yet.');
        [target] = ids;
        if (found[0].answerRegions.length) for (const r of regions) await tx.query('INSERT INTO answer_regions VALUES ($1,$2) ON CONFLICT DO NOTHING', [target, r]);
      } else {
        target = `${item.prompt_id}.${item.raw}`;
        await tx.query('INSERT INTO answers VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [target, item.prompt_id, item.raw]);
      }
      if (decision === 'new') for (const r of regions) await tx.query('INSERT INTO answer_regions VALUES ($1,$2) ON CONFLICT DO NOTHING', [target, r]);
      await tx.query(`INSERT INTO answer_forms(answer_id,text,regions,origin,confidence,review_status) VALUES ($1,$2,$3,'community',$4,$5) ON CONFLICT DO NOTHING`,
        [target, item.raw, regions, native ? 'high' : 'low', native ? 'native_approved' : 'unreviewed']);
    }
    await tx.query('UPDATE review_queue SET status=$2, decided_note=$3, decided_at=now() WHERE id=$1', [id, decision === 'reject' ? 'rejected' : 'approved', String(note).slice(0, 500)]);
    return { ok: true };
  });

  async function allow(key, max) {
    const minute = Math.floor(now() / 60000);
    const r = await one(db, 'INSERT INTO rate_limits VALUES ($1,$2,1) ON CONFLICT (key,minute) DO UPDATE SET count=rate_limits.count+1 RETURNING count', [key, minute]);
    if (r.count === 1) await db.query('DELETE FROM rate_limits WHERE minute<$1', [minute - 5]);
    return r.count <= max;
  }
  return { start, next, answer, claim, reviews, review, allow };
}
