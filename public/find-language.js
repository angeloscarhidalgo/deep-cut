// Finds a language from whatever someone types, in any of the game's languages: "inglés", "الإنجليزية", "quiero ingles".
export const clean = s => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC').replace(/ı/g, 'i').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/(^| )ال(?=\p{L}{3})/gu, '$1');
const EXTRA = { 'zh-Hans': ['简体', 'mandarin'], 'zh-Hant': ['繁體', '繁体', 'cantonese', '廣東話'], es: ['castellano'], pt: ['brasileiro'], nl: ['flemish', 'vlaams'], hi: ['हिंदी'] };
const cjk = s => /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}]/u.test(s);

function near(a, b) { // one or two slips in a longer word
  const max = Math.min(a.length, b.length) >= 7 ? 2 : 1;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > max) return false;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) row = row.reduce((out, up, j) => [...out, j ? Math.min(up + 1, out[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1])) : i], []);
  return row[b.length] <= max;
}

export function languageFinder(languages) {
  const codes = Object.keys(languages), speakers = codes.map(l => new Intl.DisplayNames([l], { type: 'language' }));
  const names = codes.map(code => {
    const raw = [languages[code].name, ...(EXTRA[code] || []), ...speakers.flatMap(d => [d.of(code), d.of(code.slice(0, 2))])];
    return [code, [...new Set(raw.map(clean))].filter(Boolean)];
  });
  /** Matching codes, best first. `sure` means one language clearly wins, so Enter may choose it. */
  return text => {
    const q = clean(text);
    if (!q) return { codes, sure: false };
    const words = q.split(' ');
    const score = n => n === q ? 4 : words.includes(n) || (n.includes(' ') && ` ${q} `.includes(` ${n} `)) || (cjk(n) && n.length > 1 && q.includes(n)) ? 3
      : n.startsWith(q) ? 2 : words.some(w => near(w, n)) ? 1 : 0;
    const hits = names.map(([code, list]) => [code, q === code.toLowerCase().replace('-', ' ') ? 4 : Math.max(...list.map(score))]).filter(h => h[1]).sort((a, b) => b[1] - a[1]);
    const best = hits.filter(h => h[1] === hits[0][1]);
    return { codes: best.map(h => h[0]), sure: best.length === 1 };
  };
}
