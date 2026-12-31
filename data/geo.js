import { normalize } from '../core/match.js';
// Country prompts for all 15 languages. Names come from Unicode CLDR through Intl, not from
// machine translation. Countries on two continents are accepted for both.
const S = s => s.split(' ');
export const CONTINENTS = {
  africa: S('DZ AO BJ BW BF BI CV CM CF TD KM CG CD CI DJ EG GQ ER SZ ET GA GM GH GN GW KE LS LR LY MG MW ML MR MU MA MZ NA NE NG RW ST SN SC SL SO ZA SS SD TZ TG TN UG ZM ZW'),
  europe: S('AL AD AM AT AZ BY BE BA BG HR CY CZ DK EE FI FR GE DE GR HU IS IE IT KZ XK LV LI LT LU MT MD MC ME NL MK NO PL PT RO RU SM RS SK SI ES SE CH TR UA GB VA'),
  asia: S('AF AM AZ BH BD BT BN KH CN CY EG GE IN ID IR IQ IL JP JO KZ KW KG LA LB MY MV MN MM NP KP OM PK PS PH QA RU SA SG KR LK SY TW TJ TH TL TR TM AE UZ VN YE'),
  americas: S('AG AR BS BB BZ BO BR CA CL CO CR CU DM DO EC SV GD GT GY HT HN JM MX NI PA PY PE KN LC VC SR TT US UY VE'),
  oceania: S('AU FJ KI MH FM NR NZ PW PG WS SB TO TV VU'),
};
// Not independent states, but people reasonably name them. Accepted without changing the question.
const TERRITORIES = {
  africa: S('EH RE YT'), europe: S('FO GI JE GG IM AX'), asia: S('HK MO'), oceania: S('GU PF NC CK NU AS MP WF TK'),
  americas: S('PR GL AW CW SX BM KY VI VG AI MS TC GP MQ GF MF BL PM FK'),
};
const ISLAND_TERRITORIES = S('PR GL AW CW BM KY VI VG AI MS TC GP MQ GU PF NC CK NU AS MP FO JE GG IM RE YT FK');
const UK = { en: ['England', 'Scotland', 'Wales', 'Northern Ireland'], es: ['Inglaterra', 'Escocia', 'Gales', 'Irlanda del Norte'] };
const ISLANDS = S('AG BH BS BB BN CV KM CU CY DM DO FJ GB GD HT IS ID IE JM JP KI LK MG MV MT MH MU FM NR NZ PW PG PH KN LC VC WS ST SC SG SB TW TL TO TT TV VU');
export const LANG_CODES = S('en es fr de pt it ja ko zh ar hi nl ru tr bn ur pa ta te mr gu fa he sw am yo ig ha zu xh so pl cs sk hu ro bg el sv no da fi is ga cy eu ca gl uk sr hr sl lt lv et ka hy az kk uz mn th vi lo km my id ms tl ne si qu gn ht mt sq la eo jv su ceb ilo ku ps sd ug tg tk bo dz as or pa sa kok sat mai bho doi ks mni nv chr ay nah arn iu kl mi sm to fj haw ty rap br kw gv gd co sc fur oc ast an wa lb fy li nds gsw yi rm se fo ba tt cv ce os ab av udm lad rw rn ny sn st tn ts ss ve nr nso lg ln kg lu ff wo bm ee ak tw om ti aa wal kab zgh dv pap srn vo ia grc ang cop syr akk egy sux tok yue wuu nan hak bem sg mos dyu men tem kri pcm');
const W = { // wording drafted by AI, awaiting native review
  en: ['Name a country in Africa.', 'Name a country in Europe.', 'Name a country in Asia.', 'Name a country in the Americas.', 'Name a country in Oceania.', 'Name a language.'],
  es: ['Di un país de África.', 'Di un país de Europa.', 'Di un país de Asia.', 'Di un país de América.', 'Di un país de Oceanía.', 'Di un idioma.'],
  fr: ["Cite un pays d'Afrique.", "Cite un pays d'Europe.", "Cite un pays d'Asie.", "Cite un pays d'Amérique.", "Cite un pays d'Océanie.", 'Cite une langue.'],
  de: ['Nenne ein Land in Afrika.', 'Nenne ein Land in Europa.', 'Nenne ein Land in Asien.', 'Nenne ein Land in Amerika (Nord, Mittel oder Süd).', 'Nenne ein Land in Ozeanien.', 'Nenne eine Sprache.'],
  pt: ['Diga um país da África.', 'Diga um país da Europa.', 'Diga um país da Ásia.', 'Diga um país das Américas.', 'Diga um país da Oceania.', 'Diga um idioma.'],
  it: ["Di' un paese dell'Africa.", "Di' un paese dell'Europa.", "Di' un paese dell'Asia.", "Di' un paese delle Americhe.", "Di' un paese dell'Oceania.", "Di' una lingua."],
  ja: ['アフリカの国を1つ答えてください。', 'ヨーロッパの国を1つ答えてください。', 'アジアの国を1つ答えてください。', '南北アメリカの国を1つ答えてください。', 'オセアニアの国を1つ答えてください。', '言語を1つ答えてください。'],
  ko: ['아프리카에 있는 나라를 하나 말해 보세요.', '유럽에 있는 나라를 하나 말해 보세요.', '아시아에 있는 나라를 하나 말해 보세요.', '아메리카 대륙에 있는 나라를 하나 말해 보세요.', '오세아니아에 있는 나라를 하나 말해 보세요.', '언어를 하나 말해 보세요.'],
  'zh-Hans': ['说出一个非洲国家。', '说出一个欧洲国家。', '说出一个亚洲国家。', '说出一个美洲国家。', '说出一个大洋洲国家。', '说出一种语言。'],
  'zh-Hant': ['說出一個非洲國家。', '說出一個歐洲國家。', '說出一個亞洲國家。', '說出一個美洲國家。', '說出一個大洋洲國家。', '說出一種語言。'],
  ar: ['اذكر دولة في أفريقيا.', 'اذكر دولة في أوروبا.', 'اذكر دولة في آسيا.', 'اذكر دولة في الأمريكتين.', 'اذكر دولة في أوقيانوسيا.', 'اذكر لغة.'],
  hi: ['अफ़्रीका के किसी देश का नाम बताइए।', 'यूरोप के किसी देश का नाम बताइए।', 'एशिया के किसी देश का नाम बताइए।', 'अमेरिकी महाद्वीपों के किसी देश का नाम बताइए।', 'ओशिआनिया के किसी देश का नाम बताइए।', 'किसी भाषा का नाम बताइए।'],
  nl: ['Noem een land in Afrika.', 'Noem een land in Europa.', 'Noem een land in Azië.', 'Noem een land in Noord-, Midden- of Zuid-Amerika.', 'Noem een land in Oceanië.', 'Noem een taal.'],
  ru: ['Назовите страну в Африке.', 'Назовите страну в Европе.', 'Назовите страну в Азии.', 'Назовите страну в Северной или Южной Америке.', 'Назовите страну в Океании или Австралии.', 'Назовите язык.'],
  tr: ["Afrika'da bir ülke söyle.", "Avrupa'da bir ülke söyle.", "Asya'da bir ülke söyle.", "Amerika kıtasında bir ülke söyle.", "Okyanusya'da bir ülke söyle.", 'Bir dil söyle.'],
};
// Everyday names CLDR does not list. Other languages still need this pass from native speakers.
const EXTRA = {
  en: { CI: ['Ivory Coast'], CD: ['DRC', 'DR Congo', 'Democratic Republic of the Congo'], CG: ['Republic of the Congo'], SZ: ['Swaziland'], CV: ['Cabo Verde'], US: ['USA', 'America', 'United States of America'], GB: ['Britain', 'Great Britain'], AE: ['UAE', 'Emirates'], NL: ['Holland'], CZ: ['Czech Republic'], TR: ['Turkey'], TL: ['East Timor'], MK: ['Macedonia'], VA: ['Vatican'], BA: ['Bosnia'], MM: ['Burma'] },
  es: { US: ['EEUU', 'USA'], CD: ['RDC', 'República Democrática del Congo'], CG: ['República del Congo'], CV: ['Cabo Verde'], DO: ['RD', 'Dominicana'], NL: ['Holanda'], MM: ['Birmania'], GB: ['Gran Bretaña'], CZ: ['República Checa'], VA: ['Vaticano'], BA: ['Bosnia'], SZ: ['Suazilandia'], AE: ['Emiratos'] },
};
const ISLAND_TEXT = {
  en: 'Name a country made up of islands or on an island.', es: 'Di un país que esté en una isla o en varias.', fr: 'Cite un pays situé sur une ou plusieurs îles.', de: 'Nenne ein Land, das auf einer oder mehreren Inseln liegt.',
  pt: 'Diga um país que fica em uma ou mais ilhas.', it: "Di' un paese che si trova su una o più isole.", ja: '島国を1つ答えてください。', ko: '섬나라를 하나 말해 보세요.', 'zh-Hans': '说出一个岛国。', 'zh-Hant': '說出一個島國。',
  ar: 'اذكر دولة تقع على جزيرة أو أكثر.', hi: 'किसी द्वीपीय देश का नाम बताइए।', nl: 'Noem een land dat op een of meer eilanden ligt.', ru: 'Назовите островное государство.', tr: 'Bir ada ülkesi söyle.',
};
export function geoPrompts(lang) {
  const names = (type, code) => {
    const out = new Set();
    for (const style of ['long', 'short']) { const n = new Intl.DisplayNames([lang], { type, style, fallback: 'none' }).of(code); if (n) out.add(n); }
    // "Myanmar (Burma)" also yields Myanmar and Burma; "Congo - Kinshasa" also yields Congo.
    for (const n of [...out]) for (const part of [n.replace(/\s*[(（].*?[)）]\s*/g, ' '), n.match(/[(（](.*?)[)）]/)?.[1], n.split(/\s+[-–]\s+/)[0]]) if (part?.trim()) out.add(part.trim());
    return [...out];
  };
  // A short name shared by two countries (Congo) is correct for both; the first one keeps it.
  const dedupe = answers => {
    const full = new Map(answers.map(a => [normalize(a.forms[0], lang), a.key])), used = new Map(full);
    return answers.map(a => ({ ...a, forms: a.forms.filter(f => { const k = normalize(f, lang); if (!used.has(k)) used.set(k, a.key); return used.get(k) === a.key; }) })).filter(a => a.forms.length);
  };
  const country = c => [...new Set([...names('region', c), ...(EXTRA[lang]?.[c] || [])])];
  const keys = Object.keys(CONTINENTS);
  return [
    ...keys.map((k, i) => ({ concept: 'geo_' + k, text: W[lang][i], answers: [...CONTINENTS[k], ...TERRITORIES[k]].map(c => ({ key: c, forms: country(c) })).concat(k === 'europe' ? (UK[lang] || []).map(n => ({ key: n, forms: [n] })) : []) })),
    { concept: 'geo_island', text: ISLAND_TEXT[lang], answers: [...ISLANDS, ...ISLAND_TERRITORIES].map(c => ({ key: c, forms: country(c) })) },
    { concept: 'language', text: W[lang][5], answers: [...new Set(LANG_CODES)].map(c => ({ key: c, forms: names('language', c) })) },
  ].map(p => ({ ...p, answers: dedupe(p.answers.filter(a => a.forms.length)) }));
}
