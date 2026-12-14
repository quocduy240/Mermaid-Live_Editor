// src/domain/DiagramRequest.ts
import { InvalidDiagramRequestError } from './errors';

export const DIAGRAM_KINDS = [
  'auto',
  'flowchart',
  'mindmap',
  'sequenceDiagram',
  'timeline',
  'gantt',
  'erDiagram',
  'classDiagram',
  'stateDiagram-v2'
] as const;
export type DiagramKind = (typeof DIAGRAM_KINDS)[number];

export const DETAIL_LEVELS = ['brief', 'normal', 'detailed'] as const;
export type Detail = (typeof DETAIL_LEVELS)[number];

export type DiagramLanguage = 'vi' | 'en';
export type FlowDirection = 'TD' | 'LR';

export interface DiagramRequest {
  sourceText: string;
  kind: DiagramKind;
  direction?: FlowDirection;
  language: DiagramLanguage;
  detail: Detail;
}

export const MIN_SOURCE_LENGTH = 10;
export const MAX_SOURCE_LENGTH = 8_000;

export const MAX_NODES: Record<Detail, number> = {
  brief: 8,
  normal: 15,
  detailed: 30
};

export function createDiagramRequest(input: {
  sourceText: string;
  kind?: string;
  direction?: string;
  language?: string;
  detail?: string;
}): DiagramRequest {
  const sourceText = input.sourceText.trim();
  if (sourceText.length < MIN_SOURCE_LENGTH || sourceText.length > MAX_SOURCE_LENGTH) {
    throw new InvalidDiagramRequestError(
      `Source text must be between ${MIN_SOURCE_LENGTH} and ${MAX_SOURCE_LENGTH} characters`
    );
  }

  const kind = (input.kind ?? 'auto') as DiagramKind;
  if (!DIAGRAM_KINDS.includes(kind)) {
    throw new InvalidDiagramRequestError('Unsupported diagram type');
  }

  const detail = (input.detail ?? 'normal') as Detail;
  if (!DETAIL_LEVELS.includes(detail)) {
    throw new InvalidDiagramRequestError('Unsupported detail level');
  }

  const language = (input.language ?? 'vi') as DiagramLanguage;
  if (language !== 'vi' && language !== 'en') {
    throw new InvalidDiagramRequestError('Unsupported language');
  }

  let direction: FlowDirection | undefined;
  if (input.direction !== undefined) {
    if (input.direction !== 'TD' && input.direction !== 'LR') {
      throw new InvalidDiagramRequestError('Unsupported direction');
    }
    direction = kind === 'flowchart' ? input.direction : undefined;
  }

  return { sourceText, kind, language, detail, ...(direction ? { direction } : {}) };
}
