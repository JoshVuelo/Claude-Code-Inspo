CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  url TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL DEFAULT '',
  lang TEXT NOT NULL DEFAULT 'en',
  tags TEXT NOT NULL DEFAULT '[]',
  popularity INTEGER NOT NULL DEFAULT 0,
  relevance REAL NOT NULL DEFAULT 0,
  published_at INTEGER NOT NULL,
  fetched_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_items_published ON items(published_at);

CREATE TABLE IF NOT EXISTS swipes (
  item_id TEXT PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,
  decision TEXT NOT NULL CHECK (decision IN ('keep', 'discard', 'super')),
  swiped_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_swipes_time ON swipes(swiped_at);

CREATE TABLE IF NOT EXISTS notes (
  item_id TEXT PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'idea' CHECK (status IN ('idea', 'started', 'built')),
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS affinity (
  key TEXT PRIMARY KEY,
  score REAL NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS ingest_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  started_at INTEGER NOT NULL,
  finished_at INTEGER,
  stats TEXT NOT NULL DEFAULT '{}'
);
