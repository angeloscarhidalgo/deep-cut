// Region-tagged Spanish content. Every term was checked against the page cited for it.
// None of it has been approved by a native speaker yet; most sources are Wikipedia, so
// confidence is "medium" at best and "low" where the page itself asks for citations.
export const SOURCES = {
  wdom: ['Dominican Republic cuisine (Wikipedia)', 'https://en.wikipedia.org/wiki/Dominican_Republic_cuisine'],
  esdom: ['Gastronomía de la República Dominicana (Wikipedia)', 'https://es.wikipedia.org/wiki/Gastronom%C3%ADa_de_la_Rep%C3%BAblica_Dominicana'],
  dcook: ['Dominican street food (Dominican Cooking)', 'https://www.dominicancooking.com/dominican-street-food'],
  yaroa: ['Yaroa (Wikipedia)', 'https://en.wikipedia.org/wiki/Yaroa'],
  wikidata: ['Wikidata', 'https://www.wikidata.org/'],
  topend: ['Topend Sports: newly created sports', 'https://www.topendsports.com/sport/new/list.htm'],
  wdsp: ['Dominican Spanish (Wikipedia)', 'https://en.wikipedia.org/wiki/Dominican_Spanish'],
  memoria: ['Memorias de un muerto de hambre en la era de Balaguer (blog, 2010)', 'https://desdelarepublicadominicana.blogspot.com/2010/01/memorias-de-un-muerto-de-hambre-en-la_19.html'],
  duarte101: ['Dulces recuerdos, with reader comments (Duarte 101, 2009)', 'https://duarte101.com/dulces-recuerdos/'],
  tiaclara: ['Dulces dominicanos de colmado y carretera (Cocina Dominicana)', 'https://www.cocinadominicana.com/dulces-dominicanos-colmados-carretera'],
  colorv: ['La pica longa (Color Visión)', 'https://colorvision.com.do/has-comido-pica-longa-conoce-que-hay-detras-de-la-fritura-dominicana/'],
  chulitos: ['Chulitos de yuca (Cocina Dominicana)', 'https://www.cocinadominicana.com/chulitos-yuca-chulos'],
  bandera: ['La bandera dominicana (Dominican Cooking)', 'https://www.dominicancooking.com/bandera-dominicana-lunch'],
  asihablamos: ['República Dominicana (AsíHablamos, submitted by speakers)', 'https://www.asihablamos.com/word/pais/DO/'],
  wikt: ['Regional categories (English Wiktionary, CC BY-SA)', 'https://en.wiktionary.org/wiki/Category:Regional_terms_by_language'],
  slangus: ['Local slang from every state (Stacker), New York slang (Blavity, Berlitz)', 'https://stacker.com/stories/2643/local-slang-every-state'],
  slangca: ['Toronto slang words (Narcity), Toronto slang dictionary (Queen\'s Journal)', 'https://www.narcity.com/toronto/toronto-slang-words'],
  slanges: ['Spanish slang by country (Berlitz, FluentU)', 'https://www.berlitz.com/blog/spanish-slang'],
  wpr: ['Puerto Rican cuisine (Wikipedia)', 'https://en.wikipedia.org/wiki/Puerto_Rican_cuisine'],
  wcub: ['Cuban cuisine (Wikipedia)', 'https://en.wikipedia.org/wiki/Cuban_cuisine'],
  escub: ['Gastronomía de Cuba (Wikipedia)', 'https://es.wikipedia.org/wiki/Gastronom%C3%ADa_de_Cuba'],
};
// [canonical, { region: source }, [[alias, region|null, source, confidence?]]]
const FOOD = [
  ['Mangú', { DO: 'esdom' }], ['Los tres golpes', { DO: 'esdom' }, [['tres golpes', 'DO', 'dcook']]],
  ['Mofongo', { DO: 'esdom', PR: 'wpr' }], ['Sancocho', { DO: 'esdom', PR: 'wpr' }], ['Locrio', { DO: 'esdom' }],
  ['Moro', { DO: 'esdom' }, [['moro de guandules', 'DO', 'wdom']]], ['Concón', { DO: 'wdom' }],
  ['Habichuelas con dulce', { DO: 'esdom' }], ['Arroz con dulce', { DO: 'wdom', PR: 'wpr' }],
  ['Chimichurri', { DO: 'esdom' }, [['chimi', 'DO', 'dcook']]], ['Yaroa', { DO: 'yaroa' }],
  ['Pica pollo', { DO: 'esdom' }, [['chicharrón de pollo', 'DO', 'wdom']]],
  ['Yaniqueque', { DO: 'esdom' }, [['yaniqueques', 'DO', 'wdom'], ['yanikeiki', 'DO', 'wdom']]],
  ['Quipe', { DO: 'esdom' }, [['kipe', 'DO', 'dcook']]], ['Catibía', { DO: 'wdom' }], ['Pastelito', { DO: 'esdom' }],
  ['Pastel en hoja', { DO: 'esdom' }, [['pasteles en hoja', 'DO', 'dcook']]], ['Empanada', { DO: 'esdom', CU: 'wcub' }],
  ['Chicharrón', { DO: 'esdom', PR: 'wpr', CU: 'wcub' }], ['Tostones', { DO: 'esdom', CU: 'escub', PR: 'wpr' }, [['fritos', 'DO', 'wdom', 'low']]],
  ['Chenchén', { DO: 'esdom' }], ['Arepa', { DO: 'esdom' }], ['Guanimo', { DO: 'wdom' }], ['Tipili', { DO: 'wdom' }],
  ['Longaniza', { DO: 'wdom' }], ['Picalonga', { DO: 'colorv' }, [['pica longa', 'DO', 'colorv']]],
  ['La bandera', { DO: 'bandera' }, [['bandera dominicana', 'DO', 'bandera']]], ['Chulitos', { DO: 'chulitos' }, [['chulos', 'DO', 'chulitos'], ['chulitos de yuca', 'DO', 'chulitos']]],
  ['Frikitaki', { DO: 'memoria' }, [['frikitakis', 'DO', 'memoria']]], ['Batata frita', { DO: 'memoria' }], ['Empanada de lambí', { DO: 'memoria' }], ['Carnita salada', { DO: 'memoria' }],
  ['Salchichón', { DO: 'memoria' }], ['Queso de hoja', { DO: 'memoria' }, [['queso de hojas', 'DO', 'memoria']]], ['Boruga', { DO: 'memoria' }], ['Pan sobao', { DO: 'memoria' }], ['Pan de agua', { DO: 'memoria' }],
  ['Pan de fruta', { DO: 'memoria' }, [['pan de frutas', 'DO', 'memoria']]], ['Moroquitos', { DO: 'memoria' }], ['Casabe', { DO: 'wdom', CU: 'wcub' }], ['Mondongo', { DO: 'esdom', PR: 'wpr' }],
  ['Asopao', { DO: 'esdom' }], ['Pastelón', { DO: 'esdom', PR: 'wpr' }], ['Bollitos de maíz', { DO: 'wdom' }], ['Chambre', { DO: 'esdom' }],
  ['Alcapurria', { PR: 'wpr' }], ['Bacalaíto', { PR: 'wpr', DO: 'wdom' }], ['Pasteles', { PR: 'wpr', CU: 'wcub' }], ['Funche', { PR: 'wpr' }],
  ['Guanimes', { PR: 'wpr' }], ['Tembleque', { PR: 'wpr' }], ['Papa rellena', { PR: 'wpr', CU: 'wcub' }], ['Sorullos', { PR: 'wpr' }],
  ['Jibarito', { PR: 'wpr' }], ['Cazuela', { PR: 'wpr' }], ['Gandinga', { PR: 'wpr' }], ['Morcilla', { PR: 'wpr', CU: 'wcub' }], ['Piragua', { PR: 'wpr' }],
  ['Ropa vieja', { CU: 'wcub' }], ['Sándwich cubano', { CU: 'escub' }], ['Medianoche', { CU: 'wcub' }], ['Vaca frita', { CU: 'wcub' }],
  ['Frita', { CU: 'wcub' }], ['Croqueta', { CU: 'wcub' }], ['Yuca con mojo', { CU: 'escub' }], ['Congrí', { CU: 'escub' }, [['arroz congrí', 'CU', 'escub']]],
  ['Moros y cristianos', { CU: 'wcub' }], ['Ajiaco', { CU: 'escub' }], ['Caldosa', { CU: 'escub' }], ['Tamal', { CU: 'escub' }], ['Picadillo', { CU: 'escub' }],
  ['Lechón asado', { CU: 'escub' }, [['lechón', 'CU', 'wcub']]], ['Rabo encendido', { CU: 'escub' }], ['Tasajo', { CU: 'wcub' }], ['Frituras de malanga', { CU: 'escub' }],
  ['Fufú de plátano', { CU: 'wcub' }], ['Elena Ruz', { CU: 'wcub' }], ['Chiviricos', { CU: 'wcub' }], ['Boliche', { CU: 'wcub' }], ['Pulpeta', { CU: 'wcub' }],
  ['Gaceñiga', { CU: 'escub' }], ['Paniqueque', { CU: 'escub' }],
];
// What Dominicans remember buying at the colmado, in their own words. Readers disagreed about some
// names ("toto de monja" and "gabiao" were new to several of them), so those are low confidence.
const SWEETS = [
  ['Gofio', 'tiaclara'], ['Canquiña', 'duarte101'], ['Coconete', 'tiaclara', ['conconete', 'toto de monja']], ['Gabiao', 'duarte101', [], 'low'], ['Jalao', 'tiaclara'],
  ['Memelos', 'tiaclara', ['palito de coco', 'palitos de coco']], ['Mala rabia', 'tiaclara'], ['Suspiritos', 'tiaclara', ['suspiros']], ['Mantecaditos', 'tiaclara'], ['Masita', 'duarte101'],
  ['Menta de guardia', 'duarte101', ['mentas de guardia', 'menta verde', 'mentas verdes']], ['Saca muelas', 'duarte101', ['rompemuelas']], ['Arrocitos', 'duarte101'], ['Cocaleca', 'duarte101', ['cocalecas']],
  ['Cacaítos', 'duarte101', ['cacaíto']], ['Esquimalitos', 'duarte101', ['equimalitos']], ['Triangulito', 'duarte101'], ['Bolas de fuego', 'duarte101'], ['Bolitas picantes', 'duarte101'], ['Bolones', 'duarte101'],
  ['Helado de fundita', 'duarte101', ['helados de fundita']], ['Galletitas molidas', 'duarte101'], ['Polvitos mágicos', 'duarte101'], ['Chuflay', 'duarte101'], ['Turrón', 'duarte101'], ['Guallao', 'duarte101'],
  ['Frío frío', 'memoria'], ['Añugaperros', 'memoria', ['añugaperro']], ['Matagallegos', 'memoria'], ['Borrachos', 'memoria'], ['Algodón', 'memoria'], ['Pudín de pan', 'memoria'], ['Champola', 'memoria'],
  ['Dulce de leche', 'tiaclara'], ['Dulce de leche cortada', 'tiaclara'], ['Dulce de coco', 'tiaclara'], ['Dulce de maní', 'tiaclara'], ['Dulce de ajonjolí', 'tiaclara'], ['Bolas de tamarindo', 'tiaclara', ['bolitas de tamarindo']],
  ['Pasta de guayaba', 'tiaclara', ['dulce de guayaba']], ['Casquitos de guayaba', 'tiaclara'], ['Dulce de cajuil', 'tiaclara'], ['Dulce de lechosa', 'tiaclara'], ['Dulce de tayota', 'tiaclara'], ['Dulce de jagua', 'tiaclara'],
  ['Dulce de naranja', 'tiaclara'], ['Dulce de cereza', 'tiaclara'], ['Dulce de tomate', 'tiaclara'], ['Dulce de leche y piña', 'tiaclara'], ['Jalea de batata', 'tiaclara'],
];
export const DOMINICAN_WORDS = [ // everyday Dominican vocabulary; the page tags parts of this section "citation needed"
  ['Tató'], ['Guagua'], ['Chin', [['chin chin']]], ['Vaina'], ['Colmado'], ['Zafacón'], ['Yipeta', [['jeepeta'], ['gipeta']]], ['Motoconcho'], ['Pasola'], ['Conuco'],
  ['Chinola'], ['Lechosa', [['lechoza']]], ['China'], ['Guineo'], ['Guapo', [['guapa']]], ['Cuarto', [['cuartos']]], ['Carajito', [['carajita']]], ['Boche'], ['Vaguada'],
  ['Conflé', [['con fléi']]], ['Yilé'], ['Colín'], ['Tichel'], ['Polo ché'], ['Mata'], ['Pulpería'], ['Vainita'], ['Batata'], ['Pamper'], ['Vaporú', [['vaporu']]], ['Mistolín'],
];
export const REGION_PROMPTS = [
  { concept: 'caribbean_food', lang: 'es', regions: ['DO', 'PR', 'CU'], text: 'Di un plato o antojo típico de {regions}.',
    answers: FOOD.map(([name, where, aliases = []]) => ({ regions: Object.keys(where),
      forms: [{ text: name, regions: Object.keys(where), source: Object.values(where)[0], confidence: 'medium' },
        ...aliases.map(([text, r, source, confidence = 'medium']) => ({ text, regions: r ? [r] : [], source, confidence }))] })) },
  { concept: 'dominican_sweets', lang: 'es', regions: ['DO'], text: 'Di un dulce o golosina de colmado dominicano.',
    answers: SWEETS.map(([name, source, aliases = [], confidence = 'medium']) => ({ regions: ['DO'], forms: [name, ...aliases].map(text => ({ text, regions: ['DO'], source, confidence: text === 'toto de monja' ? 'low' : confidence })) })) },
];
// Regional names for answers in the language-wide prompts: "china" is an orange in the DR and PR.
export const REGIONAL_ALIASES = [
  { lang: 'es', concept: 'fruit', answer: 'naranja', text: 'china', regions: ['DO', 'PR'], source: 'wdsp' },
  { lang: 'es', concept: 'fruit', answer: 'plátano', text: 'guineo', regions: ['DO', 'PR', 'PA'], source: 'wdsp' },
  { lang: 'es', concept: 'fruit', answer: 'plátano', text: 'cambur', regions: ['VE'], source: 'wdsp' },
  { lang: 'es', concept: 'fruit', answer: 'maracuyá', text: 'chinola', regions: ['DO'], source: 'wdsp' },
  { lang: 'es', concept: 'fruit', answer: 'papaya', text: 'lechoza', regions: ['DO'], source: 'wdsp' },
  { lang: 'es', concept: 'fruit', answer: 'sandía', text: 'patilla', regions: ['VE'], source: 'wdsp' },
  { lang: 'es', concept: 'fruit', answer: 'sandía', text: 'melón de agua', regions: ['PR', 'CU'], source: 'wdsp' },
];
