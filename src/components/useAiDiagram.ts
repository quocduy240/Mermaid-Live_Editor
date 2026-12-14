// src/components/useAiDiagram.ts
import { useCallback, useMemo, useState } from 'react';
import { createDiagramRequest } from '../domain/DiagramRequest';
import { DiagramGenerationFailedError, DomainError } from '../domain/errors';
import { HttpDiagramAiClient, MermaidValidator } from '../infrastructure/browser/aiAdapters';
import { GenerateDiagram, type GeneratedDiagram } from '../use-cases/ai/GenerateDiagram';
import type { ProgressEvent } from '../use-cases/ports';
import { CloudApiError } from '../utils/cloudApi';

export type AiStatus = 'idle' | 'running' | 'done' | 'failed';

export interface AiFormInput {
  sourceText: string;
  kind: string;
  direction: 'TD' | 'LR';
  language: 'vi' | 'en';
  detail: 'brief' | 'normal' | 'detailed';
}

export interface AiState {
  status: AiStatus;
  progress: ProgressEvent | null;
  result: GeneratedDiagram | null;
  error: string | null;
  /** Last (invalid) code when every attempt failed, so the user can still inspect it. */
  failedCode: string | null;
}

const initialState: AiState = { status: 'idle', progress: null, result: null, error: null, failedCode: null };

function describeError(error: unknown): { message: string; failedCode: string | null } {
  if (error instanceof DiagramGenerationFailedError) {
    return { message: `${error.message}. Last parser error: ${error.lastError}`, failedCode: error.lastCode };
  }
  if (error instanceof CloudApiError || error instanceof DomainError) {
    return { message: error.message, failedCode: null };
  }
  return { message: 'AI request failed. Please try again.', failedCode: null };
}

/** Composition root for the browser AI flow (DI by construction, no container library). */
export function useAiDiagram() {
  const generator = useMemo(() => new GenerateDiagram(new HttpDiagramAiClient(), new MermaidValidator(), 3), []);
  const [state, setState] = useState<AiState>(initialState);

  const progress = useMemo(
    () => ({ report: (event: ProgressEvent) => setState((prev) => ({ ...prev, progress: event })) }),
    []
  );

  const run = useCallback(async (task: () => Promise<GeneratedDiagram>): Promise<GeneratedDiagram | null> => {
    setState({ ...initialState, status: 'running' });
    try {
      const result = await task();
      setState({ status: 'done', progress: null, result, error: null, failedCode: null });
      return result;
    } catch (error) {
      const { message, failedCode } = describeError(error);
      setState({ status: 'failed', progress: null, result: null, error: message, failedCode });
      return null;
    }
  }, []);

  const generate = useCallback(
    async (input: AiFormInput) =>
      run(async () => {
        const request = createDiagramRequest({
          sourceText: input.sourceText,
          kind: input.kind,
          language: input.language,
          detail: input.detail,
          ...(input.kind === 'flowchart' ? { direction: input.direction } : {})
        });
        return generator.execute(request, progress);
      }),
    [generator, progress, run]
  );

  const repair = useCallback(
    async (code: string, error: string) => run(async () => generator.repair(code, error, progress)),
    [generator, progress, run]
  );

  const reset = useCallback(() => setState(initialState), []);

  return { state, generate, repair, reset };
}
