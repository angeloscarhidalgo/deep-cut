// A scope decides which players share a challenge and which players define rarity.
export function makeScope({ lang, mode, regions = [], primary }, allowed) {
  const chosen = [...new Set(regions)].filter(r => allowed.includes(r)).sort();
  if (mode === 'language') return { lang, mode, regions: [], key: `${lang}:*` };
  if (mode === 'single') {
    if (!allowed.includes(primary)) throw new Error('Choose a primary region first.');
    return { lang, mode, regions: [primary], key: `${lang}:${primary}` };
  }
  if (mode === 'multi') {
    if (chosen.length < 2) throw new Error('Choose at least two regions.');
    return { lang, mode, regions: chosen, key: `${lang}:${chosen.join('+')}` };
  }
  throw new Error('Unknown competition mode.');
}
/** A prompt tied to regions is playable only when it covers every region in the scope. */
export const promptFits = (promptRegions, scope, wide = false) =>
  !promptRegions.length || (wide && !scope.regions.length) || (scope.regions.length > 0 && scope.regions.every(r => promptRegions.includes(r)));
/** With several regions in play, answers belonging only to outside regions do not count. */
export const answerFits = (answerRegions, scope) =>
  !answerRegions.length || !scope.regions.length || answerRegions.some(r => scope.regions.includes(r));

export function seededShuffle(items, seed) {
  let h = 2166136261;
  for (const c of seed) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
  const rand = () => { h |= 0; h = h + 0x6D2B79F5 | 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
// Similar questions, so one round never feels like the same question again and again.
const FAMILIES = [/^(geo_|latam|capital|currency|us_state)/, /^(river|mountain|lake|volcano|desert|sea)$/, /^(planet|constellation|moon)$/, /^(bird|insect|dinosaur|mammal|fish|dog|cat_breed|horse_breed)$/,
  /^(fruit|cheese|pasta|bread|dessert|soup|drink)$/, /^(sport|ball_sport|martial_art|football_club|nba_team)$/, /^(painter|composer|nobel_literature|us_president|shakespeare)$/, /^(music_genre|instrument|dance)$/];
const family = id => { const concept = id.slice(id.indexOf('.') + 1), i = FAMILIES.findIndex(f => f.test(concept)); return i < 0 ? concept : i; };
/**
 * One round: up to two region prompts, the rest shared across the language, at most two alike while there is a choice.
 * recent: prompt ids already used, newest first. They come back only when nothing fresher is left, oldest first.
 */
export function pickDaily(prompts, scope, seed, size = 7, recent = []) {
  const age = p => { const i = recent.indexOf(p.id); return i < 0 ? Infinity : i; };
  const fit = seededShuffle(prompts.filter(p => promptFits(p.regions, scope, p.wide)), seed)
    .map(p => ({ p, age: age(p) })).sort((a, b) => a.age === b.age ? 0 : b.age - a.age).map(x => x.p);
  const local = fit.filter(p => p.regions.length).slice(0, 2), count = new Map(), picked = [...local], alike = [];
  for (const p of fit.filter(p => !p.regions.length)) {
    if (picked.length >= size) break;
    const f = family(p.id), n = count.get(f) || 0;
    if (n < 2) { picked.push(p); count.set(f, n + 1); } else alike.push(p);
  }
  picked.push(...alike.slice(0, size - picked.length));
  return seededShuffle(picked, seed + '#order').map(p => p.id);
}
