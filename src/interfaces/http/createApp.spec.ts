// src/interfaces/http/createApp.spec.ts
import { describe, expect, it, jest } from '@jest/globals';
import { TokenAuthVerifier } from '../../infrastructure/common/basics';
import { AuthorizeAdmin, EnforceRateLimit } from '../../use-cases/access/AccessControl';
import { RequestDiagramFromAi } from '../../use-cases/ai/RequestDiagramFromAi';
import { SuggestVisuals } from '../../use-cases/ai/SuggestVisuals';
import { DeleteDiagram } from '../../use-cases/diagrams/DeleteDiagram';
import { GetDiagram } from '../../use-cases/diagrams/GetDiagram';
import { GetDiagramImage } from '../../use-cases/diagrams/GetDiagramImage';
import { ListDiagrams } from '../../use-cases/diagrams/ListDiagrams';
import { ResolveShortLink } from '../../use-cases/diagrams/ResolveShortLink';
import { RestoreDiagram } from '../../use-cases/diagrams/RestoreDiagram';
import { SaveDiagram } from '../../use-cases/diagrams/SaveDiagram';
import { UpdateDiagram } from '../../use-cases/diagrams/UpdateDiagram';
import {
  allowAll,
  fakeBlobs,
  fakeCache,
  fakeRepo,
  fixedClock,
  fixedIds,
  makeDiagram,
  PNG_BYTES,
  silentLogger
} from '../../use-cases/__fixtures__/fakes';
import type { DiagramAi, DiagramRepository, RateLimiter, VisualSuggester } from '../../use-cases/ports';
import type { AppContainer } from './container';
import { createApp } from './createApp';

const TOKEN = 'secret-token-for-tests-0123456789';
const auth = { Authorization: `Bearer ${TOKEN}` };

function setup(
  options: { repo?: DiagramRepository; limiter?: RateLimiter; ai?: DiagramAi; suggester?: VisualSuggester } = {}
) {
  const existing = makeDiagram({
    title: 'Quy trình <thanh toán>',
    version: 2,
    pngKey: 'png/checkout-flow-abc123.png',
    ogKey: 'og/checkout-flow-abc123.png'
  });
  const repo = options.repo ?? fakeRepo([existing]);
  const cache = fakeCache();
  const blobs = fakeBlobs({
    'png/checkout-flow-abc123.png': { body: PNG_BYTES, contentType: 'image/png' },
    'snapshots/checkout-flow-abc123.svg': { body: '<svg/>', contentType: 'image/svg+xml' },
    'og/checkout-flow-abc123.png': { body: PNG_BYTES, contentType: 'image/png' }
  });
  const suggester: VisualSuggester = options.suggester ?? {
    suggest: async () =>
      JSON.stringify({
        suggestions: [
          { title: 'Các bước', engine: 'infographic', code: 'infographic sequence-steps-simple\ndata\n  items\n    - label A' },
          { title: 'Lưu đồ', engine: 'mermaid', code: 'flowchart TD\nA-->B' }
        ]
      })
  };
  const logger = silentLogger();
  const rate = new EnforceRateLimit(options.limiter ?? allowAll);
  const getDiagram = new GetDiagram(repo, cache);
  const ai: DiagramAi = options.ai ?? {
    generate: async () => 'flowchart TD\nA-->B',
    repair: async () => 'flowchart TD\nA-->B'
  };
  const container: AppContainer = {
    listDiagrams: new ListDiagrams(repo),
    getDiagram,
    saveDiagram: new SaveDiagram(repo, cache, blobs, fixedClock(), fixedIds),
    updateDiagram: new UpdateDiagram(repo, cache, blobs, fixedClock()),
    deleteDiagram: new DeleteDiagram(repo, cache, blobs, fixedClock()),
    restoreDiagram: new RestoreDiagram(repo, cache, fixedClock()),
    resolveShortLink: new ResolveShortLink(getDiagram),
    getDiagramImage: new GetDiagramImage(getDiagram, blobs),
    authorizeAdmin: new AuthorizeAdmin(new TokenAuthVerifier(TOKEN)),
    enforceRateLimit: rate,
    requestDiagramFromAi: new RequestDiagramFromAi(ai, rate, { perClientPerHour: 20, globalPerDay: 200 }, logger),
    suggestVisuals: new SuggestVisuals(suggester, rate, { perClientPerHour: 20, globalPerDay: 200 }, logger),
    checkSchema: () => (repo.checkSchema ? repo.checkSchema() : Promise.resolve(true)),
    health: { runtime: 'local-dev', bindings: { d1: true, kv: true, r2: true }, ai: true },
    logger,
    writeLimitPerMinute: 60
  };
  return { app: createApp(() => container), existing, logger, repo };
}


describe('admin protection', () => {
  it('rejects list, create, update, delete and AI calls without a valid token', async () => {
    const { app, existing } = setup();
    const calls: Array<[string, RequestInit]> = [
      ['/api/diagrams', {}],
      ['/api/diagrams', { method: 'POST' }],
      [`/api/diagrams/${existing.slug}`, { method: 'PUT' }],
      [`/api/diagrams/${existing.slug}`, { method: 'DELETE' }],
      ['/api/ai/diagram', { method: 'POST' }]
    ];
    for (const [path, init] of calls) {
      const res = await app.request(path, { ...init, headers: { Authorization: 'Bearer wrong' } });
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: { code: 'UNAUTHORIZED', message: 'Admin token required' } });
    }
  });

  it('keeps reading a single diagram and short links public', async () => {
    const { app, existing } = setup();
    expect((await app.request(`/api/diagrams/${existing.slug}`)).status).toBe(200);
    const share = await app.request(`/s/${existing.slug}`);
    expect(share.status).toBe(200);
    expect(share.headers.get('content-type')).toContain('text/html');
  });

  it('rejects /api/ai/visuals without a token', async () => {
    const { app } = setup();
    expect((await app.request('/api/ai/visuals', { method: 'POST' })).status).toBe(401);
  });

  it('rejects everything when ADMIN_TOKEN is empty', async () => {
    await expect(new TokenAuthVerifier('').verify('')).resolves.toBe(false);
    await expect(new TokenAuthVerifier(undefined).verify('anything')).resolves.toBe(false);
  });
});

describe('diagram routes', () => {
  it('creates and updates a diagram keeping the slug', async () => {
    const { app } = setup({ repo: fakeRepo() });
    const body = { title: 'Flow', code: 'flowchart TD\nA-->B', config: '{}', rough: false };

    const created = await app.request('/api/diagrams', { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    expect(created.status).toBe(201);
    const { diagram } = (await created.json()) as { diagram: { slug: string; version: number } };
    expect(diagram.version).toBe(1);

    const updated = await app.request(`/api/diagrams/${diagram.slug}`, {
      method: 'PUT',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, title: 'Flow v2' })
    });
    expect(updated.status).toBe(200);
    expect(await updated.json()).toMatchObject({ diagram: { slug: diagram.slug, version: 2, title: 'Flow v2' } });
  });

  it('returns 400 for invalid payloads', async () => {
    const { app } = setup();
    const res = await app.request('/api/diagrams', {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: ' ', code: '', config: '{}' })
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
  });

  it('never leaks infrastructure errors', async () => {
    const broken = fakeRepo();
    broken.list.mockRejectedValueOnce(new Error('D1_ERROR: no such table: diagrams'));
    const { app, logger } = setup({ repo: broken });

    const res = await app.request('/api/diagrams', { headers: auth });
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(text).not.toContain('D1_ERROR');
    expect(JSON.parse(text)).toEqual({ error: { code: 'INTERNAL', message: 'Internal error' } });
    expect(logger.error).toHaveBeenCalled();
  });

  it('returns 429 when the write limit is exhausted', async () => {
    const { app, existing } = setup({ limiter: { consume: async () => false } });
    const res = await app.request(`/api/diagrams/${existing.slug}`, { method: 'DELETE', headers: auth });
    expect(res.status).toBe(429);
  });
});

describe('AI route', () => {
  it('returns sanitised code for a valid request', async () => {
    const { app } = setup({
      ai: { generate: async () => '```mermaid\nmindmap\n  root\n```', repair: async () => '' }
    });
    const res = await app.request('/api/ai/diagram', {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'generate', request: { sourceText: 'Dàn ý bài viết về dinh dưỡng', kind: 'mindmap' } })
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ code: 'mindmap\n  root' });
  });

  it('maps provider failures to 503 without leaking details', async () => {
    const generate = jest.fn(async () => {
      throw new Error('API key not valid: AIzaSecret');
    });
    const { app } = setup({ ai: { generate, repair: generate } });
    const res = await app.request('/api/ai/diagram', {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'generate', request: { sourceText: 'Đoạn văn đủ dài để tạo sơ đồ' } })
    });
    const text = await res.text();
    expect(res.status).toBe(503);
    expect(text).not.toContain('AIza');
  });
});

describe('image routes', () => {
  it('serves PNG with ETag, CORS and supports 304', async () => {
    const { app, existing } = setup();
    const res = await app.request(`/i/${existing.slug}.png`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/png');
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    const etag = res.headers.get('etag');
    expect(etag).toBe('"checkout-flow-abc123-v2-png"');
    expect(new Uint8Array(await res.arrayBuffer())[0]).toBe(0x89);

    const cached = await app.request(`/i/${existing.slug}.png`, { headers: { 'If-None-Match': etag ?? '' } });
    expect(cached.status).toBe(304);
  });

  it('serves SVG with a sandbox CSP and keeps the legacy /assets/r2 URL', async () => {
    const { app, existing } = setup();
    for (const path of [`/i/${existing.slug}.svg`, `/assets/r2/${existing.slug}`]) {
      const res = await app.request(path);
      expect(res.status).toBe(200);
      expect(res.headers.get('content-security-policy')).toContain('sandbox');
    }
  });

  it('returns 404 for unknown images and bad extensions', async () => {
    const { app } = setup();
    expect((await app.request('/i/missing-slug.png')).status).toBe(404);
    expect((await app.request('/i/checkout-flow-abc123.gif')).status).toBe(404);
  });
});


describe('week 2: share page, OG image and visual suggestions', () => {
  it('serves /s/<slug> as HTML with escaped Open Graph tags and an editor redirect', async () => {
    const { app, existing } = setup();
    const res = await app.request(`http://mermaid.test/s/${existing.slug}`);
    const html = await res.text();

    expect(html).toContain('<meta property="og:title" content="Quy trình &lt;thanh toán&gt;">');
    expect(html).toContain(`<meta property="og:image" content="http://mermaid.test/i/${existing.slug}.og.png">`);
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
    expect(html).toMatch(/<meta http-equiv="refresh" content="0;url=\/#pako:/);
    expect(html).toMatch(/location\.replace\("\/#pako:/);
    expect(html).not.toContain('<thanh');
  });

  it('still redirects unknown short links home', async () => {
    const { app } = setup();
    const res = await app.request('/s/missing-slug');
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/');
  });

  it('serves the OG image at /i/<slug>.og.png', async () => {
    const { app, existing } = setup();
    const res = await app.request(`/i/${existing.slug}.og.png`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/png');
    expect(res.headers.get('etag')).toBe('"checkout-flow-abc123-v2-og"');
  });

  it('returns suggestions from /api/ai/visuals', async () => {
    const { app } = setup();
    const res = await app.request('/api/ai/visuals', {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ sourceText: 'Quy trình nấu gạo lứt gồm bốn bước', language: 'vi' })
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { suggestions: Array<{ engine: string }> };
    expect(body.suggestions.map((s) => s.engine)).toEqual(['infographic', 'mermaid']);
  });

  it('returns 422 when the AI produced nothing usable', async () => {
    const { app } = setup({ suggester: { suggest: async () => '{"suggestions":[]}' } });
    const res = await app.request('/api/ai/visuals', {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ sourceText: 'Quy trình nấu gạo lứt gồm bốn bước' })
    });
    expect(res.status).toBe(422);
  });
});

describe('provider contract: health schemaOk, auth verify, projectKey, soft delete & restore', () => {
  it('exposes schemaOk in /api/health and verifies tokens on /api/auth/verify', async () => {
    const repo = fakeRepo();
    repo.checkSchema.mockResolvedValueOnce(false);
    const { app } = setup({ repo });

    const healthFail = await app.request('/api/health');
    expect(healthFail.status).toBe(200);
    expect(await healthFail.json()).toMatchObject({ ok: true, schemaOk: false });

    expect((await app.request('/api/auth/verify')).status).toBe(401);
    const okRes = await app.request('/api/auth/verify', { headers: auth });
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual({ ok: true });
  });

  it('filters diagrams by projectKey and preserves embed images across soft delete until hard delete', async () => {
    const d1 = makeDiagram({
      slug: 'bo3-thuc-don-111111',
      title: 'Thực đơn Bộ 3',
      projectKey: 'bo3dinhduong',
      pngKey: 'png/bo3-thuc-don-111111.png'
    });
    const d2 = makeDiagram({
      slug: 'chung-222222',
      title: 'Sơ đồ chung',
      projectKey: 'general'
    });
    const repo = fakeRepo([d1, d2]);
    const cache = fakeCache();
    const blobs = fakeBlobs({
      'png/bo3-thuc-don-111111.png': { body: PNG_BYTES, contentType: 'image/png' },
      'snapshots/checkout-flow-abc123.svg': { body: '<svg/>', contentType: 'image/svg+xml' }
    });
    const logger = silentLogger();
    const rate = new EnforceRateLimit(allowAll);
    const getDiagram = new GetDiagram(repo, cache);
    const ai: DiagramAi = { generate: async () => 'flowchart TD\nA-->B', repair: async () => 'flowchart TD\nA-->B' };
    const container: AppContainer = {
      listDiagrams: new ListDiagrams(repo),
      getDiagram,
      saveDiagram: new SaveDiagram(repo, cache, blobs, fixedClock(), fixedIds),
      updateDiagram: new UpdateDiagram(repo, cache, blobs, fixedClock()),
      deleteDiagram: new DeleteDiagram(repo, cache, blobs, fixedClock()),
      restoreDiagram: new RestoreDiagram(repo, cache, fixedClock()),
      resolveShortLink: new ResolveShortLink(getDiagram),
      getDiagramImage: new GetDiagramImage(getDiagram, blobs),
      authorizeAdmin: new AuthorizeAdmin(new TokenAuthVerifier(TOKEN)),
      enforceRateLimit: rate,
      requestDiagramFromAi: new RequestDiagramFromAi(ai, rate, { perClientPerHour: 20, globalPerDay: 200 }, logger),
      suggestVisuals: new SuggestVisuals({ suggest: async () => '{"suggestions":[]}' }, rate, { perClientPerHour: 20, globalPerDay: 200 }, logger),
      checkSchema: () => repo.checkSchema(),
      health: { runtime: 'local-dev', bindings: { d1: true, kv: true, r2: true }, ai: true },
      logger,
      writeLimitPerMinute: 60
    };
    const app = createApp(() => container);

    const listBo3 = await app.request('/api/diagrams?projectKey=bo3dinhduong', { headers: auth });
    expect(listBo3.status).toBe(200);
    const listBody = (await listBo3.json()) as { diagrams: Array<{ slug: string; projectKey: string }> };
    expect(listBody.diagrams.map((d) => d.slug)).toEqual(['bo3-thuc-don-111111']);

    // Soft delete hides from list, yet /i/<slug>.png continues serving
    const softDel = await app.request(`/api/diagrams/${d1.slug}`, { method: 'DELETE', headers: auth });
    expect(softDel.status).toBe(200);
    const afterSoft = (await (await app.request('/api/diagrams?projectKey=bo3dinhduong', { headers: auth })).json()) as {
      diagrams: unknown[];
    };
    expect(afterSoft.diagrams).toEqual([]);
    expect((await app.request(`/i/${d1.slug}.png`)).status).toBe(200);

    // Restore brings it back
    const restoreRes = await app.request(`/api/diagrams/${d1.slug}/restore`, { method: 'POST', headers: auth });
    expect(restoreRes.status).toBe(200);
    const afterRestore = (await (await app.request('/api/diagrams?projectKey=bo3dinhduong', { headers: auth })).json()) as {
      diagrams: Array<{ slug: string }>;
    };
    expect(afterRestore.diagrams.map((d) => d.slug)).toEqual(['bo3-thuc-don-111111']);

    // Hard delete removes DB record and R2 image
    const hardDel = await app.request(`/api/diagrams/${d1.slug}?hard=1`, { method: 'DELETE', headers: auth });
    expect(hardDel.status).toBe(200);
    expect((await app.request(`/i/${d1.slug}.png`)).status).toBe(404);
  });
});
