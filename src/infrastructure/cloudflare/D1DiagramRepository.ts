// src/infrastructure/cloudflare/D1DiagramRepository.ts
import { DEFAULT_PROJECT_KEY, type Diagram } from '../../domain/Diagram';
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
  project_key: string | null;
  tags: string | null;
  deleted_at: number | null;
  version: number | null;
  created_at: number;
  updated_at: number;
}

const COLUMNS =
  'id, slug, title, code, config, rough, diagram_type, r2_svg_key, r2_png_key, r2_og_key, project_key, tags, deleted_at, version, created_at, updated_at';

function parseTags(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((t): t is string => typeof t === 'string') : [];
  } catch {
    return [];
  }
}

function toDiagram(row: D1DiagramRow): Diagram {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    code: row.code,
    config: row.config,
    rough: Boolean(row.rough),
    ...(row.diagram_type ? { diagramType: row.diagram_type } : {}),
    projectKey: row.project_key || DEFAULT_PROJECT_KEY,
    tags: parseTags(row.tags),
    ...(row.deleted_at !== null && row.deleted_at !== undefined ? { deletedAt: row.deleted_at } : {}),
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

  async list(limit: number, projectKey?: string): Promise<Diagram[]> {
    const statement = projectKey
      ? this.db
          .prepare(
            `SELECT ${COLUMNS} FROM diagrams WHERE deleted_at IS NULL AND project_key = ? ORDER BY updated_at DESC LIMIT ?`
          )
          .bind(projectKey, limit)
      : this.db
          .prepare(`SELECT ${COLUMNS} FROM diagrams WHERE deleted_at IS NULL ORDER BY updated_at DESC LIMIT ?`)
          .bind(limit);
    const { results } = await statement.all<D1DiagramRow>();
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
      .prepare(
        `INSERT INTO diagrams (${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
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
        d.projectKey || DEFAULT_PROJECT_KEY,
        JSON.stringify(d.tags ?? []),
        d.deletedAt ?? null,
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
         r2_svg_key = ?, r2_png_key = ?, r2_og_key = ?, project_key = ?, tags = ?, deleted_at = ?, version = ?, updated_at = ? WHERE slug = ?`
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
        d.projectKey || DEFAULT_PROJECT_KEY,
        JSON.stringify(d.tags ?? []),
        d.deletedAt ?? null,
        d.version,
        d.updatedAt,
        d.slug
      )
      .run();
  }

  async softDelete(slug: string, deletedAt: number): Promise<boolean> {
    const res = await this.db
      .prepare('UPDATE diagrams SET deleted_at = COALESCE(deleted_at, ?) WHERE slug = ?')
      .bind(deletedAt, slug)
      .run();
    return Boolean((res.meta as { changes?: number } | undefined)?.changes);
  }

  async restore(slug: string, updatedAt: number): Promise<Diagram | null> {
    const res = await this.db
      .prepare('UPDATE diagrams SET deleted_at = NULL, updated_at = ? WHERE slug = ?')
      .bind(updatedAt, slug)
      .run();
    if (!res.meta?.changes) {
      return null;
    }
    return this.findBySlug(slug);
  }

  async delete(slug: string): Promise<void> {
    await this.db.prepare('DELETE FROM diagrams WHERE slug = ?').bind(slug).run();
  }

  async checkSchema(): Promise<boolean> {
    try {
      await this.db
        .prepare('SELECT id, version, r2_png_key, r2_og_key, project_key, deleted_at FROM diagrams LIMIT 0')
        .all();
      return true;
    } catch {
      return false;
    }
  }
}
