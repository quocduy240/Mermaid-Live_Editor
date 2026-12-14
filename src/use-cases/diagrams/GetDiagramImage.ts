// src/use-cases/diagrams/GetDiagramImage.ts
import { BlobKeys } from '../../domain/Diagram';
import { DiagramImageNotFoundError, DiagramNotFoundError } from '../../domain/errors';
import type { BlobStore, StoredBlob } from '../ports';
import type { GetDiagram } from './GetDiagram';

export type ImageFormat = 'svg' | 'png';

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
    let key = input.format === 'svg' ? BlobKeys.svg(input.slug) : BlobKeys.png(input.slug);

    try {
      const diagram = await this.getDiagram.execute(input.slug);
      version = diagram.version;
      const storedKey = input.format === 'svg' ? diagram.svgKey : diagram.pngKey;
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
