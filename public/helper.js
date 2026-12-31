// The help chat's understanding. Fixed rules, no AI service: nothing typed here leaves the page.
import { languageFinder, clean } from './find-language.js';
const COMMON = { // small everyday words that give a Latin-script language away
  en: 'the i you how what is my to do can cant dont help not understand where want change please this hello hi', es: 'el yo como que es mi no puedo ayuda entiendo donde quiero cambiar por favor esto hola juega los para una',
  fr: 'le je comment quoi est mon ne pas peux aide comprends ou veux changer s il plait ca bonjour salut jouer les pour une des', de: 'der die das ich wie was ist mein nicht kann hilfe verstehe wo mochte bitte hallo spielt man und',
  pt: 'o eu como que e meu nao posso ajuda entendo onde quero mudar por favor isso ola oi joga voce uma para', it: 'il io come che e mio non posso aiuto capisco dove voglio cambiare per favore questo ciao gioca si una sono',
  nl: 'de het ik hoe wat is mijn niet kan hulp begrijp waar wil alsjeblieft hallo speel je een dit', tr: 'ben nasil ne benim degil yardim anlamiyorum nerede istiyorum lutfen bu merhaba oynanir bir ve',
};
const TOPICS = {
  language: 'language idioma lengua langue sprache lingua taal dil dili 言語 언어 语言 語言 اللغة لغة भाषा язык языке read leer lire lesen ler leggere lezen',
  score: 'score scoring points point puntos puntaje puntuacion pontos punti punten punkte puan puanlar score 得点 점수 分数 計分 计分 得分 نقاط النقاط अंक очки очков rare rarity',
  culture: 'culture cultures country region cultura culturas pais pays kultur land paese cultuur kultur ulke 文化 国 國家 国家 문화 ثقافة ثقافتي بلد संस्कृति देश культура культуру страна',
  how: 'play rules how jugar juega reglas jouer joue regles spielen spielt regeln jogar joga regras giocare gioca regole spelen speel regels oyna oynanir kurallar 遊び方 ルール 방법 규칙 怎么玩 怎麼玩 规则 規則 العب ألعب قواعد खेलें खेलते नियम играть правила',
};
const words = Object.fromEntries([...Object.entries(COMMON), ...Object.entries(TOPICS)].map(([k, v]) => [k, v.split(' ').map(clean)]));
const cjk = s => /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}]/u.test(s);

/** The language a message is written in, or null when unsure. */
export function writtenIn(text) {
  if (/[\p{sc=Hiragana}\p{sc=Katakana}]/u.test(text)) return 'ja';
  if (/\p{sc=Hangul}/u.test(text)) return 'ko';
  if (/\p{sc=Han}/u.test(text)) return /[麼這國語說遊戲幫嗎樣請個會聽點變為換們還沒學]/.test(text) ? 'zh-Hant' : 'zh-Hans';
  if (/\p{sc=Arabic}/u.test(text)) return 'ar';
  if (/\p{sc=Devanagari}/u.test(text)) return 'hi';
  if (/\p{sc=Cyrillic}/u.test(text)) return 'ru';
  const typed = clean(text).split(' ');
  const scores = Object.keys(COMMON).map(l => [l, typed.filter(w => words[l].includes(w)).length]).sort((a, b) => b[1] - a[1]);
  return scores[0][1] && scores[0][1] > scores[1][1] ? scores[0][0] : null;
}

export function createHelper(languages) {
  const find = languageFinder(languages);
  /** What to do: {do: 'switch', to} | {do: 'choose', codes} | {do: 'offer', to} | {do: 'topic', topic}, plus the language to answer in. */
  return (text, current) => {
    const from = writtenIn(text), reply = from || current, named = find(text), typed = clean(text);
    if (named.codes.length && typed) {
      if (named.sure && named.codes[0] !== current) return { do: 'switch', to: named.codes[0], reply: named.codes[0] };
      if (!named.sure) return { do: 'choose', codes: named.codes, reply };
      // Naming the language already on screen usually means "I can't read this one".
      if (!from || from === current) return { do: 'choose', codes: Object.keys(languages), reply };
    }
    const topic = Object.keys(TOPICS).find(k => words[k].some(w => cjk(w) ? typed.includes(w) : typed.split(' ').includes(w)));
    if (from && from !== current && (!topic || topic === 'language')) return { do: 'offer', to: from, reply };
    if (topic === 'language') return { do: 'choose', codes: Object.keys(languages), reply };
    return { do: 'topic', topic: topic || 'none', reply };
  };
}
