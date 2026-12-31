import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { openDb, allPrompts, ESTIMATES } from '../server/db.js';
import { createGame } from '../server/game.js';
import { makeScope, pickDaily } from '../core/scope.js';
import { matchAnswer } from '../core/match.js';
import { LANGUAGES } from '../data/languages.js';

const prompts = await allPrompts(), db = await openDb();
after(() => db.close());
const list = lang => prompts.filter(p => p.lang === lang).map(p => ({ id: `${lang}.${p.concept}`, regions: p.regions, wide: !!p.wide }));

test('five rounds in a row never repeat a question, in any language', () => {
  for (const [lang, l] of Object.entries(LANGUAGES)) for (const scope of [makeScope({ lang, mode: 'language' }, l.regions), makeScope({ lang, mode: 'single', primary: l.regions[0] }, l.regions)]) {
    const seen = [], shared = new Set(list(lang).filter(p => !p.regions.length).map(p => p.id));
    for (let day = 0; day < 5; day++) {
      const ids = pickDaily(list(lang), scope, `day${day}`, 7, seen.flat());
      assert.equal(new Set(ids).size, 7);
      assert.ok(!ids.some(id => shared.has(id) && seen.flat().includes(id)), `${lang} repeated on day ${day}`);
      seen.unshift(ids);
    }
  }
});

test('one round has at most two country or map questions of the same kind', () => {
  const scope = makeScope({ lang: 'en', mode: 'language' }, LANGUAGES.en.regions);
  for (let i = 0; i < 50; i++) assert.ok(pickDaily(list('en'), scope, 's' + i).filter(id => /^en\.(geo_|capital|currency|us_state)/.test(id)).length <= 2);
});

test('practice does not give a player questions they just had', async () => {
  let clock = Date.UTC(2032, 0, 1);
  const game = createGame(db, { now: () => clock }), player = randomUUID(), seen = new Set();
  for (let i = 0; i < 4; i++) {
    const s = await game.start(player, { lang: 'en', mode: 'language', regions: [], primary: null, practice: true });
    for (const id of (await db.query('SELECT prompt_ids FROM sessions WHERE id=$1', [s.session])).rows[0].prompt_ids) {
      if (id.endsWith('.local_word')) continue;
      assert.ok(!seen.has(id), id); seen.add(id);
    }
  }
});

test('the obvious answers to the new questions are accepted', () => {
  const Q = {
    en: { bird: 'crow,seagull,pigeon,dove', mammal: 'dog,cow,whale,mouse', insect: 'ladybug,cockroach', fish: 'tuna,shark,goldfish', sport: 'soccer,baseball,swimming', drink: 'water,soda,coke', car_brand: 'tesla,ford', mountain: 'everest,kilimanjaro', sea: 'atlantic,black sea,mediterranean', painter: 'picasso,monet,da vinci', us_president: 'obama,jfk', capital: 'paris,dc', currency: 'dollar,peso,euro', video_game: 'minecraft,gta,tetris', nba_team: 'lakers,sixers', football_club: 'barcelona,arsenal', music_genre: 'metal,rap,bachata' },
    es: { mammal: 'perro,vaca,chivo', bird: 'paloma,gallina', drink: 'agua,refresco,jugo', sport: 'pelota,béisbol', music_genre: 'bachata,merengue,dembow', river: 'yaque del norte', mountain: 'pico duarte' },
  };
  for (const [lang, topics] of Object.entries(Q)) for (const [concept, words] of Object.entries(topics)) {
    const forms = prompts.find(p => p.lang === lang && p.concept === concept).answers.flatMap(a => a.forms.map(f => ({ answerId: a.key, text: f.text, regions: [] })));
    for (const w of words.split(',')) assert.ok(['exact', 'plural'].includes(matchAnswer(w, forms, { lang })?.kind), `${lang}.${concept}: ${w}`);
  }
});

test('every new question can score low and high', () => {
  for (const p of prompts.filter(p => !p.regions.length)) {
    const tiers = new Set(p.answers.map(a => ESTIMATES.get(`${p.lang}.${p.concept}.${a.key}`)));
    assert.ok(tiers.has('plankton') && tiers.has('deepcut'), `${p.lang}.${p.concept}`);
  }
});
