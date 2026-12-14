// src/domain/Diagram.ts
import { ValidationError } from './errors';

export const DEFAULT_PROJECT_KEY = 'general';
export const PROJECT_KEY_PATTERN = /^[a-z0-9-]{1,32}$/;
export const KNOWN_PROJECTS = [
  'general',
  'bo3dinhduong',
  'phucthoshop',
  'nangtambanle',
  'nhantri',
  'byd',
  'video-studio'
] as const;

export function normalizeProjectKey(input?: string): string {
  const trimmed = (input ?? '').trim();
  if (!trimmed) return DEFAULT_PROJECT_KEY;
  if (!PROJECT_KEY_PATTERN.test(trimmed)) {
    throw new ValidationError('Project key must match ^[a-z0-9-]{1,32}$');
  }
  return trimmed;
}

export function normalizeTags(input?: readonly string[]): string[] {
  if (!input || input.length === 0) return [];
  const clean: string[] = [];
  for (const raw of input) {
    const tag = raw.trim();
    if (tag && !clean.includes(tag)) {
      clean.push(tag.slice(0, 32));
      if (clean.length >= 10) break;
    }
  }
  return clean;
}

export interface Diagram {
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
  svgKey?: string;
  pngKey?: string;
  /** 1200x630 social preview (Open Graph) image. */
  ogKey?: string;
  version: number;
  createdAt: number;
  updatedAt: number;
}

export interface DiagramDraft {
  title: string;
  code: string;
  config: string;
  rough: boolean;
  diagramType?: string;
  projectKey?: string;
  tags?: string[];
  svgSnapshot?: string;
  pngSnapshot?: string;
  ogSnapshot?: string;
}

export const BlobKeys = {
  svg: (slug: string): string => `snapshots/${slug}.svg`,
  png: (slug: string): string => `png/${slug}.png`,
  og: (slug: string): string => `og/${slug}.png`
};
