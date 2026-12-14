// src/interfaces/http/createApp.ts
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { ValidationError } from '../../domain/errors';
import { AiDiagramRequestSchema, AiVisualsRequestSchema, SaveCloudDiagramSchema } from '../../shared/cloudContracts';
import type { ImageFormat } from '../../use-cases/diagrams/GetDiagramImage';
import type { AppContainer } from './container';
import { toHttpError } from './errorMapper';
import { renderSharePage } from './sharePage';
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

  app.get('/api/health', async (c) => {
    const { health, checkSchema } = c.var.container;
    const schemaOk = await checkSchema();
    return c.json({ ok: true, runtime: health.runtime, bindings: health.bindings, ai: health.ai, schemaOk });
  });

  app.get('/api/auth/verify', requireAdmin, (c) => {
    return c.json({ ok: true });
  });

  app.get('/api/diagrams', requireAdmin, async (c) => {
    const projectKey = c.req.query('projectKey');
    const diagrams = await c.var.container.listDiagrams.execute(projectKey ? { projectKey } : undefined);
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
    const hard = c.req.query('hard') === '1';
    await c.var.container.deleteDiagram.execute(c.req.param('slug'), { hard });
    return c.json({ ok: true });
  });

  app.post('/api/diagrams/:slug/restore', requireAdmin, limitWrites, async (c) => {
    const diagram = await c.var.container.restoreDiagram.execute(c.req.param('slug'));
    return c.json({ diagram: toRecord(diagram) });
  });

  app.post('/api/ai/diagram', requireAdmin, async (c) => {
    const parsed = AiDiagramRequestSchema.safeParse(await readJson(c));
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid AI request');
    }
    const result = await c.var.container.requestDiagramFromAi.execute(parsed.data, clientIdOf(c));
    return c.json(result);
  });

  app.post('/api/ai/visuals', requireAdmin, async (c) => {
    const parsed = AiVisualsRequestSchema.safeParse(await readJson(c));
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid AI request');
    }
    const suggestions = await c.var.container.suggestVisuals.execute(parsed.data, clientIdOf(c));
    return c.json({ suggestions });
  });

  // Short link: a tiny HTML page with Open Graph tags (for Facebook/Zalo previews)
  // that immediately forwards browsers to the editor. Unknown slugs go home.
  app.get('/s/:slug', async (c) => {
    const diagram = await c.var.container.resolveShortLink.execute(c.req.param('slug'));
    if (!diagram) {
      return c.redirect('/', 302);
    }
    const origin = new URL(c.req.url).origin;
    return c.html(renderSharePage(diagram, origin, `/#${toEditorHash(diagram)}`), 200, {
      'Cache-Control': 'public, max-age=60'
    });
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

  // Public, embeddable images: /i/<slug>.svg, /i/<slug>.png and /i/<slug>.og.png (1200x630)
  app.get('/i/:file', async (c) => {
    const file = c.req.param('file');
    const og = /^(.+)\.og\.png$/i.exec(file);
    const match = og ? null : /^(.+)\.(svg|png)$/i.exec(file);
    if (!og && !match) {
      return c.json(
        { error: { code: 'IMAGE_NOT_FOUND', message: 'Use /i/<slug>.svg, /i/<slug>.png or /i/<slug>.og.png' } },
        404
      );
    }
    const slug = og ? og[1] : (match as RegExpExecArray)[1];
    const format: ImageFormat = og ? 'og' : ((match as RegExpExecArray)[2].toLowerCase() as ImageFormat);
    return serveImage(c, slug, format, 'public, max-age=300, stale-while-revalidate=86400');
  });

  // Legacy SVG snapshot URL kept for links created before /i/.
  app.get('/assets/r2/:slug', async (c) => {
    const slug = c.req.param('slug').replace(/\.svg$/i, '');
    return serveImage(c, slug, 'svg', 'public, max-age=300, stale-while-revalidate=86400');
  });

  return app;
}
