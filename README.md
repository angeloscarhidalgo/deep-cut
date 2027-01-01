# Deep Cut

A free daily trivia game where **the rarest correct answer wins**, playable in 15 languages.
Players can also pick cultures to play under: an answer that is rare within a chosen culture scores
higher, and general prompts (name a dessert) work the same way. Inspired by Krillion by kp, with the creator's blessing.
It replays Krillion's
format with permission, under its own name and with its own questions. It is not affiliated with Krillion.

## Run

    npm install
    npm run dev        # starts the game and opens http://localhost:3060
    npm test

Data lives in `.data/` (Postgres running inside Node through PGlite). To review unknown answers
on a Mac, run `npm run review`. Elsewhere, start with `ADMIN_TOKEN=something-long npm start` and open `/admin`.

| Path | What it is |
| --- | --- |
| `core/` | Matching, rarity and region rules. Pure functions. |
| `data/` | Languages, regions, prompts and sourced cultural content |
| `db/schema.sql` | Postgres schema, written with Supabase in mind |
| `server/` | Timer, scoring, voting, review queue, HTTP |
| `public/` | The game and the review page |
| `legacy/` | The original single-page version, unchanged |

Docs: [feature status](docs/FEATURE_STATUS.md), [scoring](docs/REGIONAL_SCORING.md),
[cultural content](docs/CULTURAL_RESEARCH.md), [Krillion audit](docs/REFERENCE_ANALYSIS.md).

## Putting it online

Runs on Vercel with any Postgres database. Connect a database that sets `DATABASE_URL` (and optionally
`DATABASE_URL_UNPOOLED`), then deploy: the build creates the tables and adds new questions, and never changes player data.
The live game (https://deep-cut-seven.vercel.app) updates by itself whenever `main` changes on GitHub.
`scripts/backup.js` saves everything players created and can restore it into a new database.
The review page stays locked unless `ADMIN_TOKEN` is set. To run the tests on an empty Postgres database: `TEST_DATABASE_URL=… npm test`.

## Licences

- Code: MIT (`LICENSE`).
- `public/ocean/` and the sprites in `public/assets/`: adapted from OpenKrillion, MIT (`public/ocean/LICENSE`).
- `data/wide-answers.json` and `data/topics.json`: Wikidata (CC0), plus names from Topend Sports in the first. `data/familiarity.json` and `data/topics-familiarity.json`: derived from wordfreq (Robyn Speer, CC BY-SA 4.0)
  and Wikimedia pageviews (CC0), shared under CC BY-SA 4.0.
- VT323 font: SIL Open Font License (`public/assets/VT323-LICENSE.txt`).
- `data/local-words.json`: built from English Wiktionary's regional categories, CC BY-SA 4.0. Changes: filtered and
  regrouped by country with `scripts/build-local-words.js`. This file stays under CC BY-SA 4.0.
