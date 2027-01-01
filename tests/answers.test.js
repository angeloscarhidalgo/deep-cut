import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { allPrompts, ESTIMATES } from '../server/db.js';
import { normalize, singular, matchAnswer } from '../core/match.js';
import { TIERS } from '../core/rarity.js';
import { STATE_SHORT } from '../data/short-forms.js';
import { COUNTRY_NAMES } from '../server/short-names.js';

const prompts = await allPrompts();
const words = (p, lang) => new Set(p.answers.flatMap(a => a.forms.map(f => singular(normalize(f.text, lang), lang).replace(/ /g, ''))));

test('about 5,000 well-known and harder answers are accepted in English and Spanish', () => {
  const missing = [];
  for (const line of readFileSync(new URL('./well-known.txt', import.meta.url), 'utf8').trim().split('\n')) {
    const [id, list] = line.split(/:(.*)/s), [lang, concept] = id.split('.'), known = words(prompts.find(p => p.lang === lang && p.concept === concept), lang);
    for (const w of list.split(',')) if (!known.has(singular(normalize(w, lang), lang).replace(/ /g, ''))) missing.push(`${id}: ${w}`);
  }
  assert.deepEqual(missing, []);
});

test('Creole counts as a language wherever it was added by name', () => {
  for (const [lang, w] of Object.entries({ en: 'creole', es: 'criollo', fr: 'créole', de: 'kreolisch', pt: 'crioulo', it: 'creolo', nl: 'creools' }))
    assert.ok(words(prompts.find(p => p.lang === lang && p.concept === 'language'), lang).has(singular(normalize(w, lang), lang)), lang);
});

test('every newly added answer has a rarity estimate', () => {
  for (const name of ['common', 'deeper']) {
  const read = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url), 'utf8')), added = read(`${name}-familiarity.json`), rows = read(`${name}-answers.json`);
  let n = 0;
  for (const [id, tiers] of Object.entries(added)) for (const key of Object.values(tiers).flat()) { n++; assert.ok(rows[id].some(r => r[0] === key) && ESTIMATES.has(`${id}.${key}`), `${id}.${key}`); }
  assert.ok(n > 10000);
  }
});

test('answers real players were refused are accepted now', () => {
  for (const [id, list] of Object.entries({ 'en.geo_island': 'virgin islands', 'en.geo_americas': 'virgin islands', 'en.language': 'french creole,creole', 'en.cat_breed': 'manee', 'en.instrument': 'omni', 'en.video_game': 'lethal company,hades 2', 'en.painter': 'jasper johns' }))
    for (const w of list.split(',')) assert.ok(words(prompts.find(p => `${p.lang}.${p.concept}` === id), 'en').has(singular(normalize(w, 'en'), 'en').replace(/ /g, '')), `${id}: ${w}`);
});

const forms = (id, region) => { const [lang, concept] = id.split('.'), p = prompts.find(x => x.lang === lang && x.concept === concept);
  return p.answers.filter(a => !region || !a.regions.length || a.regions.includes(region)).flatMap(a => a.forms.map(f => ({ answerId: `${id}.${a.key}`, text: f.text, regions: [], canonical: a.key,
    level: Object.keys(TIERS).indexOf(ESTIMATES.get(`${id}.${a.key}`)) }))); };

test('a misspelled word suggests the one that was meant', () => {
  for (const [id, guess, meant] of [['en.local_word', 'brik', 'brick'], ['en.local_word', 'slyme', 'slime'], ['en.local_word', 'deadas', 'deadass'], ['en.geo_africa', 'equitoral guinea', 'equatorial guinea'],
    ['en.geo_africa', 'madagasgar', 'madagascar'], ['en.instrument', 'saxaphone', 'saxophone'], ['en.instrument', 'guitr', 'guitar'], ['es.geo_africa', 'madagazcar', 'madagascar'], ['es.instrument', 'gitarra', 'guitarra'], ['fr.geo_africa', 'madagascarr', 'madagascar']]) {
    const hit = matchAnswer(guess, forms(id), { lang: id.slice(0, 2) });
    assert.ok(hit && normalize(hit.text, id.slice(0, 2)) === meant, `${guess} gave ${hit?.text}`);
  }
});

test('part of a name suggests the full name, but only where the part is not itself right', () => {
  const africa = forms('en.geo_africa');
  assert.equal(matchAnswer('Guinea', africa, { lang: 'en' }).kind, 'exact');
  const without = africa.filter(f => !/^(papua new )?guinea$/i.test(f.text) && !/bissau|conakry|republic|^guin/i.test(f.text));
  const hit = matchAnswer('Guinea', without, { lang: 'en' });
  assert.equal(hit.kind, 'part'); assert.match(hit.text, /equatorial guinea/i);
  assert.equal(matchAnswer('zzzzz', africa, { lang: 'en' }), null);
});

test('street slang counts, and place words stay with their place', () => {
  const has = (lang, region, list) => { const known = new Set(forms(`${lang}.local_word`, region).map(f => normalize(f.text, lang))); return list.filter(w => !known.has(normalize(w, lang))); };
  assert.deepEqual(has('en', 'US', ['brick', 'muddy', 'mud', 'slime', 'gang', 'deadass', 'jawn', 'hella', 'yinz', 'wicked', 'jit', 'ope', 'uffda', 'opp', 'bruh', 'finna', 'bodega', 'apizza', 'skookum', 'cackalacky']), []);
  assert.deepEqual(has('en', 'CA', ['mandem', 'nize it', 'toque']), []); assert.deepEqual(has('en', 'GB', ['bruv', 'innit']), []); assert.deepEqual(has('en', 'AU', ['arvo', 'servo']), []);
  assert.deepEqual(has('es', 'MX', ['güey', 'chido']), []); assert.deepEqual(has('es', 'CO', ['parce', 'parcero']), []); assert.deepEqual(has('es', 'VE', ['chamo']), []); assert.deepEqual(has('es', 'ES', ['guay', 'chaval']), []);
  assert.deepEqual(has('fr', 'HT', ['zanmi', 'timoun']), []);
  assert.deepEqual(has('en', 'GB', ['hooky bobbing']), ['hooky bobbing']);
});

test('no slurs reach the word lists', () => {
  const bad = ['\x6e\x69\x67\x67\x65\x72', '\x66\x61\x67\x67\x6f\x74', '\x6b\x69\x6b\x65', '\x73\x70\x69\x63', '\x63\x68\x69\x6e\x6b', '\x77\x65\x74\x62\x61\x63\x6b'];
  const all = new Set(forms('en.local_word').map(f => normalize(f.text, 'en')));
  assert.deepEqual(bad.filter(w => all.has(w)), []);
});

test('short forms of countries and states are accepted', () => {
  for (const [id, list] of Object.entries({ 'en.geo_asia': 'UAE,U.A.E.,KSA,DPRK,ROK,PRC', 'en.geo_africa': 'DRC,CAR,RSA', 'en.geo_europe': 'UK,GB', 'en.geo_oceania': 'PNG,NZ,FSM', 'en.geo_americas': 'USA,US', 'es.geo_asia': 'EAU', 'es.geo_americas': 'EEUU,EE. UU.,RD',
    'fr.geo_asia': 'EAU', 'pt.geo_americas': 'EUA', 'de.geo_asia': 'VAE', 'ru.geo_asia': 'ОАЭ', 'tr.geo_asia': 'BAE', 'en.us_state': Object.values(STATE_SHORT).join(','), 'es.us_state': 'NY,CT,NJ' }))
    for (const w of list.split(',')) assert.equal(matchAnswer(w, forms(id), { lang: id.slice(0, 2) })?.kind, 'exact', `${id}: ${w}`);
  // Each code belongs to its own state and no other.
  for (const [name, code] of Object.entries(STATE_SHORT)) { const all = forms('en.us_state'), owners = new Set(all.filter(f => normalize(f.text, 'en') === code.toLowerCase()).map(f => f.answerId));
    assert.deepEqual([...owners], [all.find(f => f.text === name).answerId], code); }
});

test('a country name or its short form leads to the airline named after it', () => {
  const airlines = forms('en.airline');
  assert.match(matchAnswer('united arab emirates', airlines, { lang: 'en' }).text, /^emirates$/i);
  assert.equal(COUNTRY_NAMES.get('en.uae'), 'United Arab Emirates'); assert.equal(COUNTRY_NAMES.get('es.eau'), 'Emiratos Árabes Unidos');
});
