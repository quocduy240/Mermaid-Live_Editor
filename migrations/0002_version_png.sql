-- Week 1: stable updates (version) and PNG snapshots for /i/<slug>.png
ALTER TABLE diagrams ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE diagrams ADD COLUMN r2_png_key TEXT;
