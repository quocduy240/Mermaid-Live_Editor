CREATE TABLE IF NOT EXISTS diagrams (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  code TEXT NOT NULL,
  config TEXT NOT NULL DEFAULT '{}',
  rough INTEGER NOT NULL DEFAULT 0,
  diagram_type TEXT,
  r2_svg_key TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_diagrams_slug ON diagrams (slug);
CREATE INDEX IF NOT EXISTS idx_diagrams_updated_at ON diagrams (updated_at DESC);
