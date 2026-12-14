// src/components/useVisualSuggestions.ts
import { useCallback, useMemo, useState } from 'react';
import type { DiagramLanguage } from '../domain/DiagramRequest';
import { DomainError } from '../domain/errors';
import {
  EngineAwareValidator,
  HttpDiagramAiClient,
  HttpVisualSuggestionSource,
  MermaidValidator
} from '../infrastructure/browser/aiAdapters';
import { GenerateDiagram } from '../use-cases/ai/GenerateDiagram';
import { PrepareVisualSuggestions, type PreparedVisual } from '../use-cases/ai/PrepareVisualSuggestions';
import { CloudApiError } from '../utils/cloudApi';

export interface VisualSuggestionsState {
  status: 'idle' | 'running' | 'done' | 'failed';
  items: PreparedVisual[];
  error: string | null;
}

const initial: VisualSuggestionsState = { status: 'idle', items: [], error: null };

/** Composition root for "Napkin mode" in the browser. */
export function useVisualSuggestions() {
  const prepare = useMemo(
    () =>
      new PrepareVisualSuggestions(
        new HttpVisualSuggestionSource(),
        new EngineAwareValidator(),
        new GenerateDiagram(new HttpDiagramAiClient(), new MermaidValidator(), 2)
      ),
    []
  );
  const [state, setState] = useState<VisualSuggestionsState>(initial);

  const suggest = useCallback(
    async (sourceText: string, language: DiagramLanguage) => {
      setState({ status: 'running', items: [], error: null });
      try {
        const items = await prepare.execute({ sourceText, language });
        if (items.length === 0) {
          setState({ status: 'failed', items: [], error: 'No suggestion could be rendered. Please try again.' });
          return;
        }
        setState({ status: 'done', items, error: null });
      } catch (error) {
        const message =
          error instanceof CloudApiError || error instanceof DomainError
            ? error.message
            : 'AI request failed. Please try again.';
        setState({ status: 'failed', items: [], error: message });
      }
    },
    [prepare]
  );

  const reset = useCallback(() => setState(initial), []);

  return { state, suggest, reset };
}
