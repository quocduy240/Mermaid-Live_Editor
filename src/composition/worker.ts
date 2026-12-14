// src/composition/worker.ts
import { D1DiagramRepository } from '../infrastructure/cloudflare/D1DiagramRepository';
import { KvDiagramCache, KvRateLimiter, R2BlobStore } from '../infrastructure/cloudflare/kvAndR2';
import type { AppContainer } from '../interfaces/http/container';
import { buildContainer, type RuntimeSettings } from './buildContainer';

export interface WorkerEnv extends RuntimeSettings {
  DB: D1Database;
  KV: KVNamespace;
  R2: R2Bucket;
  ASSETS: Fetcher;
}

const containers = new WeakMap<object, AppContainer>();

/** One container per Worker isolate/env object; bindings only exist at request time. */
export function containerForWorker(env: WorkerEnv): AppContainer {
  const cached = containers.get(env);
  if (cached) return cached;

  const container = buildContainer(
    {
      repo: new D1DiagramRepository(env.DB),
      cache: new KvDiagramCache(env.KV),
      blobs: new R2BlobStore(env.R2),
      rateLimiter: new KvRateLimiter(env.KV),
      runtime: 'cloudflare-workers',
      bindings: { d1: Boolean(env.DB), kv: Boolean(env.KV), r2: Boolean(env.R2) }
    },
    env
  );
  containers.set(env, container);
  return container;
}
