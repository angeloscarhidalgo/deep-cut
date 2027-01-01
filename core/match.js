// Language-aware answer normalisation and matching. Pure functions, no I/O.
const ARTICLES = {
  en: ['the', 'a', 'an'], es: ['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas'],
  fr: ['le', 'la', 'les', 'un', 'une', 'l', 'd'], de: ['der', 'die', 'das', 'ein', 'eine'],
  pt: ['o', 'a', 'os', 'as', 'um', 'uma'], it: ['il', 'lo', 'la', 'i', 'gli', 'le', 'un', 'una', 'l'],
  nl: ['de', 'het', 'een'],
};
const PLURALS = new Set(['en', 'es', 'pt', 'fr']);

export function normalize(value, lang = 'en') {
  let s = String(value).normalize('NFKC').toLowerCase();
  // Remove diacritics from Latin/Greek/Cyrillic only: Hindi vowel signs, Japanese
  // voicing marks and Hangul must survive.
  s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC');
  s = s.replace(/ß/g, 'ss').replace(/ı/g, 'i').replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/ł/g, 'l');
  if (lang === 'ar') {
    s = s.replace(/[\u064b-\u065f\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
  }
  if (lang === 'ja') s = s.replace(/[\u30a1-\u30f6]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
  s = s.replace(/&/g, ' and ').replace(/[^\p{L}\p{M}\p{N}ー]+/gu, ' ').trim();
  const articles = ARTICLES[lang];
  let words = s.split(/\s+/);
  if (articles) while (words.length > 1 && articles.includes(words[0])) words = words.slice(1);
  return words.join(/^(ja|zh)/.test(lang) ? '' : ' ');
}

export function singular(s, lang = 'en') {
  if (!PLURALS.has(lang)) return s;
  if (s.length > 5 && /[^aeious]es$/.test(s) && lang !== 'fr' && lang !== 'en') return s.slice(0, -2);
  return s.length > 3 && s.endsWith('s') && !s.endsWith('ss') ? s.slice(0, -1) : s;
}

export function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i), above = row;
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? above[j - 2] + 1 : Infinity); // two letters swapped
    above = row; row = next;
  }
  return row[b.length];
}

// Spelled as it sounds: brik is brick, slyme is slime.
const soundKey = key => key.replace(/ph/g, 'f').replace(/ck|[cq]/g, 'k').replace(/y/g, 'i').replace(/z/g, 's').replace(/(.)\1/g, '$1');

const SMALL = new Set(['of', 'the', 'and', 'de', 'la', 'le', 'du', 'del', 'des', 'der', 'die', 'das', 'und', 'et', 'y', 'e', 'do', 'da', 'di', 'van']);
const initials = key => { const w = key.split(' '); return w.length < 3 ? [] : [w, w.filter(x => !SMALL.has(x))].map(l => l.map(x => x[0]).join('')); };

// "Guinea" where only Equatorial Guinea fits: offer the best-known answer that contains the whole word.
// It works both ways: "United Arab Emirates" offers the airline Emirates. Initials count too: "fsm", "lotr".
function partOf(key, keyed, prefer) {
  const wellKnown = keyed.filter(f => f.level >= 0 && f.level <= 3);
  let inside = [];
  if (key.length >= 5) inside = wellKnown.filter(f => f.key.startsWith(key + ' ') || f.key.endsWith(' ' + key));
  if (!inside.length && key.includes(' ')) inside = wellKnown.filter(f => f.key.length >= 5 && key.endsWith(' ' + f.key));
  if (!inside.length && /^[a-z]{3,6}$/.test(key)) inside = wellKnown.filter(f => initials(f.key).includes(key));
  if (!inside.length) return null;
  const top = Math.min(...inside.map(f => f.level));
  const best = inside.filter(f => f.level === top).sort((a, b) => a.key.length - b.key.length);
  return { ...prefer(best.filter(f => f.key.length === best[0].key.length)), kind: 'part' };
}

/**
 * forms: [{ answerId, text, regions: string[] }]. An empty regions list means language-wide.
 * scope: region codes in play; [] means the whole language.
 * known: normalised words that are real answers elsewhere, so must never be "corrected"
 *        into something different (typing Austria must not become Australia).
 */
export function matchAnswer(input, forms, { lang = 'en', scope = [], known = new Set() } = {}) {
  const key = normalize(input, lang);
  if (!key) return null;
  const local = f => f.regions.some(r => scope.includes(r)) ? 0 : f.regions.length ? 2 : 1;
  const prefer = list => list.sort((x, y) => local(x) - local(y))[0];
  const keyed = forms.map(f => ({ ...f, key: f.key ?? normalize(f.text, lang) }));

  const exact = keyed.filter(f => f.key === key);
  if (exact.length) return { ...prefer(exact), kind: 'exact' };
  const sKey = singular(key, lang);
  const plural = keyed.filter(f => singular(f.key, lang) === sKey);
  if (plural.length) return { ...prefer(plural), kind: 'plural' };
  // "yak ball" and "yakball", "360 ball" and "360ball".
  const solid = s => s.replace(/ /g, ''), joined = keyed.filter(f => solid(singular(f.key, lang)) === solid(sKey));
  if (new Set(joined.map(f => f.answerId)).size === 1) return { ...prefer(joined), kind: 'plural' };
  if (known.has(key)) return null;

  // Suggestions only: the player always confirms them.
  const slips = (a, b) => { const n = Math.min(a.length, b.length); return n >= 11 ? 3 : n >= 7 ? 2 : n >= 5 || (n === 4 && a[0] === b[0]) ? 1 : 0; };
  const near = [], sound = key.length >= 4 && soundKey(key);
  for (const f of keyed) {
    if (sound && soundKey(f.key) === sound) { near.push({ ...f, d: 0 }); continue; }
    const text = singular(f.key, lang), max = slips(text, sKey);
    if (!max || Math.abs(text.length - sKey.length) > max) continue;
    const d = distance(sKey, text);
    if (d <= max) near.push({ ...f, d });
  }
  if (!near.length) return partOf(key, keyed, prefer);
  const min = Math.min(...near.map(f => f.d));
  let best = near.filter(f => f.d === min);
  // Equally close: a far better-known answer is the likelier meaning (the player still confirms it).
  const levels = best.map(f => f.level ?? -1);
  if (!levels.includes(-1)) best = best.filter(f => f.level === Math.min(...levels));
  // Two different answers equally close: refuse to guess.
  if (new Set(best.map(f => f.answerId)).size > 1) return null;
  return { ...prefer(best), kind: 'typo' };
}
