import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import {
  SLUG_REGEX,
  SaveCloudDiagramSchema,
  sanitizeSlug,
  sanitizeSvgForStorage,
  type CloudDiagramRecord
} from './src/shared/cloudContracts';
import { serializeState } from './src/utils/serde';

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'diagrams.json');
const R2_DIR = path.join(DATA_DIR, 'r2');

async function ensureDirs(): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.mkdir(R2_DIR, { recursive: true });
}

async function readLocalDiagrams(): Promise<CloudDiagramRecord[]> {
  try {
    const raw = await fs.readFile(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CloudDiagramRecord[]) : [];
  } catch {
    return [];
  }
}

async function writeLocalDiagrams(records: CloudDiagramRecord[]): Promise<void> {
  await ensureDirs();
  await fs.writeFile(DB_FILE, JSON.stringify(records, null, 2), 'utf8');
}

function safeR2Path(slug: string): string | null {
  if (!SLUG_REGEX.test(slug)) {
    return null;
  }
  const resolved = path.resolve(R2_DIR, `${slug}.svg`);
  if (!resolved.startsWith(R2_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      runtime: 'local-dev',
      bindings: { d1: true, kv: true, r2: true }
    });
  });

  app.get('/api/diagrams', async (_req, res) => {
    const diagrams = await readLocalDiagrams();
    diagrams.sort((a, b) => b.updatedAt - a.updatedAt);
    res.json({ diagrams: diagrams.slice(0, 50) });
  });

  app.post('/api/diagrams', async (req, res) => {
    const parsed = SaveCloudDiagramSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid payload' });
      return;
    }

    const data = parsed.data;
    const id = crypto.randomUUID();
    const slug = sanitizeSlug(data.title);
    const now = Date.now();

    let r2SvgKey: string | undefined;
    if (data.svgSnapshot) {
      const cleanSvg = sanitizeSvgForStorage(data.svgSnapshot);
      const targetPath = safeR2Path(slug);
      if (cleanSvg && targetPath) {
        await ensureDirs();
        await fs.writeFile(targetPath, cleanSvg, 'utf8');
        r2SvgKey = `snapshots/${slug}.svg`;
      }
    }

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

    const existing = await readLocalDiagrams();
    await writeLocalDiagrams([record, ...existing]);
    res.status(201).json({ diagram: record });
  });

  app.get('/api/diagrams/:slug', async (req, res) => {
    const { slug } = req.params;
    if (!SLUG_REGEX.test(slug)) {
      res.status(400).json({ error: 'Invalid diagram slug' });
      return;
    }
    const diagrams = await readLocalDiagrams();
    const found = diagrams.find((item) => item.slug === slug);
    if (!found) {
      res.status(404).json({ error: 'Diagram not found' });
      return;
    }
    res.json({ diagram: found });
  });

  app.delete('/api/diagrams/:slug', async (req, res) => {
    const { slug } = req.params;
    if (!SLUG_REGEX.test(slug)) {
      res.status(400).json({ error: 'Invalid diagram slug' });
      return;
    }
    const diagrams = await readLocalDiagrams();
    await writeLocalDiagrams(diagrams.filter((item) => item.slug !== slug));

    const r2Path = safeR2Path(slug);
    if (r2Path) {
      await fs.rm(r2Path, { force: true });
    }
    res.json({ ok: true });
  });

  app.get('/s/:slug', async (req, res) => {
    const { slug } = req.params;
    if (!SLUG_REGEX.test(slug)) {
      res.redirect(302, '/');
      return;
    }
    const diagrams = await readLocalDiagrams();
    const found = diagrams.find((item) => item.slug === slug);
    if (!found) {
      res.redirect(302, '/');
      return;
    }
    const hash = serializeState({
      code: found.code,
      mermaid: found.config,
      rough: found.rough,
      grid: true,
      panZoom: true
    });
    res.redirect(302, `/#${hash}`);
  });

  app.get('/assets/r2/:slug', async (req, res) => {
    const slug = req.params.slug.replace(/\.svg$/i, '');
    const targetPath = safeR2Path(slug);
    if (!targetPath) {
      res.status(400).send('Invalid asset key');
      return;
    }
    try {
      const svg = await fs.readFile(targetPath, 'utf8');
      res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader(
        'Content-Security-Policy',
        "sandbox; default-src 'none'; style-src 'unsafe-inline'"
      );
      res.send(svg);
    } catch {
      res.status(404).send('Snapshot not found');
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Mermaid Live Editor server listening on http://localhost:${PORT}`);
  });
}

void startServer();
