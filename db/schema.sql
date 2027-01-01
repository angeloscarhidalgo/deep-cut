-- Deep Cut schema. Plain Postgres; runs on PGlite locally and is written for Supabase.
CREATE TABLE IF NOT EXISTS regions (code text PRIMARY KEY);
CREATE TABLE IF NOT EXISTS languages (code text PRIMARY KEY, name text NOT NULL, rtl boolean NOT NULL DEFAULT false);
CREATE TABLE IF NOT EXISTS language_regions (lang text REFERENCES languages, region text REFERENCES regions, PRIMARY KEY (lang, region));
CREATE TABLE IF NOT EXISTS sources (id text PRIMARY KEY, title text NOT NULL, url text NOT NULL);

CREATE TABLE IF NOT EXISTS prompts (
  id text PRIMARY KEY, lang text NOT NULL REFERENCES languages, text text NOT NULL,
  concept text NOT NULL, review_status text NOT NULL CHECK (review_status IN ('draft','sourced','native_approved')),
  active boolean NOT NULL DEFAULT true);
-- Wording used when a regional prompt is played language-wide; NULL means regional play only.
ALTER TABLE prompts ADD COLUMN IF NOT EXISTS text_wide text;
CREATE TABLE IF NOT EXISTS prompt_regions (prompt_id text REFERENCES prompts, region text REFERENCES regions, PRIMARY KEY (prompt_id, region));

CREATE TABLE IF NOT EXISTS answers (
  id text PRIMARY KEY, prompt_id text NOT NULL REFERENCES prompts, canonical text NOT NULL);
CREATE INDEX IF NOT EXISTS answers_prompt ON answers(prompt_id);
CREATE TABLE IF NOT EXISTS answer_regions (answer_id text REFERENCES answers, region text REFERENCES regions, PRIMARY KEY (answer_id, region));
-- Every accepted wording (canonical, alias, slang, spelling) with its own provenance.
CREATE TABLE IF NOT EXISTS answer_forms (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, answer_id text NOT NULL REFERENCES answers, text text NOT NULL,
  regions text[] NOT NULL DEFAULT '{}', source_id text REFERENCES sources,
  origin text NOT NULL CHECK (origin IN ('seed','cldr','source','community')),
  confidence text NOT NULL CHECK (confidence IN ('low','medium','high')),
  review_status text NOT NULL CHECK (review_status IN ('unreviewed','native_approved','outdated')),
  UNIQUE (answer_id, text));

CREATE TABLE IF NOT EXISTS players (id uuid PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS daily_challenges (
  day date NOT NULL, scope_key text NOT NULL, prompt_ids text[] NOT NULL, PRIMARY KEY (day, scope_key));
CREATE TABLE IF NOT EXISTS sessions (
  id uuid PRIMARY KEY, player_id uuid NOT NULL REFERENCES players, kind text NOT NULL CHECK (kind IN ('daily','practice')),
  day date NOT NULL, lang text NOT NULL REFERENCES languages, scope_key text NOT NULL, scope_regions text[] NOT NULL,
  player_regions text[] NOT NULL, prompt_ids text[] NOT NULL, idx int NOT NULL DEFAULT 0, started_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX IF NOT EXISTS one_daily ON sessions(player_id, day, scope_key) WHERE kind = 'daily';
CREATE TABLE IF NOT EXISTS session_results (
  session_id uuid REFERENCES sessions, idx int NOT NULL, raw text, answer_id text REFERENCES answers,
  score int NOT NULL CHECK (score BETWEEN 0 AND 100), provisional boolean NOT NULL, sample int NOT NULL, share real,
  PRIMARY KEY (session_id, idx));

-- Rarity evidence. One vote per player per prompt, so replaying cannot move the numbers.
CREATE TABLE IF NOT EXISTS answer_votes (
  prompt_id text NOT NULL REFERENCES prompts, player_id uuid NOT NULL REFERENCES players, answer_id text NOT NULL REFERENCES answers,
  player_regions text[] NOT NULL, raw text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (prompt_id, player_id));
CREATE INDEX IF NOT EXISTS votes_regions ON answer_votes USING gin (player_regions);

ALTER TABLE session_results ADD COLUMN IF NOT EXISTS tier text;
-- True when the tier came from familiarity data because too few people had played.
ALTER TABLE session_results ADD COLUMN IF NOT EXISTS estimated boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS review_queue (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, prompt_id text NOT NULL REFERENCES prompts, norm text NOT NULL, raw text NOT NULL,
  scope_key text NOT NULL, player_regions text[] NOT NULL, players int NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  decided_note text, decided_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (prompt_id, norm));
CREATE TABLE IF NOT EXISTS review_reporters (review_id bigint REFERENCES review_queue, player_id uuid REFERENCES players, PRIMARY KEY (review_id, player_id));
-- "This should count": the player stands by the refused guess, and may say what it means.
ALTER TABLE review_reporters ADD COLUMN IF NOT EXISTS claimed_at timestamptz;
ALTER TABLE review_reporters ADD COLUMN IF NOT EXISTS note text;
CREATE TABLE IF NOT EXISTS rate_limits (key text, minute bigint, count int NOT NULL DEFAULT 1, PRIMARY KEY (key, minute));
-- New players per connection per hour. The key is a salted hash, never the address, and is deleted after a day.
CREATE TABLE IF NOT EXISTS new_players (key text, hour bigint, count int NOT NULL DEFAULT 1, PRIMARY KEY (key, hour));

-- Fingerprint of the question files already loaded, so an unchanged start is quick.
CREATE TABLE IF NOT EXISTS loaded_content (one boolean PRIMARY KEY DEFAULT true CHECK (one), fingerprint text NOT NULL);

-- Only the server touches these tables: RLS on with no policies denies Supabase's public API roles.
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['regions','languages','language_regions','sources','prompts','prompt_regions','answers','answer_regions','answer_forms',
    'players','daily_challenges','sessions','session_results','answer_votes','review_queue','review_reporters','rate_limits','new_players','loaded_content'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
  END LOOP; END $$;
