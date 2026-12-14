-- Week 3 (Provider RPC): project partitioning, tags, and soft delete
ALTER TABLE diagrams ADD COLUMN project_key TEXT NOT NULL DEFAULT 'general';
ALTER TABLE diagrams ADD COLUMN tags TEXT NOT NULL DEFAULT '[]';
ALTER TABLE diagrams ADD COLUMN deleted_at INTEGER;

CREATE INDEX IF NOT EXISTS idx_diagrams_project_active
  ON diagrams (project_key, deleted_at, updated_at DESC);
