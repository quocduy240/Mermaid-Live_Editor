// src/worker/index.ts
import { WorkerEntrypoint } from 'cloudflare:workers';
import { containerForWorker, type WorkerEnv } from '../composition/worker';
import { DiagramImageNotFoundError, InvalidSlugError } from '../domain/errors';
import { createApp } from '../interfaces/http/createApp';
import type {
  MermaidServiceRpc,
  RpcDiagramImageResult,
  RpcDiagramSummary
} from '../shared/rpcContracts';

export type { MermaidServiceRpc, RpcDiagramImageResult, RpcDiagramSummary };

const app = createApp((bindings) => containerForWorker(bindings as WorkerEnv));

// Everything that is not API / short link / image goes to the SPA static assets.
app.all('*', (c) => (c.env as WorkerEnv).ASSETS.fetch(c.req.raw));

export class MermaidService extends WorkerEntrypoint<WorkerEnv> implements MermaidServiceRpc {
  async listDiagrams(projectKey?: string): Promise<RpcDiagramSummary[]> {
    const diagrams = await containerForWorker(this.env).listDiagrams.execute(projectKey);
    return diagrams.map((d) => ({
      slug: d.slug,
      title: d.title,
      projectKey: d.projectKey,
      ...(d.diagramType ? { diagramType: d.diagramType } : {}),
      rough: d.rough,
      version: d.version,
      hasPng: Boolean(d.pngKey),
      hasSvg: Boolean(d.svgKey),
      updatedAt: d.updatedAt
    }));
  }

  async getDiagramImage(slug: string, format: 'png' | 'svg'): Promise<RpcDiagramImageResult> {
    try {
      const image = await containerForWorker(this.env).getDiagramImage.execute({ slug, format });
      const bytes = await new Response(image.blob.body as BodyInit).arrayBuffer();
      return {
        found: true,
        bytes,
        contentType: format === 'svg' ? 'image/svg+xml; charset=utf-8' : 'image/png',
        etag: image.etag
      };
    } catch (error) {
      if (error instanceof DiagramImageNotFoundError || error instanceof InvalidSlugError) {
        return { found: false };
      }
      throw error;
    }
  }

  async generateDiagram(
    request: {
      sourceText: string;
      kind?: string;
      direction?: string;
      language?: string;
      detail?: string;
    },
    callerId = 'bo3dinhduong'
  ): Promise<{ code: string }> {
    return containerForWorker(this.env).requestDiagramFromAi.execute(
      { mode: 'generate', request },
      callerId
    );
  }

  async repairDiagram(code: string, error: string, callerId = 'bo3dinhduong'): Promise<{ code: string }> {
    return containerForWorker(this.env).requestDiagramFromAi.execute(
      { mode: 'repair', code, error },
      callerId
    );
  }
}

export default app;
