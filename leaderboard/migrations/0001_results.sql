CREATE TABLE results (
  player TEXT NOT NULL,
  played_at INTEGER NOT NULL,
  name TEXT NOT NULL,
  event TEXT NOT NULL,
  variant TEXT NOT NULL,
  difficulty TEXT NOT NULL,
  category TEXT NOT NULL,
  score REAL NOT NULL,
  rank INTEGER NOT NULL,
  field INTEGER NOT NULL,
  PRIMARY KEY (player, played_at)
) WITHOUT ROWID;

CREATE INDEX results_by_board ON results (event, variant, score);
CREATE INDEX results_by_time ON results (played_at);

CREATE TABLE championships (
  player TEXT NOT NULL,
  played_at INTEGER NOT NULL,
  name TEXT NOT NULL,
  difficulty TEXT NOT NULL,
  category TEXT NOT NULL,
  sweden_rank INTEGER NOT NULL,
  gold INTEGER NOT NULL,
  silver INTEGER NOT NULL,
  bronze INTEGER NOT NULL,
  PRIMARY KEY (player, played_at)
) WITHOUT ROWID;

CREATE INDEX championships_by_difficulty ON championships (difficulty);
