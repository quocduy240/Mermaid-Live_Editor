// src/infrastructure/browser/aiAdapters.ts
import { detectEngine } from '../../domain/DiagramEngine';
import type { DiagramLanguage, DiagramRequest } from '../../domain/DiagramRequest';
import type { VisualSuggestion } from '../../domain/VisualSuggestion';
import type {
  DiagramAi,
  DiagramValidator,
  ValidationResult,
  VisualSuggestionSource
} from '../../use-cases/ports';
import { requestAiDiagram, requestVisualSuggestions } from '../../utils/cloudApi';
import { parseMermaid, renderMermaid } from '../../utils/mermaidRenderer';
import { validateInfographic } from './infographic';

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

/** Picks the Mermaid or AntV validator from the code itself. */
export class EngineAwareValidator implements DiagramValidator {
  constructor(private readonly mermaid: DiagramValidator = new MermaidValidator()) {}

  async validate(code: string): Promise<ValidationResult> {
    return detectEngine(code) === 'infographic' ? validateInfographic(code) : this.mermaid.validate(code);
  }
}

/** Browser-side source for "Napkin mode": POST /api/ai/visuals. */
export class HttpVisualSuggestionSource implements VisualSuggestionSource {
  async suggest(input: { sourceText: string; language: DiagramLanguage }): Promise<VisualSuggestion[]> {
    return requestVisualSuggestions(input);
  }
}
