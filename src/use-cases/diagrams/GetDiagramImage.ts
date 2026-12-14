// src/use-cases/diagrams/GetDiagramImage.ts
import { BlobKeys } from '../../domain/Diagram';
import { DiagramImageNotFoundError, DiagramNotFoundError } from '../../domain/errors';
import type { BlobStore, StoredBlob } from '../ports';
import type { GetDiagram } from './GetDiagram';

export type ImageFormat = 'svg' | 'png' | 'og';

const KEY_OF: Record<ImageFormat, (slug: string) => string> = {
  svg: BlobKeys.svg,
  png: BlobKeys.png,
  og: BlobKeys.og
};

export interface DiagramImage {
  blob: StoredBlob;
  etag: string;
}

export class GetDiagramImage {
  constructor(
    private readonly getDiagram: GetDiagram,
    private readonly blobs: BlobStore
  ) {}

  async execute(input: { slug: string; format: ImageFormat }): Promise<DiagramImage> {
    let version = 1;
    let key = KEY_OF[input.format](input.slug);

    try {
      const diagram = await this.getDiagram.execute(input.slug);
      version = diagram.version;
      const storedKey =
        input.format === 'svg' ? diagram.svgKey : input.format === 'png' ? diagram.pngKey : diagram.ogKey;
      if (!storedKey) {
        throw new DiagramImageNotFoundError();
      }
      key = storedKey;
    } catch (error) {
      if (error instanceof DiagramNotFoundError) {
        throw new DiagramImageNotFoundError();
      }
      throw error;
    }

    const blob = await this.blobs.get(key);
    if (!blob) {
      throw new DiagramImageNotFoundError();
    }
    return { blob, etag: `"${input.slug}-v${version}-${input.format}"` };
  }
}
