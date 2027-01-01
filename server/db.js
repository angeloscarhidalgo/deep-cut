import { readFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { LANGUAGES } from '../data/languages.js';
import { geoPrompts } from '../data/geo.js';
import { COUNTRY_SHORT, STATE_SHORT } from '../data/short-forms.js';
import { SOURCES, REGION_PROMPTS, REGIONAL_ALIASES, DOMINICAN_WORDS } from '../data/caribbean.js';

import { widen } from '../data/more-answers.js';
import { LOCAL_TEXT } from '../data/local-words.js';
import { normalize } from '../core/match.js';

const read = p => readFile(new URL(p, import.meta.url), 'utf8');

/** Estimated tier per answer id, used until enough people have played. */
export const ESTIMATES = new Map(Object.entries(JSON.parse(await read('../data/familiarity.json'))).concat(Object.entries(JSON.parse(await read('../data/topics-familiarity.json'))), Object.entries(JSON.parse(await read('../data/common-familiarity.json'))), Object.entries(JSON.parse(await read('../data/deeper-familiarity.json'))))
  .flatMap(([pid, tiers]) => Object.entries(tiers).flatMap(([tier, keys]) => keys.map(k => [`${pid}.${k}`, tier]))));

export async function openDb(dir) {
  const { PGlite } = await import('@electric-sql/pglite');
  if (dir) await mkdir(dir, { recursive: true });
  const db = new PGlite(dir || undefined);
  await prepare(db);
  return db;
}
export async function prepare(db) {
  await db.exec(await read('../db/schema.sql'));
  await seed(db);
}

export async function allPrompts() {
  const general = JSON.parse(await read('../data/general.json'));
  const wide = JSON.parse(await read('../data/wide-answers.json')), out = [];
  for (const lang of Object.keys(LANGUAGES)) {
    for (const p of general[lang] || []) {
      out.push({ lang, concept: p.concept, text: p.text, regions: [], answers: widen(lang, p.concept, p.answers, w => normalize(w, lang)).map(f => ({ key: f[0], regions: [],
        forms: f.map(text => ({ text, regions: [], origin: 'seed', confidence: 'medium' })) })) });
    }
    for (const p of geoPrompts(lang)) {
      out.push({ lang, ...p, regions: [], answers: p.answers.map(a => ({ key: a.key, regions: [],
        forms: a.forms.map(text => ({ text, regions: [], origin: 'cldr', confidence: 'high' })) })) });
    }
  }
  // Rows are [answer, 0 Wikidata | 1 Topend Sports, name, name…]; a known answer gains names, the rest are new.
  for (const [pid, list] of Object.entries(wide)) {
    const p = out.find(x => `${x.lang}.${x.concept}` === pid), byKey = new Map(p.answers.map(a => [a.key, a]));
    for (const [key, from, ...names] of list) {
      if (!byKey.has(key)) { const a = { key, regions: [], forms: [] }; byKey.set(key, a); p.answers.push(a); }
      byKey.get(key).forms.push(...names.map(text => ({ text, regions: [], source: from ? 'topend' : 'wikidata', origin: 'source', confidence: from ? 'low' : 'medium' })));
    }
  }
  // Answers here are keyed by Wikidata id: [id, name, other names…].
  for (const [concept, { text, answers }] of Object.entries(JSON.parse(await read('../data/topics.json')))) for (const lang of Object.keys(answers)) out.push({ lang, concept, text: text[lang], regions: [],
    answers: answers[lang].map(([key, ...names]) => ({ key, regions: [], forms: names.map(t => ({ text: t, regions: [], source: 'wikidata', origin: 'source', confidence: 'medium' })) })) });
  // Well-known answers the lists above missed: a known key gains names, the rest are new.
  for (const file of ['common-answers', 'deeper-answers']) for (const [pid, list] of Object.entries(JSON.parse(await read(`../data/${file}.json`)))) {
    const p = out.find(x => `${x.lang}.${x.concept}` === pid), byKey = new Map(p.answers.map(a => [a.key, a]));
    for (const [key, ...names] of list) {
      if (!byKey.has(key)) { const a = { key, regions: [], forms: [] }; byKey.set(key, a); p.answers.push(a); }
      byKey.get(key).forms.push(...names.map(text => ({ text, regions: [], source: 'wikidata', origin: 'source', confidence: 'medium' })));
    }
  }
  for (const p of REGION_PROMPTS) out.push({ ...p, answers: p.answers.map(a => ({ key: a.forms[0].text, regions: a.regions,
    forms: a.forms.map(f => ({ ...f, origin: 'source' })) })) });
  out.push(...await localWordPrompts());
  addShortForms(out);
  for (const x of REGIONAL_ALIASES) {
    const answer = out.find(p => p.lang === x.lang && p.concept === x.concept)?.answers.find(a => a.key === x.answer);
    if (!answer) throw new Error(`Regional alias ${x.text} points at a missing answer`);
    answer.forms.push({ text: x.text, regions: x.regions, source: x.source, origin: 'source', confidence: 'medium' });
  }
  return out;
}

// UAE, NZ, CT: a short form already used by another answer to the same question is left alone.
function addShortForms(prompts) {
  const states = prompts.find(p => p.lang === 'en' && p.concept === 'us_state').answers;
  const stateKey = Object.fromEntries(Object.entries(STATE_SHORT).map(([name, code]) => [states.find(a => a.forms.some(f => f.text === name)).key, [code]]));
  for (const p of prompts) {
    const lists = p.concept.startsWith('geo_') ? [COUNTRY_SHORT['*'], COUNTRY_SHORT[p.lang] || {}] : p.concept === 'us_state' ? [stateKey] : [];
    if (!lists.length) continue;
    const used = new Set(p.answers.flatMap(a => a.forms.map(f => normalize(f.text, p.lang))));
    for (const list of lists) for (const [key, names] of Object.entries(list)) for (const text of names) {
      const norm = normalize(text, p.lang), a = p.answers.find(x => x.key === key);
      if (a && !used.has(norm)) { used.add(norm); a.forms.push({ text, regions: [], origin: 'source', confidence: 'medium' }); }
    }
  }
}

// One question per language: "say a word people use in {regions}". A word used in several places is one answer.
async function localWordPrompts() {
  const words = JSON.parse(await read('../data/local-words.json')), street = JSON.parse(await read('../data/street-words.json'));
  return Object.entries(words).map(([lang, byRegion]) => {
    const answers = new Map();
    const add = (texts, region, source, confidence) => {
      const keys = texts.map(w => normalize(w, lang)), found = keys.map(k => answers.get(k)).find(Boolean) || { key: texts[0], regions: new Set(), forms: new Map() };
      if (region === '*') found.everywhere = true; else found.regions.add(region);
      texts.forEach((text, i) => { if (!keys[i]) return; if (!answers.has(keys[i])) answers.set(keys[i], found); if (answers.get(keys[i]) === found && !found.forms.has(keys[i])) found.forms.set(keys[i], { text, source, origin: 'source', confidence }); });
    };
    for (const [region, list] of Object.entries(byRegion)) for (const w of list) if (normalize(w, lang)) add([w], region, 'wikt', 'medium');
    for (const [from, source] of [['player', null], ['articles', { US: 'slangus', CA: 'slangca', '*': 'slanges' }], ['dictionaries', 'wikt']])
      for (const [region, list] of Object.entries(street[from][lang] || {})) for (const w of list) if (normalize(w, lang)) add([w], region, source?.[region] || source, from === 'dictionaries' ? 'medium' : 'low');
    if (lang === 'es') for (const [w, aliases = []] of DOMINICAN_WORDS) add([w, ...aliases.map(a => a[0])], 'DO', 'wdsp', 'low');
    return { lang, concept: 'local_word', text: LOCAL_TEXT[lang][0], wide: LOCAL_TEXT[lang][1], regions: Object.keys(byRegion).filter(r => r !== '*'),
      // '*' is slang the dictionary ties to no single place, so it fits every region of the language.
      answers: [...new Set(answers.values())].map(a => { const regions = a.everywhere ? [] : [...a.regions]; return { key: a.key, regions, forms: [...a.forms.values()].map(f => ({ ...f, regions })) }; }) };
  });
}

// Safe to run at every start: adds new content, never touches player data or reviewed wording.
async function seed(db) {
  const prompts = await allPrompts(), pending = JSON.parse(await read('../data/review-seed.json'));
  const fingerprint = createHash('sha256').update(JSON.stringify([LANGUAGES, SOURCES, prompts, pending])).update(await read('./db.js')).digest('hex');
  if ((await db.query('SELECT 1 FROM loaded_content WHERE fingerprint=$1', [fingerprint])).rows.length) return;
  await db.transaction(async tx => {
    const q = (sql, args) => tx.query(sql, args);
    // Small batches: one list with every wording needs more memory than a small hosted database has.
    const batches = async (sql, rows) => { for (let i = 0; i < rows.length; i += 5000) await q(sql, [JSON.stringify(rows.slice(i, i + 5000))]); };
    for (const [code, l] of Object.entries(LANGUAGES)) {
      await q('INSERT INTO languages VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [code, l.name, !!l.rtl]);
      for (const r of l.regions) {
        await q('INSERT INTO regions VALUES ($1) ON CONFLICT DO NOTHING', [r]);
        await q('INSERT INTO language_regions VALUES ($1,$2) ON CONFLICT DO NOTHING', [code, r]);
      }
    }
    for (const [id, [title, url]] of Object.entries(SOURCES)) await q('INSERT INTO sources VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [id, title, url]);
    const listed = [];
    const answers = [], answerRegions = [], forms = [];
    for (const p of prompts) {
      const pid = `${p.lang}.${p.concept}`;
      await q('INSERT INTO prompts(id,lang,text,concept,review_status,text_wide) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING', [pid, p.lang, p.text, p.concept, p.regions.length ? 'sourced' : 'draft', p.wide || null]);
      for (const r of p.regions) await q('INSERT INTO prompt_regions VALUES ($1,$2) ON CONFLICT DO NOTHING', [pid, r]);
      for (const a of p.answers) {
        const id = `${pid}.${a.key}`;
        answers.push({ id, prompt_id: pid, canonical: a.forms[0].text });
        for (const region of a.regions) answerRegions.push({ answer_id: id, region });
        for (const f of a.forms) if (!f.regions.length) listed.push({ prompt_id: pid, norm: normalize(f.text, p.lang) });
        for (const f of a.forms) forms.push({ answer_id: id, text: f.text, regions: f.regions, source_id: f.source || null, origin: f.origin, confidence: f.confidence });
      }
    }
    await batches(`INSERT INTO answers SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(id text, prompt_id text, canonical text) ON CONFLICT DO NOTHING`, answers);
    await batches(`INSERT INTO answer_regions SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(answer_id text, region text) ON CONFLICT DO NOTHING`, answerRegions);
    await batches(`INSERT INTO answer_forms(answer_id,text,regions,source_id,origin,confidence,review_status)
      SELECT answer_id,text,ARRAY(SELECT jsonb_array_elements_text(regions)),source_id,origin,confidence,'unreviewed'
      FROM jsonb_to_recordset($1::jsonb) AS x(answer_id text, text text, regions jsonb, source_id text, origin text, confidence text) ON CONFLICT DO NOTHING`, forms);
    // Guesses that waited for review and are now in a sourced list no longer need a decision.
    await batches(`UPDATE review_queue SET status='approved', decided_note='Added from a sourced list', decided_at=now() FROM jsonb_to_recordset($1::jsonb) AS x(prompt_id text, norm text)
      WHERE review_queue.status='pending' AND review_queue.prompt_id=x.prompt_id AND review_queue.norm=x.norm`, listed);
    // Words Dominicans submitted to AsíHablamos that nothing else confirms: a person decides, not the game.
    for (const { prompt, region, words } of pending) await q(`INSERT INTO review_queue(prompt_id,norm,raw,scope_key,player_regions,players)
      SELECT $1, x.norm, x.raw, $2, ARRAY[$3], 0 FROM jsonb_to_recordset($4::jsonb) AS x(norm text, raw text) ON CONFLICT DO NOTHING`,
      [prompt, `es:${region}`, region, JSON.stringify(words.map(raw => ({ raw, norm: normalize(raw, 'es') })))]);
    await q('INSERT INTO loaded_content(fingerprint) VALUES ($1) ON CONFLICT (one) DO UPDATE SET fingerprint=excluded.fingerprint', [fingerprint]);
  });
}
