# Cultural content status

**No content has been approved by a native speaker.** Every stored wording carries its origin, source, confidence and review status.

| Content | Origin | Confidence |
| --- | --- | --- |
| Country and language names, 15 languages | Unicode CLDR, plus hand-added everyday names in English and Spanish | High for CLDR |
| General prompts, English and Spanish | Original Deep Cut packs, invented weights removed | Medium |
| Dishes: Dominican Republic, Puerto Rico, Cuba | Wikipedia (EN/ES) and Dominican Cooking, checked term by term | Medium |
| Dominican everyday words | Wikipedia "Dominican Spanish", a section flagged there as needing citations | Low |
| Dominican colmado sweets and street food | A memoir blog, a 2009 post with 23 reader comments, Cocina Dominicana, Color Visión | Medium; low where readers disagreed |
| Regional words and expressions | English Wiktionary regional categories, edited by volunteers | Medium |
| Words Dominicans submitted to AsíHablamos | Not in play. They wait in `/admin` for a Dominican reviewer | Unconfirmed |
| Help chat text, 15 languages | AI-drafted | Needs native review |
| Fuller lists for general questions, English and Spanish (`data/more-answers.js`) | Written by AI, compared with Wiktionary's topic lists | Medium, needs review |
| Territories and UK nations in country questions | Accepted on purpose: people reasonably name Puerto Rico or England | High |
| Interface text and prompt wording outside English/Spanish | AI-drafted | Needs native review |

Sources and links are in `data/caribbean.js`.

Only Dominican content has a native reviewer lined up. Every other language stays marked unreviewed until someone who
speaks that variety checks it. Lists of slurs and offensive terms are filtered out where Wiktionary keeps one.

Known limits of the regional words:
- Arabic lists are whole dialect vocabularies, so they include ordinary words such as "milk" or "three". Some countries share
  one list: Kuwait, UAE, Qatar and Bahrain (Gulf); Lebanon and Syria (North Levantine); Palestine and Jordan (South Levantine).
- Simplified Chinese words were converted automatically from Traditional spellings, so a few may be wrong.
- Lists are uneven: Ghana has about 30 words, Palestine about 3,000. Unlisted words go to review.

Not used: Reddit and WordReference (both refuse automated access) and the DR1 forum (stopped answering).

Gaps: regional words exist only for the regions listed in `data/local-words.json`; dish questions only for the Caribbean. Well-known terms such as Puerto Rican *tripleta* and *pastelillo*
were left out because the pages checked did not support them. Better next sources: the *Diccionario del español dominicano*
(Academia Dominicana de la Lengua, 2013) and native reviewers. Simplified and Traditional Chinese are not
cross-matched, and romanised answers are not accepted.

## Wider English and Spanish answer lists

`data/wide-answers.json` adds names from Wikidata (CC0) for fruit, instruments, bones, dogs, elements, ball sports and
languages, plus ball sports from Topend Sports' list of newly created sports. Obvious mistakes (clubs, products,
prepared foods) were removed by rule and by reading most of the entries. Nobody has checked every entry, so some wrong or duplicate names
remain. The newly created sports are self-submitted by their inventors and carry low confidence.

Familiarity data: [wordfreq](https://github.com/rspeer/wordfreq) (Robyn Speer; data CC BY-SA 4.0) and Wikimedia
pageview dumps (CC0). Only the resulting tiers are stored. `data/familiarity.json` is shared under CC BY-SA 4.0.
Languages other than English and Spanish have estimates for country and language questions only.

## Well-known answers that were missing

On 31 December 2026 a test of about 4,000 well-known answers found that roughly 1 in 7 was refused in English and Spanish
(Creole, Bengali, jambalaya, asopao). `data/common-answers.json` fills those gaps: language names from Unicode CLDR, other names
from Wikidata (CC0) in all 15 languages, and everyday or Dominican words added by hand (AI-drafted, awaiting native review; they are
stored with the same Wikidata label as the rest of that file). An answer well known in one language was added to the others wherever Wikidata has a name for it.
`tests/well-known.txt` keeps the tested list so the gaps cannot return. The test list was AI-written, so gaps can remain,
and only English and Spanish have been tested this way. Rarity for these answers uses 6 sampled page-view hours, not 24.

## Deeper lists

A harder test (1,085 less obvious answers, such as Jasper Johns or Hades II) was refused 38% of the time, because big topics stopped at
about 800 answers. `data/deeper-answers.json` lifts that cap for 28 topics using Wikidata (CC0): up to 5,000 more answers per question in
English, 2,500 in Spanish and 300 in the other languages, most widely covered first. Mistakes were filtered by rule and by reading
samples, not every entry, so some odd or wrong entries remain, mainly in sports, instruments and fruit varieties. Rarity uses 4 sampled page-view hours.

## Slang and regional words (31 December 2026)

- **Dictionary words** (`data/local-words.json`): slang, colloquial and place-labelled senses from Wiktionary, read through kaikki.org (CC BY-SA). A word labelled with a place belongs to that place. Slang with no place label is stored under `*` and fits every region of its language. Senses marked as slurs, offensive, vulgar, derogatory or sexual are left out by label and by definition text; a filter like this can miss some.
- **Article words** (`data/street-words.json`, `articles`): only words that appear in the articles themselves. US: Stacker's two state-by-state lists (all fifty states), Blavity and Berlitz on New York. Canada: Narcity and the Queen's Journal on Toronto. Spanish: Berlitz and FluentU; those words are not tied to a country because we did not verify the country.
- **Caribbean and African words** (`dictionaries`): candidate words kept only when found in the Wiktionary dictionaries of Haitian Creole, Jamaican Creole, Swahili, Lingala or Wolof.
- **Player words** (`player`): brick, muddy, mud, slime, gang.
- About 8,000 AI-drafted candidates were dropped because no source confirmed them.
- US states are not separate regions: they all count as US.
- **No words yet** for Equatorial Guinea, Algeria and Tunisia (French), Cape Verde, Sao Tome, East Timor, San Marino, Yemen, Fiji, Mauritius and Belarus beyond language-wide slang, where the language has any. Haiti, Senegal, Cameroon, Ivory Coast, Ghana and Kenya are thin.
- Reddit and WordReference refuse automated reading, so neither was used.
- None of this has been checked by native speakers.

## Short forms (`data/short-forms.js`)

UAE, NZ, DRC, EAU, VAE, ОАЭ and similar, plus the 50 US postal codes, are accepted as the place itself. They were written by hand from common use, not taken from a list, and the non-English ones have not been checked by native speakers. On other questions a country's short form or name may lead to a suggestion (UAE, for an airline, suggests Emirates).
