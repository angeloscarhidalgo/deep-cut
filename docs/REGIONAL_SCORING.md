# Regional scoring

Language and culture are separate settings. A player picks any number of cultures and a competition:

| Mode | Prompts and accepted answers | Whose answers define rarity |
| --- | --- | --- |
| Main culture | That region plus language-wide prompts | Players who identify with it |
| Chosen cultures | Prompts covering every chosen region | Players who identify with any of them |
| Whole language | Language-wide prompts, regional words accepted | Everyone playing in the language |

- Same language, mode and regions means the same daily prompts and the same pool. The daily set is stored
  on first use and is not affected by later edits. The day changes at 00:00 UTC.
- One vote per player per prompt, ever. Replays do not add votes.
- Below 30 players in a pool, every correct answer lands in the 30-point tier and is labelled provisional.
- From 30, the tier comes from the share of players who gave the answer: up to 2% Abyss (100), 5% Deep Cut (85),
  10% Rare (60), 20% Schooler (30), otherwise Plankton (10). The share used is the upper 90% Wilson bound, so small
  pools cannot claim extreme rarity. These cut-offs are Deep Cut's own choice.
- A score is fixed when given. It is not recalculated as the pool grows.

Known weakness: identity is an anonymous cookie. Clearing it creates a new voter. Per-address rate limiting
slows this down but does not stop it; accounts or bot detection are needed before scores matter publicly.
