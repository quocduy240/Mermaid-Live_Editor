// src/interfaces/http/container.ts
import type { AuthorizeAdmin, EnforceRateLimit } from '../../use-cases/access/AccessControl';
import type { RequestDiagramFromAi } from '../../use-cases/ai/RequestDiagramFromAi';
import type { SuggestVisuals } from '../../use-cases/ai/SuggestVisuals';
import type { DeleteDiagram } from '../../use-cases/diagrams/DeleteDiagram';
import type { GetDiagram } from '../../use-cases/diagrams/GetDiagram';
import type { GetDiagramImage } from '../../use-cases/diagrams/GetDiagramImage';
import type { ListDiagrams } from '../../use-cases/diagrams/ListDiagrams';
import type { ResolveShortLink } from '../../use-cases/diagrams/ResolveShortLink';
import type { RestoreDiagram } from '../../use-cases/diagrams/RestoreDiagram';
import type { SaveDiagram } from '../../use-cases/diagrams/SaveDiagram';
import type { UpdateDiagram } from '../../use-cases/diagrams/UpdateDiagram';
import type { Logger } from '../../use-cases/ports';

export interface HealthInfo {
  runtime: 'cloudflare-workers' | 'local-dev';
  bindings: { d1: boolean; kv: boolean; r2: boolean };
  ai: boolean;
}

/** Everything the HTTP layer needs, wired by a composition root. */
export interface AppContainer {
  listDiagrams: ListDiagrams;
  getDiagram: GetDiagram;
  saveDiagram: SaveDiagram;
  updateDiagram: UpdateDiagram;
  deleteDiagram: DeleteDiagram;
  restoreDiagram: RestoreDiagram;
  resolveShortLink: ResolveShortLink;
  getDiagramImage: GetDiagramImage;
  authorizeAdmin: AuthorizeAdmin;
  enforceRateLimit: EnforceRateLimit;
  requestDiagramFromAi: RequestDiagramFromAi;
  suggestVisuals: SuggestVisuals;
  checkSchema: () => Promise<boolean>;
  health: HealthInfo;
  logger: Logger;
  writeLimitPerMinute: number;
}
