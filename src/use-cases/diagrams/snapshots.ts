// src/use-cases/diagrams/snapshots.ts
import { BlobKeys, type DiagramDraft } from '../../domain/Diagram';
import { PngImage } from '../../domain/PngImage';
import { SafeSvg } from '../../domain/SafeSvg';
import type { BlobStore } from '../ports';

export interface PreparedSnapshots {
  svg?: SafeSvg;
  png?: PngImage;
}

/** Validates every snapshot first so nothing is written when one of them is invalid. */
export function prepareSnapshots(draft: Pick<DiagramDraft, 'svgSnapshot' | 'pngSnapshot'>): PreparedSnapshots {
  return {
    ...(draft.svgSnapshot ? { svg: SafeSvg.from(draft.svgSnapshot) } : {}),
    ...(draft.pngSnapshot ? { png: PngImage.fromBase64(draft.pngSnapshot) } : {})
  };
}

export async function writeSnapshots(
  blobs: BlobStore,
  slug: string,
  prepared: PreparedSnapshots
): Promise<{ svgKey?: string; pngKey?: string }> {
  const keys: { svgKey?: string; pngKey?: string } = {};
  if (prepared.svg) {
    keys.svgKey = BlobKeys.svg(slug);
    await blobs.put(keys.svgKey, prepared.svg.value, 'image/svg+xml; charset=utf-8');
  }
  if (prepared.png) {
    keys.pngKey = BlobKeys.png(slug);
    await blobs.put(keys.pngKey, prepared.png.bytes, 'image/png');
  }
  return keys;
}
