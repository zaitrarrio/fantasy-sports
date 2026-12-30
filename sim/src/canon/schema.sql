-- Rose League canon registry — D1-compatible schema.
-- Two namespaces, kept apart by canon decision 2: clubs own athletes;
-- manager squads are fantasy squad names and never own athletes.
-- Universe: design/CANON.md (13 canon athletes) + design/ROSTER-G1.md
-- (Gate G1 world build, approved 2026-11-10: 61 athletes, 8 clubs).
-- tier and rating are sim-balance engine parameters; canon publishes
-- neither, so both are non-canon metadata.

CREATE TABLE IF NOT EXISTS clubs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  sport TEXT NOT NULL CHECK (sport IN ('football', 'soccer', 'basketball')),
  style TEXT NOT NULL DEFAULT '',
  kit TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS manager_squads (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS athletes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  display_name TEXT NOT NULL,
  full_name TEXT NOT NULL DEFAULT '',
  sport TEXT NOT NULL CHECK (sport IN ('football', 'soccer', 'basketball')),
  position TEXT,
  flex_of TEXT,
  number INTEGER,
  listed_team TEXT,
  club_id TEXT REFERENCES clubs (id),
  tier TEXT CHECK (tier IN ('STAR', 'CORE', 'ROTATION')),
  hook TEXT NOT NULL DEFAULT '',
  canon_core INTEGER NOT NULL DEFAULT 0 CHECK (canon_core IN (0, 1)),
  provisional INTEGER NOT NULL DEFAULT 0 CHECK (provisional IN (0, 1)),
  rating INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_athletes_sport ON athletes (sport);
CREATE INDEX IF NOT EXISTS idx_athletes_club ON athletes (club_id);
