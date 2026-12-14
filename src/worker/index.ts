import { Hono } from 'hono';
import {
  SLUG_REGEX,
  SaveCloudDiagramSchema,
  sanitizeSlug,
  sanitizeSvgForStorage,
  type CloudDiagramRecord
} from '../shared/cloudContracts';
import { serializeState } from '../utils/serde';

export interface Env {
  DB: D1Database;
  KV: KVNamespace;
  R2: R2Bucket;
  ASSETS: Fetcher;
}

interface D1DiagramRow {
  id: string;
  slug: string;
  title: string;
  code: string;
  config: string;
  rough: number;
  diagram_type: string | null;
  r2_svg_key: string | null;
  created_at: number;
  updated_at: number;
}

function mapRow(row: D1DiagramRow): CloudDiagramRecord {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    code: row.code,
    config: row.config,
    rough: Boolean(row.rough),
    ...(row.diagram_type ? { diagramType: row.diagram_type } : {}),
    ...(row.r2_svg_key ? { r2SvgKey: row.r2_svg_key } : {}),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

const app = new Hono<{ Bindings: Env }>();

app.get('/api/health', async (c) => {
  return c.json({
    ok: true,
    runtime: 'cloudflare-workers',
    bindings: {
      d1: Boolean(c.env.DB),
      kv: Boolean(c.env.KV),
      r2: Boolean(c.env.R2)
    }
  });
});

app.get('/api/diagrams', async (c) => {
  const { results } = await c.env.DB.prepare(
    'SELECT id, slug, title, code, config, rough, diagram_type, r2_svg_key, created_at, updated_at FROM diagrams ORDER BY updated_at DESC LIMIT 50'
  ).all<D1DiagramRow>();

  return c.json({
    diagrams: (results ?? []).map(mapRow)
  });
});

app.post('/api/diagrams', async (c) => {
  let rawBody: unknown;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }

  const parsed = SaveCloudDiagramSchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? 'Invalid payload' }, 400);
  }

  const data = parsed.data;
  const id = crypto.randomUUID();
  const slug = sanitizeSlug(data.title);
  const now = Date.now();

  let r2SvgKey: string | null = null;
  if (data.svgSnapshot) {
    const cleanSvg = sanitizeSvgForStorage(data.svgSnapshot);
    if (cleanSvg) {
      r2SvgKey = `snapshots/${slug}.svg`;
      await c.env.R2.put(r2SvgKey, cleanSvg, {
        httpMetadata: {
          contentType: 'image/svg+xml; charset=utf-8',
          cacheControl: 'public, max-age=31536000, immutable'
        }
      });
    }
  }

  await c.env.DB.prepare(
    'INSERT INTO diagrams (id, slug, title, code, config, rough, diagram_type, r2_svg_key, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  )
    .bind(
      id,
      slug,
      data.title,
      data.code,
      data.config,
      data.rough ? 1 : 0,
      data.diagramType ?? null,
      r2SvgKey,
      now,
      now
    )
    .run();

  const record: CloudDiagramRecord = {
    id,
    slug,
    title: data.title,
    code: data.code,
    config: data.config,
    rough: data.rough,
    ...(data.diagramType ? { diagramType: data.diagramType } : {}),
    ...(r2SvgKey ? { r2SvgKey } : {}),
    createdAt: now,
    updatedAt: now
  };

  await c.env.KV.put(`diagram:${slug}`, JSON.stringify(record));

  return c.json({ diagram: record }, 201);
});

app.get('/api/diagrams/:slug', async (c) => {
  const slug = c.req.param('slug');
  if (!SLUG_REGEX.test(slug)) {
    return c.json({ error: 'Invalid diagram slug' }, 400);
  }

  const cached = await c.env.KV.get(`diagram:${slug}`);
  if (cached) {
    return c.json({ diagram: JSON.parse(cached) as CloudDiagramRecord });
  }

  const row = await c.env.DB.prepare(
    'SELECT id, slug, title, code, config, rough, diagram_type, r2_svg_key, created_at, updated_at FROM diagrams WHERE slug = ? LIMIT 1'
  )
    .bind(slug)
    .first<D1DiagramRow>();

  if (!row) {
    return c.json({ error: 'Diagram not found' }, 404);
  }

  const record = mapRow(row);
  await c.env.KV.put(`diagram:${slug}`, JSON.stringify(record));
  return c.json({ diagram: record });
});

app.delete('/api/diagrams/:slug', async (c) => {
  const slug = c.req.param('slug');
  if (!SLUG_REGEX.test(slug)) {
    return c.json({ error: 'Invalid diagram slug' }, 400);
  }

  const existing = await c.env.DB.prepare(
    'SELECT r2_svg_key FROM diagrams WHERE slug = ? LIMIT 1'
  )
    .bind(slug)
    .first<{ r2_svg_key: string | null }>();

  await c.env.DB.prepare('DELETE FROM diagrams WHERE slug = ?').bind(slug).run();
  await c.env.KV.delete(`diagram:${slug}`);
  if (existing?.r2_svg_key) {
    await c.env.R2.delete(existing.r2_svg_key);
  }

  return c.json({ ok: true });
});

// Short link resolver backed by KV + D1 fallback
app.get('/s/:slug', async (c) => {
  const slug = c.req.param('slug');
  if (!SLUG_REGEX.test(slug)) {
    return c.redirect('/', 302);
  }

  let record: CloudDiagramRecord | null = null;
  const cached = await c.env.KV.get(`diagram:${slug}`);
  if (cached) {
    record = JSON.parse(cached) as CloudDiagramRecord;
  } else {
    const row = await c.env.DB.prepare(
      'SELECT id, slug, title, code, config, rough, diagram_type, r2_svg_key, created_at, updated_at FROM diagrams WHERE slug = ? LIMIT 1'
    )
      .bind(slug)
      .first<D1DiagramRow>();
    if (row) {
      record = mapRow(row);
      await c.env.KV.put(`diagram:${slug}`, JSON.stringify(record));
    }
  }

  if (!record) {
    return c.redirect('/', 302);
  }

  const hash = serializeState({
    code: record.code,
    mermaid: record.config,
    rough: record.rough,
    grid: true,
    panZoom: true
  });

  return c.redirect(`/#${hash}`, 302);
});

// R2 SVG snapshot reader with strict sandbox CSP
app.get('/assets/r2/:slug', async (c) => {
  const slug = c.req.param('slug').replace(/\.svg$/i, '');
  if (!SLUG_REGEX.test(slug)) {
    return c.text('Invalid asset key', 400);
  }

  const obj = await c.env.R2.get(`snapshots/${slug}.svg`);
  if (!obj) {
    return c.text('Snapshot not found', 404);
  }

  const headers = new Headers();
  headers.set('Content-Type', 'image/svg+xml; charset=utf-8');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Content-Security-Policy', "sandbox; default-src 'none'; style-src 'unsafe-inline'");
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');

  return new Response(obj.body, { headers });
});

// Fallback to Cloudflare Static Assets (SPA)
app.all('*', (c) => {
  return c.env.ASSETS.fetch(c.req.raw);
});

export default app;
