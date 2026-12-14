-- Week 2: Open Graph (social preview) image per diagram, served at /i/<slug>.og.png
ALTER TABLE diagrams ADD COLUMN r2_og_key TEXT;
