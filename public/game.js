import { Ocean, easeInOut, easeOut } from './ocean/ocean.js';
import { Sound } from './ocean/sound.js';
import { Music } from './music.js';
import { languageFinder } from './find-language.js';
import { createHelper } from './helper.js';

const $ = id => document.getElementById(id);
const [ui, { languages }] = await Promise.all(['ui.json', 'api/config'].map(u => fetch(u).then(r => r.json())));
const TIERS = { plankton: [10, '#8fa3c4', '🫧'], schooler: [30, '#4de3ff', '🐟'], rare: [60, '#ff7a7a', '🦑'], deepcut: [85, '#b59cff', '🏮'], abyss: [100, '#ffd166', '🌟'] };
const DROP = { plankton: 2600, schooler: 2800, rare: 3200, deepcut: 3800, abyss: 4300 };
const ROUND_MS = 25000, reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const prefs = { byLang: {}, ...(() => { try { return JSON.parse(localStorage.getItem('deepcut.prefs')); } catch { return null; } })() };
const save = () => { try { localStorage.setItem('deepcut.prefs', JSON.stringify(prefs)); } catch { /* storage unavailable */ } };

// English unless the player has chosen: the help bubble greets everyone else in their own language.
let lang = languages[prefs.lang] ? prefs.lang : 'en';
let state = null, ticker = null, busy = false, queuedLang = null, undoTimer = null;
const scene = new Ocean($('ocean'), $('mascot')), sound = new Sound();
// Browsers only allow sound after the first tap or key press, so the music waits for one.
let music = null;
async function startMusic() {
  if (prefs.muted) return;
  await sound.init(); if (sound.ac?.state !== 'running') return;
  if (!music) { music = new Music(sound.ac, sound.master); music.start(); }
}
for (const type of ['pointerup', 'keydown']) addEventListener(type, startMusic);
sound.muted = !!prefs.muted; $('mute').setAttribute('aria-pressed', String(!!prefs.muted));

const num = n => new Intl.NumberFormat(lang).format(n);
const t = (key, vars = {}) => ui[lang][key].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
const regionName = c => new Intl.DisplayNames([lang], { type: 'region' }).of(c);
const listRegions = codes => new Intl.ListFormat(lang).format(codes.map(regionName));
const mine = () => prefs.byLang[lang] ??= { regions: [], primary: null, mode: 'language' };
const poolText = s => t('pool', { pool: s.pool || t('language') });
const el = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
const sameWord = (a, b) => a.toLowerCase() === b.toLowerCase();

// The better the answer, the darker the water: from barely dimmed (Plankton) to nearly black at the edges (Abyss).
const darken = score => { $('shade').style.opacity = score ? (.98 * (score / 100) ** 1.4).toFixed(3) : 0; };
function phase(name) {
  // Between questions the dark lifts, but keeps a little of how deep the whole dive has gone.
  if (name === 'preview') darken(state.total / state.size * .8); else if (name === 'intro' || name === 'done') darken(0);
  document.body.dataset.phase = name; scene.setPhase(name);
  // The krill turns gold once a dive reaches the Abyss.
  $('mascot').firstElementChild.src = `assets/${name !== 'intro' && state?.results.some(r => r.tier === 'abyss') ? 'krill-gold' : 'krill'}.svg`;
  $('intro').hidden = name !== 'intro';
  $('prompt-card').hidden = !['preview', 'answering'].includes(name);
  $('dock').hidden = !['preview', 'answering'].includes(name);
  $('falling').hidden = name !== 'plunge'; if (name !== 'plunge') $('ladder').replaceChildren();
  $('landing').hidden = $('btn-next').hidden = name !== 'landed';
  $('results').hidden = name !== 'done';
}
async function api(path, body) {
  const r = await fetch('api/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await r.json();
  if (!r.ok) throw new Error(data.code === 'crowded' ? t('crowded') : data.error);
  return data;
}
async function run(fn) {
  if (busy) return; busy = true; $('error').textContent = '';
  try { await fn(); } catch (e) { $('error').textContent = e.message; } finally { busy = false; if (queuedLang) { const next = queuedLang; queuedLang = null; switchTo(next); } }
}

// ---- setup ----
function applyLanguage() {
  document.documentElement.lang = lang;
  document.documentElement.dir = languages[lang].rtl ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-i18n]').forEach(n => { n.textContent = t(n.dataset.i18n); });
  document.querySelectorAll('[data-label]').forEach(n => n.setAttribute('aria-label', t(n.dataset.label)));
  $('lang-name').textContent = languages[lang].name; $('setup-lang').textContent = `🌐 ${languages[lang].name}`;
  $('answer').placeholder = t('placeholder'); $('answer').setAttribute('aria-label', t('placeholder'));
  $('regions').replaceChildren(...languages[lang].regions.map(code => {
    const label = el('label'), input = el('input');
    input.type = 'checkbox'; input.value = code; input.checked = mine().regions.includes(code);
    input.addEventListener('change', () => {
      const m = mine();
      m.regions = input.checked ? [...m.regions, code] : m.regions.filter(r => r !== code);
      if (!m.regions.includes(m.primary)) m.primary = m.regions[0] || null;
      if (!m.regions.length) m.mode = 'language';
      else if (input.checked && m.regions.length === 1) m.mode = 'single';
      else if (m.regions.length < 2 && m.mode === 'multi') m.mode = 'single';
      save(); syncSetup();
    });
    label.append(input, el('span', regionName(code))); return label;
  }));
  syncSetup();
}
function syncSetup() {
  const m = mine();
  $('primary-row').hidden = m.regions.length < 2;
  $('primary').replaceChildren(...m.regions.map(c => new Option(regionName(c), c))); $('primary').value = m.primary;
  document.querySelectorAll('[name=mode]').forEach(r => {
    r.disabled = (r.value === 'single' && !m.regions.length) || (r.value === 'multi' && m.regions.length < 2);
    r.checked = r.value === m.mode;
  });
  const who = m.mode === 'single' ? regionName(m.primary) : m.mode === 'multi' ? listRegions(m.regions) : t('language');
  $('summary').textContent = `${languages[lang].name} · ${who} ⚙`;
}

// ---- language ----
const findLanguage = languageFinder(languages);
function listLanguages() {
  const text = $('lang-search').value, { codes, sure } = findLanguage(text), none = !codes.length;
  $('lang-none').textContent = none ? `“${text.trim()}” ✗` : '';
  $('lang-list').replaceChildren(...(none ? Object.keys(languages) : codes).map(code => {
    const b = el('button', languages[code].name); b.type = 'button'; b.lang = code; b.dir = 'auto';
    if (code === lang) b.setAttribute('aria-current', 'true');
    b.addEventListener('click', () => chooseLanguage(code)); return b;
  }));
  return sure ? codes[0] : null;
}
function openLanguages() { $('setup').close(); $('lang-search').value = ''; listLanguages(); $('lang-dialog').showModal(); $('lang-search').focus(); }
function chooseLanguage(code) {
  $('lang-dialog').close();
  if (code !== lang) { if (busy) queuedLang = code; else switchTo(code); }
}
function switchTo(code, undo = true) {
  const before = lang;
  clearInterval(ticker); document.body.classList.remove('hot');
  lang = prefs.lang = code; save(); applyLanguage(); $('error').textContent = ''; phase('intro');
  // The way back is written in the language being left, so it is readable after an accident.
  clearTimeout(undoTimer); $('switched').hidden = !undo;
  if (undo) {
    $('switched-to').textContent = `🌐 ${languages[code].name}`; $('undo-lang').textContent = `↩ ${languages[before].name}`; $('undo-lang').lang = before;
    $('undo-lang').onclick = () => switchTo(before, false); undoTimer = setTimeout(() => { $('switched').hidden = true; }, 15000);
  }
}

// ---- help chat ----
const understand = createHelper(languages);
const say = (code, key, vars = {}) => ui[code][key].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
const nameIn = (code, reader) => new Intl.DisplayNames([reader], { type: 'language' }).of(code);
function message(text, code, choices = [], mine = false) {
  const box = el('div', null, mine ? 'msg mine' : 'msg'); box.append(el('p', text)); box.dir = 'auto'; if (code) box.lang = code;
  if (choices.length) { const row = el('div', null, 'choices'); row.append(...choices.map(([label, act, l]) => { const b = el('button', label); b.type = 'button'; b.dir = 'auto'; if (l) b.lang = l; b.addEventListener('click', act); return b; })); box.append(row); }
  $('help-log').append(box); box.scrollIntoView({ block: 'nearest' });
}
const topicChoices = code => [['help_language', 'language'], ['help_how', 'how'], ['help_score', 'score'], ['help_culture', 'culture']].map(([key, topic]) => [say(code, key), () => { message(say(code, key), code, [], true); answerTopic(topic, code); }]);
const languageChoices = codes => codes.map(c => [languages[c].name, () => helpSwitch(c), c]);
function answerTopic(topic, code) {
  if (topic === 'language') return message('🌐', code, languageChoices(Object.keys(languages)));
  if (topic === 'how') return message(['tagline', 'rule1', 'rule2'].map(k => say(code, k)).join(' '), code);
  if (topic === 'score') return message(['rule2', 'rule3'].map(k => say(code, k)).join(' '), code);
  if (topic === 'culture') return message(say(code, 'help_culture_a'), code, [['⚙', () => { closeHelp(); $('open-setup').click(); }]]);
  message(say(code, 'help_fallback'), code, topicChoices(code));
}
function helpSwitch(code) {
  chooseLanguage(code);
  message(say(code, 'help_done', { language: nameIn(code, code) }), code, topicChoices(code));
}
function openHelp() {
  $('help-panel').hidden = false; $('help').hidden = true; $('help-open').setAttribute('aria-expanded', 'true');
  if (!$('help-log').children.length) {
    message(say(lang, 'help_hello'), lang, topicChoices(lang));
    message('🌐', null, languageChoices(Object.keys(languages)));
    $('help-log').scrollTop = 0;
  }
  $('help-text').focus();
}
function closeHelp() { $('help-panel').hidden = true; $('help').hidden = false; $('help-open').setAttribute('aria-expanded', 'false'); $('help-open').focus(); }
$('help-form').addEventListener('submit', e => {
  e.preventDefault(); const text = $('help-text').value.trim(); if (!text) return;
  $('help-text').value = ''; message(text, null, [], true);
  const r = understand(text, lang);
  if (r.do === 'switch') helpSwitch(r.to);
  else if (r.do === 'offer') message(say(r.to, 'help_offer', { language: nameIn(r.to, r.to) }), r.to, [[languages[r.to].name, () => helpSwitch(r.to), r.to], ...topicChoices(r.to)]);
  else if (r.do === 'choose') message('🌐', r.reply, languageChoices(r.codes));
  else answerTopic(r.topic, r.reply);
});
for (const id of ['help-open', 'help-bubble']) $(id).addEventListener('click', openHelp);
$('help-close').addEventListener('click', closeHelp);
$('help-panel').addEventListener('keydown', e => { if (e.key === 'Escape') closeHelp(); });

// One language at a time, the visitor's own browser languages right after English.
const wanted = (navigator.languages || []).map(tag => /^zh/i.test(tag) ? (/hant|tw|hk|mo/i.test(tag) ? 'zh-Hant' : 'zh-Hans') : tag.slice(0, 2).toLowerCase()).filter(c => languages[c]);
const greet = [...new Set(['en', ...wanted, 'es', 'zh-Hans', 'fr', 'it', 'pt', 'ar', 'hi', 'de', ...Object.keys(languages)])];
let greeting = 0;
const showGreeting = () => { const c = greet[greeting], word = el('span', ui[c].help_short); word.lang = c; word.dir = 'auto'; $('help-bubble').replaceChildren(word); greeting = (greeting + 1) % greet.length; };
showGreeting(); setInterval(showGreeting, 2000);

// ---- bouncing handle ----
{ // Drifts behind the game and changes colour at each edge, like the old DVD screensaver.
  const node = $('handle'), colors = ['#ff5d8f', '#ffd166', '#b59cff', '#4de3ff', '#ff9f5a', '#e8f1ff'], SPEED = 45;
  let x = 40, y = 90, dx = 1, dy = 1, color = 0, last = performance.now();
  const move = now => {
    const step = SPEED * Math.min(.1, (now - last) / 1000), right = Math.max(0, innerWidth - node.offsetWidth), bottom = Math.max(0, innerHeight - node.offsetHeight);
    last = now; x += dx * step; y += dy * step; let hit = false;
    if (x <= 0 || x >= right) { dx = x <= 0 ? 1 : -1; x = Math.min(right, Math.max(0, x)); hit = true; }
    if (y <= 0 || y >= bottom) { dy = y <= 0 ? 1 : -1; y = Math.min(bottom, Math.max(0, y)); hit = true; }
    if (hit) node.style.color = colors[color = (color + 1) % colors.length];
    node.style.transform = `translate(${x}px, ${y}px)`;
    if (!reduced) requestAnimationFrame(move);
  };
  node.style.color = colors[0]; requestAnimationFrame(move);
}

// ---- dive ----
function hud(total = state.total) {
  $('score').textContent = num(Math.round(total)); $('depth').textContent = `${Math.round(total * 10)}m`; music?.depth(total * 10);
  $('dots').replaceChildren(...Array.from({ length: state.size }, (_, i) => {
    const d = el('i'), r = state.results[i];
    if (r) { d.className = 'done'; if (r.tier) d.style.setProperty('--c', TIERS[r.tier][1]); } else if (i === state.idx) d.className = 'now';
    return d;
  }));
}
const begin = practice => { sound.init(); refused = []; return run(async () => {
  state = await api('start', { lang, ...mine(), practice });
  if (state.finished) return finish();
  if (!state.prompt) state = await api('next', { session: state.session });
  sound.event('begin'); showPrompt();
}); };
function showPrompt() {
  $('progress').textContent = `${state.idx + 1} / ${state.size}`;
  $('prompt').textContent = state.prompt; $('pool').textContent = poolText(state);
  $('answer').value = ''; $('answer').disabled = false; $('notice').textContent = ''; document.body.classList.remove('hot');
  // Letters typed while the question appears are kept; sending waits until the window opens.
  phase('preview'); $('answer').focus(); hud(); scene.roundIndex = state.idx; scene.round(state.total * 10);
  const opens = performance.now() + state.previewMs, closes = opens + state.remainingMs, idx = state.idx;
  let open = false, last = 99;
  clearInterval(ticker);
  const tick = () => {
    const now = performance.now();
    if (now < opens) { $('timer').textContent = num(Math.ceil((opens - now) / 1000)); $('bar').style.width = '100%'; return; }
    // Small delay so the server has opened the window too.
    if (!open && now > opens + 60) { open = true; phase('answering'); $('answer').focus(); }
    const left = Math.max(0, closes - now), s = Math.ceil(left / 1000);
    $('timer').textContent = num(s); $('bar').style.width = `${left / ROUND_MS * 100}%`; document.body.classList.toggle('hot', left < 5000);
    if (s !== last) { last = s; if (s <= 3 && s > 0) sound.event('tick'); }
    if (!left && !busy && state.idx === idx && open) submit(true);
  };
  tick(); ticker = setInterval(tick, 100);
}
// Refused guesses of this round. "This should count" sends one to the pool we review; it never changes the score.
let refused = [];
const sendClaim = (r, note) => api('claim', { session: r.session, idx: r.idx, text: r.text, note });
function refuse(text, hinted = null) {
  let r = refused.find(x => x.idx === state.idx && x.text === text);
  if (!r) { r = { session: state.session, idx: state.idx, prompt: state.prompt, text, hinted, claimed: false }; refused.push(r); }
  return r;
}
function claimButton(r, after) {
  const b = el('button', t('should_count'), 'claim'); b.type = 'button';
  b.onclick = async () => { b.disabled = true; try { await sendClaim(r); r.claimed = true; after(); } catch (e) { b.disabled = false; $('error').textContent = e.message; } };
  return b;
}
function listRefused() {
  $('refused').hidden = !refused.length;
  $('refused-list').replaceChildren(...refused.map(r => {
    const li = el('li'), word = el('strong', r.text); word.dir = 'auto'; li.append(word, el('small', r.prompt));
    const thanks = () => {
      const form = el('form'), note = el('input'), send = el('button', t('submit'), 'claim'); note.type = 'text'; note.maxLength = 200; note.dir = 'auto'; note.placeholder = t('claim_note'); note.setAttribute('aria-label', t('claim_note'));
      form.append(note, send); form.onsubmit = async e => { e.preventDefault(); if (!note.value.trim()) return; send.disabled = true; try { await sendClaim(r, note.value); form.replaceWith(el('p', `“${note.value.trim()}”`, 'hint')); } catch (err) { send.disabled = false; $('error').textContent = err.message; } };
      li.querySelector('.claim')?.remove(); li.append(el('p', `✓ ${t('claim_thanks')}`, 'thanks'), form);
    };
    if (r.claimed) thanks(); else li.append(claimButton(r, thanks)); return li;
  }));
}
// "Did you mean → purple": the word is also put in the box, so pressing Enter or the word confirms it.
function suggest(text, typed) {
  const word = el('button', text, 'suggestion'); word.type = 'button'; word.title = t('confirm'); word.onclick = () => { $('answer').value = text; submit(false); };
  const lead = el('em', `${t('did_you_mean')} ${document.documentElement.dir === 'rtl' ? '←' : '→'} `);
  $('notice').replaceChildren(lead, word); if ($('answer').value === typed) $('answer').value = text; $('answer').focus();
}
const submit = timeout => run(async () => {
  const before = state.total, typed = $('answer').value; // the player may already be typing the next try when the reply arrives
  const r = await api('answer', { session: state.session, idx: state.idx, text: typed, timeout });
  if (r.status === 'unknown') { sound.event('reject'); 
    const r2 = refuse(typed.trim()), idx = state.idx;
    $('notice').replaceChildren(t('wrong') + ' ', r2.claimed ? '✓' : claimButton(r2, () => { if (state.idx === idx && document.body.dataset.phase === 'answering') { $('notice').textContent = `✓ ${t('claim_thanks')}`; $('answer').focus(); } }));
    if ($('answer').value === typed) $('answer').select(); return; }
  if (r.status === 'correction') { sound.event('tier'); refuse(typed.trim(), r.text); suggest(r.text, typed); return; }
  clearInterval(ticker); document.body.classList.remove('hot');
  // Sent at the bell and not on the list: the results screen still offers "This should count".
  if (r.status === 'timeout' && typed.trim()) refuse(typed.trim());
  state = r.state; const result = state.results.at(-1);
  if (r.status === 'stale') { if (state.finished) return finish(); state = await api('next', { session: state.session }); return showPrompt(); }
  // Taking the suggestion settles it: the misspelling needs no review.
  refused = refused.filter(x => x.claimed || !x.hinted || x.hinted !== result.raw);
  sound.event('submit');
  if (result.tier) await plunge(result, before); else sound.event('miss');
  land(result, before);
});
async function plunge(result, before) {
  document.documentElement.style.setProperty('--tier', TIERS[result.tier][1]);
  phase('plunge'); $('falling').textContent = result.raw;
  $('ladder').replaceChildren(...Object.entries(TIERS).map(([id, [score, color]]) => {
    const line = el('div', null, 'tier-line'); line.dataset.score = score; line.style.setProperty('--c', color); line.append(el('span', `${t(id)} · ${num(score)}`)); return line;
  }));
  sound.event('sink'); const start = performance.now(), length = reduced ? 1 : DROP[result.tier];
  await new Promise(done => {
    const frame = now => {
      const p = Math.min(1, (now - start) / length), e = easeInOut(p);
      scene.drop(before * 10, result, p);
      const sway = reduced ? 0 : Math.sin(p * 16) * (1 - p) * 16;
      $('falling').style.left = `calc(50% + ${sway}px)`; $('falling').style.top = `${scene.layout().height / 2 - 60}px`;
      for (const line of $('ladder').children) if (!line.classList.contains('active') && e * result.score >= line.dataset.score - .5) { line.classList.add('active'); sound.event('tier'); }
      hud(before + result.score * e); darken(Math.max(before / state.size * .8, result.score * e));
      if (p < 1) requestAnimationFrame(frame); else done();
    };
    requestAnimationFrame(frame);
  });
}
const replay = (id, name, ms = 700) => { const n = $(id); n.classList.remove(name); void n.offsetWidth; n.classList.add(name); setTimeout(() => n.classList.remove(name), ms); };
function land(result, before) {
  phase('landed'); hud(); scene.target = state.total * 10; scene.moveCamera(state.total * 10 + 30, 500);
  const color = result.tier ? TIERS[result.tier][1] : '#8fa3c4'; document.documentElement.style.setProperty('--tier', color);
  $('land-icon').hidden = !result.tier; if (result.tier) { $('land-icon').src = `assets/${result.tier === 'abyss' ? 'krill-gold' : result.tier}.svg`; sound.event(result.tier); }
  $('land-icon').style.visibility = result.tier === 'abyss' ? 'hidden' : ''; // the golden krill swims into its place
  $('land-tier').textContent = t(result.tier || 'miss');
  $('land-answer').textContent = result.tier ? (sameWord(result.raw, result.answer) ? `“${result.raw}”` : `“${result.raw}” → ${result.answer}`) : t('timeout');
  $('land-points').replaceChildren(el('b', `+${num(result.score)}`), ` · ${result.score * 10}m`);
  $('land-note').textContent = result.tier ? evidence(result) : '';
  if (result.score >= 60) { // Rare or better: flash, jolt and a burst. The best answer also slams the score.
    scene.burst(color, result.score === 100 ? 60 : 30); replay('flash', 'on');
    if (!reduced) replay('game', 'shake'); if (result.score === 100) { scene.goldLandAt = performance.now(); replay('score', 'slam'); if (!reduced) replay('mascot', 'celebrate', 1300); }
  }
  $('btn-next').textContent = state.finished ? `${t('surface')} ▲` : `${t('descend')} ▼`; $('btn-next').focus();
}
const evidence = r => r.provisional ? t(r.estimated ? 'estimated' : 'provisional', { n: num(r.sample), needed: num(state.minPlayers) })
  : t('real', { pct: num(Math.max(0.1, Math.round(r.share * 1000) / 10)), n: num(r.sample) });
function finish() {
  music?.depth(0);
  clearInterval(ticker); sound.event('surface'); phase('done'); scene.moveCamera(-45, 3000, easeOut);
  $('total').textContent = `${num(state.total)} / ${num(state.size * 100)}`; $('end-pool').textContent = poolText(state); $('share-status').textContent = '';
  $('chart').replaceChildren(...state.results.map(r => { const i = el('i'); i.style.setProperty('--d', `${Math.max(3, Math.min(96, r.score))}%`); i.style.setProperty('--c', r.tier ? TIERS[r.tier][1] : '#43556b'); return i; }));
  $('recap').replaceChildren(...state.results.map(r => {
    const li = el('li', r.prompt), s = el('strong', r.tier ? `${r.raw} · ${t(r.tier)} · ${num(r.score)}` : `✗ ${num(0)}`); s.style.color = r.tier ? TIERS[r.tier][1] : ''; li.append(el('br'), s);
    if (r.tier) li.append(el('small', evidence(r))); return li;
  }));
  listRefused();
  $('results').scrollTop = 0; $('results').focus();
}
async function share() {
  const text = `Deep Cut ${state.day} (${state.scopeKey})\n${state.results.map(r => r.tier ? TIERS[r.tier][2] : '⬛').join('')} ${state.total}${state.provisional ? '*' : ''} · ${state.total * 10}m`;
  try { await navigator.clipboard.writeText(text); $('share-status').textContent = t('copied'); } catch { $('share-status').textContent = text; }
}

for (const id of ['open-lang', 'setup-lang']) $(id).addEventListener('click', openLanguages);
$('lang-close').addEventListener('click', () => $('lang-dialog').close());
$('lang-search').addEventListener('input', listLanguages);
$('lang-form').addEventListener('submit', e => { e.preventDefault(); const code = listLanguages(); if (code) chooseLanguage(code); });
$('primary').addEventListener('change', () => { mine().primary = $('primary').value; save(); syncSetup(); });
document.querySelectorAll('[name=mode]').forEach(r => r.addEventListener('change', () => { mine().mode = r.value; save(); syncSetup(); }));
for (const id of ['summary', 'open-setup']) $(id).addEventListener('click', () => { if ($('intro').hidden) phase('intro'); $('setup').showModal(); });
$('mute').addEventListener('click', () => { prefs.muted = !prefs.muted; save(); sound.mute(prefs.muted); startMusic(); $('mute').setAttribute('aria-pressed', String(prefs.muted)); });
$('btn-start').addEventListener('click', () => begin(false));
for (const id of ['btn-practice', 'btn-again']) $(id).addEventListener('click', () => begin(true));
$('answer-form').addEventListener('submit', e => { e.preventDefault(); if ($('answer').value.trim() && document.body.dataset.phase === 'answering') submit(false); });
$('btn-next').addEventListener('click', () => run(async () => { if (state.finished) return finish(); state = await api('next', { session: state.session }); sound.event('begin'); showPrompt(); }));
$('btn-share').addEventListener('click', share);
applyLanguage(); phase('intro');

// On your own computer only: localhost:3060/?preview=abyss shows a landing without playing or scoring.
const sample = new URLSearchParams(location.search).get('preview');
if (TIERS[sample] && location.hostname === 'localhost') {
  const from = Math.min(600, Math.max(0, Number(new URLSearchParams(location.search).get('from')) || 0)); // points already scored
  const result = { tier: sample, score: TIERS[sample][0], raw: 'PREVIEW', answer: 'PREVIEW', provisional: true, estimated: true, sample: 0 };
  state = { idx: 0, size: 7, total: from + result.score, results: [result], minPlayers: 30, finished: true };
  $('btn-next').addEventListener('click', e => { e.stopImmediatePropagation(); location.href = location.pathname; }, true);
  setTimeout(() => plunge(result, from).then(() => land(result, from)), 600);
}
