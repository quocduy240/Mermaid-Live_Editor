import { z } from 'zod';
import { KNOWN_PROJECTS, PROJECT_KEY_PATTERN } from '../domain/Diagram';
import { InvalidSvgError } from '../domain/errors';
import { SafeSvg } from '../domain/SafeSvg';
import { SLUG_PATTERN, Slug } from '../domain/Slug';

export const SLUG_REGEX = SLUG_PATTERN;
export const PROJECT_KEY_REGEX = PROJECT_KEY_PATTERN;
export const PROJECT_OPTIONS = KNOWN_PROJECTS;

export const SaveCloudDiagramSchema = z.object({
  title: z.string().trim().min(1, 'Diagram title is required').max(120),
  code: z.string().min(1, 'Diagram code cannot be empty').max(200_000),
  config: z
    .string()
    .max(50_000)
    .refine((val) => {
      try {
        JSON.parse(val || '{}');
        return true;
      } catch {
        return false;
      }
    }, 'Config must be valid JSON'),
  rough: z.boolean().default(false),
  diagramType: z.string().trim().max(64).optional(),
  projectKey: z
    .string()
    .trim()
    .regex(PROJECT_KEY_PATTERN, 'Invalid project key')
    .default('general'),
  tags: z.array(z.string().trim().min(1).max(32)).max(10).default([]),
  svgSnapshot: z.string().max(2_000_000).optional(),
  /** Base64 PNG (no data: prefix), max 5 MB once decoded. */
  pngSnapshot: z.string().max(7_000_000).optional(),
  /** Base64 1200x630 PNG for Open Graph previews. */
  ogSnapshot: z.string().max(7_000_000).optional()
});

export type SaveCloudDiagramInput = z.infer<typeof SaveCloudDiagramSchema>;

export interface CloudDiagramRecord {
  id: string;
  slug: string;
  title: string;
  code: string;
  config: string;
  rough: boolean;
  diagramType?: string;
  projectKey: string;
  tags: string[];
  deletedAt?: number;
  r2SvgKey?: string;
  r2PngKey?: string;
  r2OgKey?: string;
  version: number;
  createdAt: number;
  updatedAt: number;
}

export interface CloudHealthResponse {
  ok: boolean;
  runtime: 'cloudflare-workers' | 'local-dev';
  bindings: {
    d1: boolean;
    kv: boolean;
    r2: boolean;
  };
  ai?: boolean;
  schemaOk?: boolean;
}

export function sanitizeSlug(input: string): string {
  return Slug.fromTitle(input, Math.random().toString(36).slice(2, 8));
}

/** @deprecated use `SafeSvg.from` from the domain layer. Kept for backwards compatibility. */
export function sanitizeSvgForStorage(rawSvg: string): string | null {
  try {
    return SafeSvg.from(rawSvg).value;
  } catch (error) {
    if (error instanceof InvalidSvgError) return null;
    throw error;
  }
}

export interface ApiErrorBody {
  error: { code: string; message: string };
}

export const AiDiagramRequestSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('generate'),
    request: z.object({
      sourceText: z.string(),
      kind: z.string().optional(),
      direction: z.string().optional(),
      language: z.string().optional(),
      detail: z.string().optional()
    })
  }),
  z.object({
    mode: z.literal('repair'),
    code: z.string().max(20_000),
    error: z.string().max(5_000)
  })
]);

export type AiDiagramRequestBody = z.infer<typeof AiDiagramRequestSchema>;

export const AiVisualsRequestSchema = z.object({
  sourceText: z.string(),
  language: z.string().optional()
});

export type AiVisualsRequestBody = z.infer<typeof AiVisualsRequestSchema>;

export interface VisualSuggestionDto {
  title: string;
  engine: 'mermaid' | 'infographic';
  code: string;
}
