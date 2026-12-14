// src/composition/node.ts
import path from 'node:path';
import { FileDiagramRepository, FsBlobStore, MemoryDiagramCache, MemoryRateLimiter } from '../infrastructure/node/localStores';
import type { AppContainer } from '../interfaces/http/container';
import { buildContainer } from './buildContainer';

/** Composition root for `npm run dev` (AI Studio preview): data lives in .data/. */
export function containerForNode(dataDir = path.resolve(process.cwd(), '.data')): AppContainer {
  return buildContainer(
    {
      repo: new FileDiagramRepository(path.join(dataDir, 'diagrams.json')),
      cache: new MemoryDiagramCache(),
      blobs: new FsBlobStore(path.join(dataDir, 'r2')),
      rateLimiter: new MemoryRateLimiter(),
      runtime: 'local-dev',
      bindings: { d1: true, kv: true, r2: true }
    },
    process.env
  );
}
