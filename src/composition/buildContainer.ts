// src/composition/buildContainer.ts
import { GeminiDiagramAi } from '../infrastructure/gemini/GeminiDiagramAi';
import { ConsoleLogger, positiveInt, RandomIdGenerator, SystemClock, TokenAuthVerifier } from '../infrastructure/common/basics';
import type { AppContainer, HealthInfo } from '../interfaces/http/container';
import { AuthorizeAdmin, EnforceRateLimit } from '../use-cases/access/AccessControl';
import { RequestDiagramFromAi } from '../use-cases/ai/RequestDiagramFromAi';
import { SuggestVisuals } from '../use-cases/ai/SuggestVisuals';
import { DeleteDiagram } from '../use-cases/diagrams/DeleteDiagram';
import { GetDiagram } from '../use-cases/diagrams/GetDiagram';
import { GetDiagramImage } from '../use-cases/diagrams/GetDiagramImage';
import { ListDiagrams } from '../use-cases/diagrams/ListDiagrams';
import { ResolveShortLink } from '../use-cases/diagrams/ResolveShortLink';
import { RestoreDiagram } from '../use-cases/diagrams/RestoreDiagram';
import { SaveDiagram } from '../use-cases/diagrams/SaveDiagram';
import { UpdateDiagram } from '../use-cases/diagrams/UpdateDiagram';
import type { BlobStore, DiagramCache, DiagramRepository, RateLimiter } from '../use-cases/ports';

export interface RuntimeSettings {
  ADMIN_TOKEN?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  AI_DAILY_LIMIT?: string;
  AI_HOURLY_LIMIT?: string;
  WRITE_LIMIT_PER_MINUTE?: string;
}

export interface Adapters {
  repo: DiagramRepository;
  cache: DiagramCache;
  blobs: BlobStore;
  rateLimiter: RateLimiter;
  runtime: HealthInfo['runtime'];
  bindings: HealthInfo['bindings'];
}

/** Shared composition: only the storage adapters differ between Worker and Node. */
export function buildContainer(adapters: Adapters, settings: RuntimeSettings): AppContainer {
  const clock = new SystemClock();
  const ids = new RandomIdGenerator();
  const logger = new ConsoleLogger();
  const ai = new GeminiDiagramAi({ apiKey: settings.GEMINI_API_KEY, model: settings.GEMINI_MODEL });
  const enforceRateLimit = new EnforceRateLimit(adapters.rateLimiter);
  const getDiagram = new GetDiagram(adapters.repo, adapters.cache);
  const aiLimits = {
    perClientPerHour: positiveInt(settings.AI_HOURLY_LIMIT, 20),
    globalPerDay: positiveInt(settings.AI_DAILY_LIMIT, 200)
  };

  return {
    listDiagrams: new ListDiagrams(adapters.repo),
    getDiagram,
    saveDiagram: new SaveDiagram(adapters.repo, adapters.cache, adapters.blobs, clock, ids),
    updateDiagram: new UpdateDiagram(adapters.repo, adapters.cache, adapters.blobs, clock),
    deleteDiagram: new DeleteDiagram(adapters.repo, adapters.cache, adapters.blobs, clock),
    restoreDiagram: new RestoreDiagram(adapters.repo, adapters.cache, clock),
    resolveShortLink: new ResolveShortLink(getDiagram),
    getDiagramImage: new GetDiagramImage(getDiagram, adapters.blobs),
    authorizeAdmin: new AuthorizeAdmin(new TokenAuthVerifier(settings.ADMIN_TOKEN)),
    enforceRateLimit,
    requestDiagramFromAi: new RequestDiagramFromAi(ai, enforceRateLimit, aiLimits, logger),
    suggestVisuals: new SuggestVisuals(ai, enforceRateLimit, aiLimits, logger),
    checkSchema: () => (adapters.repo.checkSchema ? adapters.repo.checkSchema() : Promise.resolve(true)),
    health: { runtime: adapters.runtime, bindings: adapters.bindings, ai: ai.configured },
    logger,
    writeLimitPerMinute: positiveInt(settings.WRITE_LIMIT_PER_MINUTE, 60)
  };
}
