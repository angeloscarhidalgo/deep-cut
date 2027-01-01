# Feature status

**Working and tested:** 7-question daily and practice rounds, 3-second preview, two-step typo correction, depth tiers, ocean scene, sound effects, original generated music, server-side timer and scoring, 15 interface languages with right-to-left Arabic, language switching by typing its name in any of them (with undo), a rule-based help chat that answers in the 15 languages,
multiple cultures per player, three competition modes, estimated rarity until 30 players and real-count rarity after, unknown-answer queue, review page, 42 to 59 questions per language with no shared question repeated for at least five rounds, a limit on new players per connection, vote backups with restore, hosting on Vercel.

**Partly done:** the 41 topics in `data/topics.json` (names from Wikidata, question wording drafted by AI; neither checked by native speakers, and some animals show a scientific or regional name); native review (tools exist; one Dominican reviewer lined up, nobody for other varieties); regional words (some regions have no list yet);
the review page has no automated browser test.

**Not started:** accounts and friends, multiplayer, archive, themed packs, streaks, contributor reputation, question editing, monitoring.

## "This should count" (beta)

A refused guess shows a button during the round and again on the results screen, where the player can add what it means. It goes to the review pool and never changes a score. Limit: 40 words per player per day. `node scripts/pool.js` lists the pool; a word is added only after other evidence that people use it is found.
