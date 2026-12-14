// src/domain/Diagram.ts
export interface Diagram {
  id: string;
  slug: string;
  title: string;
  code: string;
  config: string;
  rough: boolean;
  diagramType?: string;
  svgKey?: string;
  pngKey?: string;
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
  svgSnapshot?: string;
  pngSnapshot?: string;
}

export const BlobKeys = {
  svg: (slug: string): string => `snapshots/${slug}.svg`,
  png: (slug: string): string => `png/${slug}.png`
};
