// Builds data/local-words.json from downloaded Wiktionary category lists.
// usage: node scripts/build-local-words.js <folder with cats.json, map.json, do_words.txt>
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { normalize } from '../core/match.js';
const dir = process.argv[2], json = f => JSON.parse(readFileSync(join(dir, f), 'utf8'));
const cats = json('cats.json'), map = json('map.json');
const NAMES = { en: ['English'], es: ['Spanish'], fr: ['French'], de: ['German'], pt: ['Portuguese'], it: ['Italian'], ja: ['Japanese'], ko: ['Korean'], 'zh-Hans': ['Chinese'], 'zh-Hant': ['Chinese'], hi: ['Hindi'], nl: ['Dutch'], ru: ['Russian'], tr: ['Turkish'],
  ar: ['Arabic', 'Egyptian Arabic', 'Moroccan Arabic', 'Hijazi Arabic', 'Tunisian Arabic', 'North Levantine Arabic', 'South Levantine Arabic'] };
const SCRIPT = { ja: /[\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Han}]/u, ko: /\p{sc=Hangul}/u, 'zh-Hans': /\p{sc=Han}/u, 'zh-Hant': /\p{sc=Han}/u, ar: /\p{sc=Arabic}/u, hi: /\p{sc=Devanagari}/u, ru: /\p{sc=Cyrillic}/u };
const out = {}, missing = [], blockedMissing = [];
for (const [lang, regions] of Object.entries(map)) {
  const blocked = new Set();
  for (const n of NAMES[lang]) for (const s of ['ethnic slurs', 'offensive terms']) (cats[`${n} ${s}`] || (n in { Arabic: 1 } || !n.includes(' ') ? blockedMissing.push(`${n} ${s}`) : 0, [])).forEach?.(w => blocked.add(normalize(w, lang)));
  for (const [region, names] of Object.entries(regions)) {
    const seen = new Map();
    for (const n of names) {
      if (!cats[n]) { missing.push(n); continue; }
      for (const w of cats[n]) {
        const key = normalize(w, lang), proper = lang !== 'de' && /^\p{Lu}/u.test(w);
        if (!key || proper || blocked.has(key) || /^-|-$|\d/.test(w) || w.length > 40 || (key.length < 2 && !SCRIPT[lang]) || (SCRIPT[lang] || /\p{sc=Latin}/u).test(w) === false) continue;
        if (!seen.has(key)) seen.set(key, w);
      }
    }
    if (seen.size >= 25) (out[lang] ??= {})[region] = [...seen.values()];
  }
}
// Wiktionary files Chinese words under Traditional spellings; Simplified players need Simplified ones (macOS only).
const simplify = list => JSON.parse(execFileSync('osascript', ['-l', 'JavaScript', '-e',
  `ObjC.import('Foundation'); function run(a) { return ObjC.unwrap($(a[0]).stringByApplyingTransformReverse('Hant-Hans', false)); }`, JSON.stringify(list)], { encoding: 'utf8' }));
for (const [region, list] of Object.entries(out['zh-Hans'] || {})) out['zh-Hans'][region] = [...new Set(simplify(list))];
writeFileSync(new URL('../data/local-words.json', import.meta.url), JSON.stringify(out));
const known = new Set((out.es?.DO || []).map(w => normalize(w, 'es')));
const slurs = new Set([...(cats['Spanish ethnic slurs'] || []), ...(cats['Spanish offensive terms'] || [])].map(w => normalize(w, 'es')));
const speakers = readFileSync(join(dir, 'do_words.txt'), 'utf8').split('\n').filter(Boolean);
const words = speakers.filter(w => { const k = normalize(w, 'es'); return !known.has(k) && !slurs.has(k); });
writeFileSync(new URL('../data/review-seed.json', import.meta.url), JSON.stringify([{ prompt: 'es.local_word', region: 'DO', source: 'asihablamos', words }]));
for (const [l, r] of Object.entries(out)) console.log(l, Object.entries(r).map(([k, v]) => `${k}:${v.length}`).join(' '));
console.log(`Dominican: ${speakers.length} speaker submissions, ${speakers.length - words.length} already covered or blocked, ${words.length} for review`);
console.log('missing lists:', missing.length, '| missing block lists:', blockedMissing.length);
