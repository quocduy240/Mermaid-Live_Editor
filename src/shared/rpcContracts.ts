// src/shared/rpcContracts.ts
export interface RpcDiagramSummary {
  slug: string;
  title: string;
  projectKey: string;
  diagramType?: string;
  rough: boolean;
  version: number;
  hasPng: boolean;
  hasSvg: boolean;
  updatedAt: number;
}

export interface RpcDiagramImageResult {
  found: boolean;
  bytes?: ArrayBuffer;
  contentType?: string;
  etag?: string;
}

export interface MermaidServiceRpc {
  listDiagrams(projectKey?: string): Promise<RpcDiagramSummary[]>;
  getDiagramImage(slug: string, format: 'png' | 'svg'): Promise<RpcDiagramImageResult>;
  generateDiagram(
    request: {
      sourceText: string;
      kind?: string;
      direction?: string;
      language?: string;
      detail?: string;
    },
    callerId?: string
  ): Promise<{ code: string }>;
  repairDiagram(code: string, error: string, callerId?: string): Promise<{ code: string }>;
}
