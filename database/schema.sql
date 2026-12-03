-- Sarmal Production PostgreSQL Schema (A1 -> B2 Multi-Language)
-- Extended from 04_architecture_and_algorithms/03_veritabani_semasi.sql
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email TEXT UNIQUE NOT NULL,
  native_lang VARCHAR(8) NOT NULL DEFAULT 'tr',
  target_lang VARCHAR(8) NOT NULL DEFAULT 'en',
  current_cefr VARCHAR(2) NOT NULL DEFAULT 'A1' CHECK (current_cefr IN ('A1','A2','B1','B2')),
  theme_pref VARCHAR(16) NOT NULL DEFAULT 'paper' CHECK (theme_pref IN ('paper','night','swiss','botanic')),
  total_comprehension_minutes INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS lexical_chunks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  lang VARCHAR(8) NOT NULL,
  cefr_level VARCHAR(2) NOT NULL CHECK (cefr_level IN ('A1','A2','B1','B2')),
  chunk_text TEXT NOT NULL,
  ipa TEXT,
  translation_tr TEXT NOT NULL,
  pattern_note_tr TEXT,
  example_sentence TEXT,
  frequency_rank INTEGER,
  audio_url TEXT,
  UNIQUE (lang, chunk_text)
);

CREATE TABLE IF NOT EXISTS story_episodes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  lang VARCHAR(8) NOT NULL,
  cefr_level VARCHAR(2) NOT NULL CHECK (cefr_level IN ('A1','A2','B1','B2')),
  season_no INTEGER NOT NULL DEFAULT 1,
  episode_no INTEGER NOT NULL,
  title TEXT NOT NULL,
  scene_image_url TEXT,
  script_json JSONB NOT NULL, -- [{speaker, text, chunk_ids, timestamps}]
  coverage_pct REAL DEFAULT 96.5,
  audio_url TEXT,
  duration_sec INTEGER NOT NULL DEFAULT 90,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_chunk_fsrs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  chunk_id UUID NOT NULL REFERENCES lexical_chunks(id) ON DELETE CASCADE,
  source_episode_id UUID REFERENCES story_episodes(id),
  stability DOUBLE PRECISION NOT NULL DEFAULT 0,
  difficulty DOUBLE PRECISION NOT NULL DEFAULT 5.0,
  retrievability DOUBLE PRECISION NOT NULL DEFAULT 1.0,
  reps INTEGER NOT NULL DEFAULT 0,
  lapses INTEGER NOT NULL DEFAULT 0,
  state SMALLINT NOT NULL DEFAULT 0, -- 0:New, 1:Learning, 2:Review, 3:Relearning
  due_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_review_at TIMESTAMPTZ,
  pinned_for_story BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (user_id, chunk_id)
);

CREATE TABLE IF NOT EXISTS voice_sessions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  episode_id UUID REFERENCES story_episodes(id),
  mode VARCHAR(20) NOT NULL CHECK (mode IN ('shadowing','completion','roleplay','pocket','fluency_432')),
  duration_sec INTEGER NOT NULL DEFAULT 0,
  avg_gop_score REAL,
  avg_wpm REAL,
  recast_events JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Paul Nation Four Strands balance tracking (%25 Input, %25 Output, %25 Fluency, %25 Language Focus)
CREATE TABLE IF NOT EXISTS four_strands_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  strand VARCHAR(24) NOT NULL CHECK (strand IN ('input','output','fluency','language_focus')),
  minutes REAL NOT NULL,
  lang VARCHAR(8) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_chunk_due ON user_chunk_fsrs (user_id, due_at);
CREATE INDEX IF NOT EXISTS idx_user_chunk_pinned ON user_chunk_fsrs (user_id, pinned_for_story) WHERE pinned_for_story = TRUE;
CREATE INDEX IF NOT EXISTS idx_strands_user ON four_strands_logs (user_id, created_at DESC);
