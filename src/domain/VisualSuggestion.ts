// src/domain/VisualSuggestion.ts
import { InfographicCode, type DiagramEngine } from './DiagramEngine';
import { DomainError, InvalidDiagramCodeError } from './errors';
import { MermaidCode } from './MermaidCode';

/**
 * AntV Infographic templates offered to the AI. Every entry was render-tested
 * with Vietnamese text; keeping the list short keeps the model accurate.
 */
export const INFOGRAPHIC_TEMPLATES = {
  steps: [
    'sequence-steps-simple',
    'sequence-steps-badge-card',
    'sequence-snake-steps-simple',
    'list-row-simple-horizontal-arrow',
    'list-column-simple-vertical-arrow'
  ],
  timeline: ['sequence-timeline-simple', 'sequence-roadmap-vertical-simple'],
  list: ['list-grid-badge-card', 'list-grid-simple', 'list-sector-simple', 'quadrant-quarter-simple-card'],
  levels: ['list-pyramid-badge-card', 'sequence-pyramid-simple', 'sequence-funnel-simple'],
  compareTwo: ['compare-binary-horizontal-simple-fold', 'compare-binary-horizontal-simple-vs'],
  swot: ['compare-swot'],
  chart: ['chart-column-simple', 'chart-pie-plain-text'],
  hierarchy: ['hierarchy-tree-lr-tech-style-capsule-item']
} as const;

export const ALLOWED_INFOGRAPHIC_TEMPLATES: ReadonlySet<string> = new Set(
  Object.values(INFOGRAPHIC_TEMPLATES).flat()
);

export interface VisualSuggestion {
  title: string;
  engine: DiagramEngine;
  code: string;
}

export const MAX_SUGGESTIONS = 3;

interface RawSuggestion {
  title?: unknown;
  engine?: unknown;
  code?: unknown;
}

function extractJson(raw: string): unknown {
  const text = raw.trim().replace(/^```(?:json)?\s*\n?/i, '').replace(/\n?```\s*$/, '');
  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(text.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

/**
 * Parses the AI's JSON answer. Invalid or unsafe items are dropped; at least
 * one usable suggestion is required.
 */
export function parseVisualSuggestions(raw: string): VisualSuggestion[] {
  const json = extractJson(raw) as { suggestions?: unknown } | null;
  const list = Array.isArray(json?.suggestions) ? (json?.suggestions as RawSuggestion[]) : [];
  const result: VisualSuggestion[] = [];

  for (const item of list) {
    if (result.length >= MAX_SUGGESTIONS) break;
    if (!item || typeof item.code !== 'string') continue;
    const title = typeof item.title === 'string' && item.title.trim() ? item.title.trim().slice(0, 80) : 'Visual';
    const engine: DiagramEngine = item.engine === 'infographic' ? 'infographic' : 'mermaid';
    try {
      const code =
        engine === 'infographic'
          ? InfographicCode.from(item.code, ALLOWED_INFOGRAPHIC_TEMPLATES).value
          : MermaidCode.from(item.code).value;
      result.push({ title, engine, code });
    } catch (error) {
      if (!(error instanceof DomainError)) throw error;
    }
  }

  if (result.length === 0) {
    throw new InvalidDiagramCodeError('AI returned no usable visuals, please try again');
  }
  return result;
}
