import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { allPrompts, ESTIMATES } from '../server/db.js';
import { normalize, singular } from '../core/match.js';

const prompts = await allPrompts();
const words = (p, lang) => new Set(p.answers.flatMap(a => a.forms.map(f => singular(normalize(f.text, lang), lang).replace(/ /g, ''))));

test('about 4,000 well-known answers are accepted in English and Spanish', () => {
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
  const read = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url), 'utf8')), added = read('common-familiarity.json'), rows = read('common-answers.json');
  let n = 0;
  for (const [id, tiers] of Object.entries(added)) for (const key of Object.values(tiers).flat()) { n++; assert.ok(rows[id].some(r => r[0] === key) && ESTIMATES.has(`${id}.${key}`), `${id}.${key}`); }
  assert.ok(n > 10000);
});
