// src/interfaces/http/createApp.ts
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { ValidationError } from '../../domain/errors';
import { AiDiagramRequestSchema, SaveCloudDiagramSchema } from '../../shared/cloudContracts';
import type { ImageFormat } from '../../use-cases/diagrams/GetDiagramImage';
import type { AppContainer } from './container';
import { toHttpError } from './errorMapper';
import { toEditorHash, toRecord } from './presenters';

type AppEnv = { Bindings: object; Variables: { container: AppContainer } };
type AppContext = Context<AppEnv>;

const MAX_BODY_BYTES = 8 * 1024 * 1024;
const SVG_CSP = "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:";

export function clientIdOf(c: AppContext): string {
  const cf = c.req.header('cf-connecting-ip');
  if (cf) return cf;
  const forwarded = c.req.header('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return 'anonymous';
}

function bearerToken(c: AppContext): string | null {
  const header = c.req.header('authorization') ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match ? match[1].trim() : null;
}

async function readJson(c: AppContext): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw new ValidationError('Invalid JSON body');
  }
}

function parseSaveBody(raw: unknown) {
  const parsed = SaveCloudDiagramSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid payload');
  }
  return parsed.data;
}

/**
 * Builds the single HTTP app shared by Cloudflare Workers and the Node dev
 * server. `resolveContainer` receives the runtime bindings (Worker env or
 * nothing on Node) and returns the wired use-cases.
 */
export function createApp(resolveContainer: (bindings: object) => AppContainer): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  app.use('*', async (c, next) => {
    c.set('container', resolveContainer(c.env));
    await next();
  });

  app.onError((error, c) => {
    const logger = c.var.container?.logger ?? { error: (m: string, d?: unknown) => console.error(m, d) };
    const { status, body } = toHttpError(error, logger);
    return c.json(body, status);
  });

  const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
    await c.var.container.authorizeAdmin.execute(bearerToken(c));
    await next();
  };

  const limitWrites: MiddlewareHandler<AppEnv> = async (c, next) => {
    const { enforceRateLimit, writeLimitPerMinute } = c.var.container;
    await enforceRateLimit.execute([
      { bucket: `write:${clientIdOf(c)}`, limit: writeLimitPerMinute, windowSeconds: 60 }
    ]);
    await next();
  };

  app.use(
    '/api/*',
    bodyLimit({
      maxSize: MAX_BODY_BYTES,
      onError: (c) => c.json({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request body too large' } }, 413)
    })
  );

  app.get('/api/health', (c) => {
    const { health } = c.var.container;
    return c.json({ ok: true, runtime: health.runtime, bindings: health.bindings, ai: health.ai });
  });

  app.get('/api/diagrams', requireAdmin, async (c) => {
    const diagrams = await c.var.container.listDiagrams.execute();
    return c.json({ diagrams: diagrams.map(toRecord) });
  });

  app.post('/api/diagrams', requireAdmin, limitWrites, async (c) => {
    const draft = parseSaveBody(await readJson(c));
    const diagram = await c.var.container.saveDiagram.execute(draft);
    return c.json({ diagram: toRecord(diagram) }, 201);
  });

  app.get('/api/diagrams/:slug', async (c) => {
    const diagram = await c.var.container.getDiagram.execute(c.req.param('slug'));
    return c.json({ diagram: toRecord(diagram) });
  });

  app.put('/api/diagrams/:slug', requireAdmin, limitWrites, async (c) => {
    const draft = parseSaveBody(await readJson(c));
    const diagram = await c.var.container.updateDiagram.execute(c.req.param('slug'), draft);
    return c.json({ diagram: toRecord(diagram) });
  });

  app.delete('/api/diagrams/:slug', requireAdmin, limitWrites, async (c) => {
    await c.var.container.deleteDiagram.execute(c.req.param('slug'));
    return c.json({ ok: true });
  });

  app.post('/api/ai/diagram', requireAdmin, async (c) => {
    const parsed = AiDiagramRequestSchema.safeParse(await readJson(c));
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid AI request');
    }
    const result = await c.var.container.requestDiagramFromAi.execute(parsed.data, clientIdOf(c));
    return c.json(result);
  });

  // Short link resolver: unknown slugs go back to the editor home.
  app.get('/s/:slug', async (c) => {
    const diagram = await c.var.container.resolveShortLink.execute(c.req.param('slug'));
    return c.redirect(diagram ? `/#${toEditorHash(diagram)}` : '/', 302);
  });

  const serveImage = async (c: AppContext, slug: string, format: ImageFormat, cacheControl: string) => {
    const image = await c.var.container.getDiagramImage.execute({ slug, format });
    const headers = new Headers({
      'Content-Type': format === 'svg' ? 'image/svg+xml; charset=utf-8' : 'image/png',
      'Cache-Control': cacheControl,
      ETag: image.etag,
      'X-Content-Type-Options': 'nosniff',
      'Access-Control-Allow-Origin': '*'
    });
    if (format === 'svg') {
      headers.set('Content-Security-Policy', SVG_CSP);
    }
    if (c.req.header('if-none-match') === image.etag) {
      return new Response(null, { status: 304, headers });
    }
    return new Response(image.blob.body as BodyInit, { status: 200, headers });
  };

  // Public, embeddable images: /i/<slug>.svg and /i/<slug>.png
  app.get('/i/:file', async (c) => {
    const match = /^(.+)\.(svg|png)$/i.exec(c.req.param('file'));
    if (!match) {
      return c.json({ error: { code: 'IMAGE_NOT_FOUND', message: 'Use /i/<slug>.svg or /i/<slug>.png' } }, 404);
    }
    return serveImage(
      c,
      match[1],
      match[2].toLowerCase() as ImageFormat,
      'public, max-age=300, stale-while-revalidate=86400'
    );
  });

  // Legacy SVG snapshot URL kept for links created before /i/.
  app.get('/assets/r2/:slug', async (c) => {
    const slug = c.req.param('slug').replace(/\.svg$/i, '');
    return serveImage(c, slug, 'svg', 'public, max-age=300, stale-while-revalidate=86400');
  });

  return app;
}
