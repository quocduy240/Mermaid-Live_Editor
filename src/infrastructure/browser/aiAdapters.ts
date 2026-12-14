// src/infrastructure/browser/aiAdapters.ts
import type { DiagramRequest } from '../../domain/DiagramRequest';
import type { DiagramAi, DiagramValidator, ValidationResult } from '../../use-cases/ports';
import { requestAiDiagram } from '../../utils/cloudApi';
import { parseMermaid, renderMermaid } from '../../utils/mermaidRenderer';

/** Browser-side DiagramAi: forwards to POST /api/ai/diagram (the key stays on the server). */
export class HttpDiagramAiClient implements DiagramAi {
  async generate(request: DiagramRequest): Promise<string> {
    return requestAiDiagram({ mode: 'generate', request });
  }

  async repair(_request: DiagramRequest | null, code: string, error: string): Promise<string> {
    return requestAiDiagram({ mode: 'repair', code, error });
  }
}

let validationCounter = 0;

/**
 * Uses the real Mermaid parser, then a strict off-screen render: some code
 * passes `mermaid.parse` but still fails while rendering.
 */
export class MermaidValidator implements DiagramValidator {
  async validate(code: string): Promise<ValidationResult> {
    try {
      const { diagramType } = await parseMermaid(code);
      validationCounter += 1;
      await renderMermaid({}, code, `ai-validate-${validationCounter}`, 'strict');
      return { ok: true, diagramType };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return { ok: false, error: message.slice(0, 1_000) };
    }
  }
}
