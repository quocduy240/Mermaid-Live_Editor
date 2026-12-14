import { z } from 'zod';

export const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{2,47}$/;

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
  svgSnapshot: z.string().max(2_000_000).optional()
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
  r2SvgKey?: string;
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
}

export function sanitizeSlug(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  const suffix = Math.random().toString(36).slice(2, 8);
  return `${base || 'diagram'}-${suffix}`;
}

export function sanitizeSvgForStorage(rawSvg: string): string | null {
  const trimmed = rawSvg.trim();
  if (!trimmed.startsWith('<svg') && !trimmed.startsWith('<?xml')) {
    return null;
  }
  // Strip executable script tags and inline event handlers before storing in R2
  return trimmed
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
}
