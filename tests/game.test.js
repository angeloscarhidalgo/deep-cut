import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { normalize, matchAnswer } from '../core/match.js';
import { createHelper } from '../public/helper.js';
import { languageFinder } from '../public/find-language.js';
import { rarity, MIN_PLAYERS } from '../core/rarity.js';
import { makeScope, pickDaily } from '../core/scope.js';
import { LANGUAGES } from '../data/languages.js';
import { openDb, prepare, allPrompts, ESTIMATES } from '../server/db.js';
import { createGame, ROUND_MS, PREVIEW_MS } from '../server/game.js';
import { createServer } from '../server/index.js';

// TEST_DATABASE_URL runs the same tests on an empty Postgres server, as used online.
const db = process.env.TEST_DATABASE_URL ? (await import('../server/postgres.js')).connect(process.env.TEST_DATABASE_URL) : await openDb();
if (process.env.TEST_DATABASE_URL) { await prepare(db); after(() => db.close()); }
let clock = Date.parse('2027-01-05T12:00:00Z');
const game = createGame(db, { now: () => clock });
const forms = (...list) => list.map(([answerId, text, regions = []]) => ({ answerId, text, regions }));
const DO = { lang: 'es', mode: 'single', regions: ['DO'], primary: 'DO' };
const ALL = { lang: 'es', mode: 'language', regions: [], primary: null };

/** Put a chosen prompt in front of a player. */
async function at(prompt, prefs, player = randomUUID()) {
  const s = await game.start(player, { ...prefs, practice: true });
  await db.query('UPDATE sessions SET prompt_ids[1]=$2 WHERE id=$1', [s.session, prompt]);
  clock += PREVIEW_MS;
  return { player, id: s.session, say: (text, timeout) => game.answer(player, s.session, 0, text, timeout) };
}
async function votes(prompt, answer, regions, n) {
  const ids = Array.from({ length: n }, () => randomUUID());
  await db.query('INSERT INTO players(id) SELECT unnest($1::uuid[])', [ids]);
  await db.query("INSERT INTO answer_votes(prompt_id,player_id,answer_id,player_regions,raw) SELECT $1, unnest($2::uuid[]), $3, $4, 'test fixture'", [prompt, ids, `${prompt}.${answer}`, regions]);
}

test('normalisation respects each script', () => {
  assert.equal(normalize('  El Plátano! ', 'es'), 'platano');
  assert.notEqual(normalize('हिन्दी', 'hi'), normalize('हनद', 'hi'));
  assert.equal(normalize('İSTANBUL', 'tr'), normalize('istanbul', 'tr'));
  assert.equal(normalize('ISPARTA', 'tr'), normalize('ısparta', 'tr'));
  assert.equal(normalize('ケニア', 'ja'), normalize('けにあ', 'ja'));
  assert.notEqual(normalize('ガ', 'ja'), normalize('カ', 'ja'));
  assert.equal(normalize('أَلْمانيا', 'ar'), normalize('المانيا', 'ar'));
  assert.equal(normalize('한국', 'ko'), normalize('한국'.normalize('NFD'), 'ko'));
  assert.equal(normalize('Берёза', 'ru'), 'береза');
});
test('typos are fixed but real words are never turned into other answers', () => {
  const f = forms(['au', 'Australia'], ['fj', 'Fiji']);
  assert.equal(matchAnswer('Austrlia', f).answerId, 'au');
  assert.equal(matchAnswer('Austria', f, { known: new Set(['austria']) }), null);
  assert.equal(matchAnswer('carol', forms(['a', 'carob'], ['b', 'coral'], ['c', 'caron'])), null);
});
test('a word with two regional meanings resolves to the region in play', () => {
  const f = forms(['x', 'torta', ['MX']], ['y', 'torta', ['AR']]);
  assert.equal(matchAnswer('torta', f, { lang: 'es', scope: ['AR'] }).answerId, 'y');
  assert.equal(matchAnswer('torta', f, { lang: 'es', scope: ['MX'] }).answerId, 'x');
});
test('rarity is flat until enough players, then follows real counts', () => {
  assert.deepEqual([rarity(1, MIN_PLAYERS - 1).score, rarity(20, MIN_PLAYERS - 1).score], [30, 30]);
  assert.equal(rarity(1, 29).provisional, true); assert.equal(rarity(1, 30).provisional, false);
  assert.deepEqual([rarity(300, 1000), rarity(130, 1000), rarity(60, 1000), rarity(25, 1000), rarity(3, 1000)].map(r => r.tier), ['plankton', 'schooler', 'rare', 'deepcut', 'abyss']);
  assert.notEqual(rarity(1, 30).tier, 'abyss', 'a small pool cannot prove extreme rarity');
});
test('until enough people play, an estimate stands in and says so', async () => {
  assert.deepEqual([rarity(1, 5, 'deepcut').score, rarity(1, 5, 'deepcut').estimated, rarity(1, 5).estimated], [85, true, false]);
  assert.equal(rarity(300, 1000, 'abyss').tier, 'plankton', 'real answers replace the estimate'); assert.equal(rarity(300, 1000, 'abyss').estimated, false);
  const EN = { lang: 'en', mode: 'language' };
  for (const [prompt, text, tier] of [['ball_sport', '360 ball', 'deepcut'], ['ball_sport', 'yak ball', 'deepcut'], ['ball_sport', 'soccer', 'plankton'], ['geo_americas', 'suriname', 'rare'],
    ['geo_europe', 'spain', 'plankton'], ['fruit', 'pear', 'rare'], ['dog', 'komondor', 'rare']]) {
    const r = (await (await at(`en.${prompt}`, EN)).say(text)).state?.results[0];
    assert.deepEqual([r?.tier, r?.estimated], [tier, true], text);
  }
});
test('every estimate belongs to an accepted answer', async () => {
  const ids = new Set((await allPrompts()).flatMap(p => p.answers.map(a => `${p.lang}.${p.concept}.${a.key}`)));
  assert.deepEqual([...ESTIMATES.keys()].filter(id => !ids.has(id)), []);
});
test('a typo close to two answers suggests the better-known one', () => {
  const f = [{ answerId: 'a', text: 'mango', regions: [], level: 0 }, { answerId: 'b', text: 'mungo', regions: [], level: 4 }];
  assert.equal(matchAnswer('mxngo', f).answerId, 'a');
  assert.equal(matchAnswer('poodel', forms(['p', 'poodle'])).answerId, 'p', 'swapped letters are one slip');
});
test('scopes and daily sets are deterministic and region-safe', () => {
  const all = LANGUAGES.es.regions;
  assert.equal(makeScope({ lang: 'es', mode: 'multi', regions: ['PR', 'DO', 'CU'] }, all).key, 'es:CU+DO+PR');
  assert.throws(() => makeScope({ lang: 'es', mode: 'multi', regions: ['PR'] }, all));
  assert.throws(() => makeScope({ lang: 'es', mode: 'single', primary: 'JP' }, all));
  const prompts = [{ id: 'food', regions: ['DO', 'PR'] }, ...'abcdefgh'.split('').map(id => ({ id, regions: [] }))];
  const pick = (mode, regions, primary) => pickDaily(prompts, makeScope({ lang: 'es', mode, regions, primary }, all), 'seed');
  assert.ok(pick('single', [], 'DO').includes('food'));
  assert.ok(!pick('single', [], 'MX').includes('food'));
  assert.ok(!pick('multi', ['DO', 'MX']).includes('food'));
  assert.ok(!pick('language', []).includes('food'));
  assert.deepEqual(pick('single', [], 'DO'), pick('single', [], 'DO'));
});
test('all 15 languages have complete UI text and a full daily set', async () => {
  const ui = JSON.parse(readFileSync(new URL('../public/ui.json', import.meta.url)));
  assert.equal(Object.keys(LANGUAGES).length, 15);
  for (const lang of Object.keys(LANGUAGES)) {
    assert.deepEqual(Object.keys(ui[lang]), Object.keys(ui.en));
    for (const k of Object.keys(ui.en)) assert.deepEqual((ui[lang][k].match(/\{\w+\}/g) || []).sort(), (ui.en[k].match(/\{\w+\}/g) || []).sort(), `${lang}.${k}`);
    const s = await game.start(randomUUID(), { lang, mode: 'language' });
    assert.equal(s.size, 7, lang); assert.ok(s.prompt); assert.ok(!s.prompt.includes('{'));
  }
});
test('no wording inside one prompt points at two answers in the same place', async () => {
  for (const p of await allPrompts()) {
    const seen = new Map();
    for (const a of p.answers) for (const f of a.forms) {
      const k = normalize(f.text, p.lang), prev = seen.get(k);
      assert.ok(k, `${p.lang}.${p.concept} ${f.text}`);
      assert.ok(!prev || prev === a.key, `${p.lang}.${p.concept}: "${f.text}" is both ${prev} and ${a.key}`);
      seen.set(k, a.key);
    }
  }
});
test('real answers in many scripts are accepted', async () => {
  for (const [lang, prompt, text] of [['ja', 'geo_africa', 'ケニア'], ['ko', 'geo_asia', '일본'], ['zh-Hans', 'geo_europe', '法国'], ['zh-Hant', 'geo_europe', '法國'],
    ['ar', 'geo_africa', 'مصر'], ['hi', 'geo_asia', 'भारत'], ['tr', 'geo_europe', 'ISVIÇRE'], ['ru', 'geo_europe', 'германия'], ['nl', 'geo_europe', 'Belgie'], ['de', 'geo_europe', 'osterreich']]) {
    const p = await at(`${lang}.${prompt}`, { lang, mode: 'language' });
    assert.equal((await p.say(text)).status, 'accepted', `${lang} ${text}`);
  }
});
test('Dominican expressions count and keep the player’s own wording', async () => {
  let r = await (await at('es.caribbean_food', DO)).say('chimi');
  assert.equal(r.status, 'accepted'); assert.equal(r.state.results[0].raw, 'chimi'); assert.equal(r.state.results[0].answer, 'Chimichurri');
  assert.equal((await (await at('es.caribbean_food', DO)).say('ropa vieja')).status, 'unknown');
  assert.equal((await (await at('es.caribbean_food', { ...DO, mode: 'multi', regions: ['DO', 'CU'] })).say('ropa vieja')).status, 'accepted');
  r = await (await at('es.fruit', ALL)).say('china');
  assert.equal(r.state.results[0].answer, 'naranja');
});
test('the same answer is common locally and rare language-wide', async () => {
  const id = 'es.fruit';
  await db.query('DELETE FROM answer_votes WHERE prompt_id=$1', [id]);
  await votes(id, 'papaya', ['DO'], 40); await votes(id, 'manzana', ['MX'], 800);
  const local = (await (await at(id, DO)).say('lechosa')).state.results[0];
  const wide = (await (await at(id, ALL)).say('lechosa')).state.results[0];
  assert.equal(local.provisional, false); assert.equal(local.sample, 41); assert.equal(wide.sample, 842);
  assert.deepEqual([local.tier, wide.tier], ['plankton', 'rare']);
});
test('replaying cannot add votes', async () => {
  const player = randomUUID(), n = async () => (await db.query("SELECT count(*)::int n FROM answer_votes WHERE prompt_id='es.bone'")).rows[0].n;
  const before = await n();
  for (const w of ['fémur', 'tibia', 'fémur']) assert.equal((await (await at('es.bone', ALL, player)).say(w)).status, 'accepted');
  assert.equal(await n(), before + 1);
});
test('server enforces the timer, ownership and one daily per scope', async () => {
  const late = await at('en.bone', { lang: 'en', mode: 'language' });
  assert.equal((await late.say('tibbia')).status, 'correction');
  clock += ROUND_MS + 5000;
  assert.equal((await late.say('femur')).status, 'timeout');
  const p = await at('en.bone', { lang: 'en', mode: 'language' });
  await assert.rejects(game.answer(randomUUID(), p.id, 0, 'femur'), /not found/);
  await assert.rejects(p.say(''), /Type an answer/);
  assert.equal((await p.say('femurr')).status, 'correction'); assert.equal((await p.say('femur')).status, 'accepted');
  assert.equal((await p.say('tibia')).status, 'stale');
  const early = await game.start(randomUUID(), ALL); await assert.rejects(game.answer(randomUUID(), early.session, 0, 'x'), /not found/);
  const eager = randomUUID(), es = await game.start(eager, ALL); await assert.rejects(game.answer(eager, es.session, 0, 'x'), /not opened/);
  assert.equal(es.previewMs, PREVIEW_MS); assert.equal(es.remainingMs, ROUND_MS);
  const me = randomUUID(), a = await game.start(me, DO), b = await game.start(me, DO);
  assert.equal(a.session, b.session);
  assert.equal((await game.start(randomUUID(), DO)).prompt, a.prompt);
});
test('unknown answers are queued once per player, then usable after review', async () => {
  const p = await at('es.caribbean_food', DO);
  assert.equal((await p.say('Zzprueba')).status, 'unknown'); assert.equal((await p.say('zzprueba')).status, 'unknown');
  const item = (await game.reviews()).find(i => i.raw === 'Zzprueba');
  assert.equal(item.players, 1);
  await assert.rejects(game.review({ id: item.id, decision: 'alias', sameAs: 'fémur' }), /not an answer/);
  await game.review({ id: item.id, decision: 'alias', sameAs: 'mangu', regions: ['DO'], native: true });
  assert.equal((await (await at('es.caribbean_food', DO)).say('zzprueba')).state.results[0].answer, 'Mangú');
});
test('HTTP: admin is closed by default, cross-origin and bad input refused', async t => {
  const server = createServer(db, { adminToken: 'test-only' }).listen(0); await new Promise(r => server.once('listening', r));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`, post = (p, body, headers = {}) => fetch(base + p, { method: 'POST', body, headers });
  assert.equal((await fetch(base + '/api/admin/reviews')).status, 404);
  assert.equal((await fetch(base + '/api/admin/reviews', { headers: { Authorization: 'Bearer test-only' } })).status, 200);
  assert.equal((await post('/api/start', '{}', { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await post('/api/start', 'nope')).status, 400);
  assert.equal((await post('/api/start', '{"lang":"constructor","mode":"language"}')).status, 400);
  assert.equal((await fetch(base + '/../server/index.js')).status, 404);
  const ok = await post('/api/start', JSON.stringify({ lang: 'ar', mode: 'language' }));
  assert.equal(ok.status, 200); assert.match(ok.headers.get('set-cookie'), /HttpOnly/);
});

test('colmado sweets accept the names Dominicans remember', async () => {
  for (const w of ['gofio', 'conconete', 'toto de monja', 'menta de guardia', 'frio frio', 'canquina']) assert.equal((await (await at('es.dominican_sweets', DO)).say(w)).status, 'accepted', w);
});
test('local words belong to the regions that use them, and to language-wide play', async () => {
  const words = JSON.parse(readFileSync(new URL('../data/local-words.json', import.meta.url))), has = (r, w) => words.es[r].includes(w);
  const onlyMx = words.es.MX.find(w => /^[a-z]{9,}$/.test(w) && !Object.keys(words.es).some(r => r !== 'MX' && has(r, w)));
  assert.equal((await (await at('es.local_word', DO)).say('zafacón')).status, 'accepted');
  assert.notEqual((await (await at('es.local_word', DO)).say(onlyMx)).status, 'accepted', onlyMx);
  assert.equal((await (await at('es.local_word', ALL)).say(onlyMx)).status, 'accepted', onlyMx);
});
test('speaker submissions wait for review instead of counting', async () => {
  const waiting = (await db.query("SELECT raw FROM review_queue WHERE status='pending' AND players=0")).rows;
  assert.ok(waiting.length > 100);
  assert.notEqual((await (await at('es.local_word', DO)).say('teteo')).status, 'accepted');
});
test('Simplified Chinese words are stored in Simplified characters', async () => {
  const p = 'zh-Hans.local_word', SG = { lang: 'zh-Hans', regions: ['SG'], primary: 'SG', mode: 'single' };
  assert.equal((await (await at(p, SG)).say('垃圾虫')).status, 'accepted');
  const words = JSON.parse(readFileSync(new URL('../data/local-words.json', import.meta.url)));
  assert.ok(!Object.values(words['zh-Hans']).flat().some(w => /[蟲語陣長飛應華]/.test(w)));
});
test('people can ask for a language in any language', () => {
  const find = languageFinder(LANGUAGES);
  for (const [text, code] of [['English', 'en'], ['inglés', 'en'], ['ingles', 'en'], ['الإنجليزية', 'en'], ['انجليزي', 'en'], ['英語', 'en'], ['영어', 'en'], ['английский', 'en'], ['अंग्रेज़ी', 'en'], ['İngilizce', 'en'],
    ['I want English please', 'en'], ['quiero ingles por favor', 'en'], ['englsh', 'en'], ['espanol', 'es'], ['Spanish', 'es'], ['allemand', 'de'], ['アラビア語', 'ar'], ['繁體中文', 'zh-Hant'], ['हिंदी', 'hi'], ['fr', 'fr']]) {
    const r = find(text); assert.equal(r.codes[0], code, text); assert.ok(r.sure, text);
  }
  assert.deepEqual(find('chinese').codes, ['zh-Hans', 'zh-Hant']); assert.equal(find('chinese').sure, false);
  assert.equal(find('not Spanish, English').sure, false, 'two languages named: let the person choose');
  assert.deepEqual(find('klingon').codes, []); assert.equal(find('').codes.length, 15);
});
test('the help chat understands requests written in other languages', () => {
  const ask = createHelper(LANGUAGES), is = (text, current, want) => { const { reply, codes, ...got } = ask(text, current); assert.deepEqual(got, want, text); };
  is('quiero español', 'en', { do: 'switch', to: 'es' }); is('I want English please', 'ar', { do: 'switch', to: 'en' });
  is('no entiendo el inglés', 'en', { do: 'offer', to: 'es' }); is("I can't read Arabic", 'ar', { do: 'offer', to: 'en' });
  is('je ne comprends pas', 'en', { do: 'offer', to: 'fr' }); is('我看不懂', 'en', { do: 'offer', to: 'zh-Hans' }); is('non capisco', 'en', { do: 'offer', to: 'it' }); is('أحتاج مساعدة', 'en', { do: 'offer', to: 'ar' });
  is('how do I play', 'en', { do: 'topic', topic: 'how' }); is('cómo se juega', 'es', { do: 'topic', topic: 'how' }); is('how do points work', 'en', { do: 'topic', topic: 'score' });
  is('asdfgh', 'en', { do: 'topic', topic: 'none' }); is('chinese', 'en', { do: 'choose' }); is('change language', 'en', { do: 'choose' });
  assert.equal(ask('¿cómo se juega?', 'en').reply, 'es', 'answers in the language of the question');
});
test('everyday answers people really type are accepted', async () => {
  const EN = { lang: 'en', mode: 'language', regions: [], primary: null };
  for (const [p, words] of Object.entries({ 'en.fruit': ['dragon fruit', 'raspberry', 'lime', 'avocado', 'grapefruit', 'berry'], 'en.geo_americas': ['puerto rico', 'greenland', 'usa'], 'en.geo_europe': ['england', 'scotland'], 'en.instrument': ['drum set', 'recorder', 'bongos'],
    'en.dog': ['cocker spaniel', 'french bulldog', 'wiener dog'], 'en.bone': ['shin bone', 'ankle bone', 'thigh bone'], 'en.element': ['chromium', 'radium'], 'en.ball_sport': ['field hockey', 'snooker'], 'es.fruit': ['limoncillo', 'chinola', 'guineo', 'cajuil', 'toronja'], 'es.instrument': ['tambora', 'güira'], 'es.dog': ['viralata'], 'es.ball_sport': ['vitilla'] }))
    for (const w of words) assert.equal((await (await at(p, { ...EN, lang: p.slice(0, 2) })).say(w)).status, 'accepted', `${p}: ${w}`);
  for (const w of ['popsicle', 'carrot']) assert.notEqual((await (await at('en.fruit', EN)).say(w)).status, 'accepted', w);
});

test('"This should count" pools a refused guess with its note, once per player, without scoring it', async () => {
  const a = await at('en.bone', { lang: 'en', mode: 'language', regions: [], primary: null }), b = await at('en.bone', { lang: 'en', mode: 'language', regions: [], primary: null });
  const claim = (p, text, note, idx = 0) => game.claim(p.player, { session: p.id, idx, text, note });
  const row = async w => (await db.query("SELECT q.status, q.players, count(r.claimed_at)::int claims, array_remove(array_agg(r.note), NULL) notes FROM review_queue q JOIN review_reporters r ON r.review_id=q.id WHERE q.prompt_id='en.bone' AND q.norm=$1 GROUP BY q.id", [w])).rows[0];
  assert.equal((await a.say('wobblebone')).status, 'unknown'); assert.equal((await row('wobblebone')).claims, 0);
  await claim(a, 'wobblebone'); await claim(a, 'wobblebone', ' said in Yonkers '); await claim(a, 'wobblebone');
  assert.deepEqual(await row('wobblebone'), { status: 'pending', players: 1, claims: 1, notes: ['said in Yonkers'] });
  await claim(b, 'wobblebone'); assert.deepEqual([(await row('wobblebone')).players, (await row('wobblebone')).claims], [2, 2]);
  assert.equal((await game.reviews())[0].claims >= 1, true);
  assert.equal((await a.say('wobblebone')).status, 'unknown');
  await claim(a, 'femur'); assert.equal(await row('femur'), undefined);
  await assert.rejects(claim(a, '   ')); await assert.rejects(claim(a, 'future', '', 3)); await assert.rejects(claim({ player: randomUUID(), id: a.id }, 'wobblebone'));
  for (let i = 0; i < 39; i++) await claim(a, 'madeup ' + 'abcdefghij'[i % 10] + 'klmn'[i / 10 | 0]);
  await assert.rejects(claim(a, 'one too many'), /tomorrow/); await claim(a, 'wobblebone', 'still editable');
});
