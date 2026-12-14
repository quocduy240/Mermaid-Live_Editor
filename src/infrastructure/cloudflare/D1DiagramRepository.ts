// src/infrastructure/cloudflare/D1DiagramRepository.ts
import type { Diagram } from '../../domain/Diagram';
import type { DiagramRepository } from '../../use-cases/ports';

interface D1DiagramRow {
  id: string;
  slug: string;
  title: string;
  code: string;
  config: string;
  rough: number;
  diagram_type: string | null;
  r2_svg_key: string | null;
  r2_png_key: string | null;
  r2_og_key: string | null;
  version: number | null;
  created_at: number;
  updated_at: number;
}

const COLUMNS =
  'id, slug, title, code, config, rough, diagram_type, r2_svg_key, r2_png_key, r2_og_key, version, created_at, updated_at';

function toDiagram(row: D1DiagramRow): Diagram {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    code: row.code,
    config: row.config,
    rough: Boolean(row.rough),
    ...(row.diagram_type ? { diagramType: row.diagram_type } : {}),
    ...(row.r2_svg_key ? { svgKey: row.r2_svg_key } : {}),
    ...(row.r2_png_key ? { pngKey: row.r2_png_key } : {}),
    ...(row.r2_og_key ? { ogKey: row.r2_og_key } : {}),
    version: row.version ?? 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export class D1DiagramRepository implements DiagramRepository {
  constructor(private readonly db: D1Database) {}

  async list(limit: number): Promise<Diagram[]> {
    const { results } = await this.db
      .prepare(`SELECT ${COLUMNS} FROM diagrams ORDER BY updated_at DESC LIMIT ?`)
      .bind(limit)
      .all<D1DiagramRow>();
    return (results ?? []).map(toDiagram);
  }

  async findBySlug(slug: string): Promise<Diagram | null> {
    const row = await this.db
      .prepare(`SELECT ${COLUMNS} FROM diagrams WHERE slug = ? LIMIT 1`)
      .bind(slug)
      .first<D1DiagramRow>();
    return row ? toDiagram(row) : null;
  }

  async insert(d: Diagram): Promise<void> {
    await this.db
      .prepare(`INSERT INTO diagrams (${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(
        d.id,
        d.slug,
        d.title,
        d.code,
        d.config,
        d.rough ? 1 : 0,
        d.diagramType ?? null,
        d.svgKey ?? null,
        d.pngKey ?? null,
        d.ogKey ?? null,
        d.version,
        d.createdAt,
        d.updatedAt
      )
      .run();
  }

  async update(d: Diagram): Promise<void> {
    await this.db
      .prepare(
        `UPDATE diagrams SET title = ?, code = ?, config = ?, rough = ?, diagram_type = ?,
         r2_svg_key = ?, r2_png_key = ?, r2_og_key = ?, version = ?, updated_at = ? WHERE slug = ?`
      )
      .bind(
        d.title,
        d.code,
        d.config,
        d.rough ? 1 : 0,
        d.diagramType ?? null,
        d.svgKey ?? null,
        d.pngKey ?? null,
        d.ogKey ?? null,
        d.version,
        d.updatedAt,
        d.slug
      )
      .run();
  }

  async delete(slug: string): Promise<void> {
    await this.db.prepare('DELETE FROM diagrams WHERE slug = ?').bind(slug).run();
  }
}
