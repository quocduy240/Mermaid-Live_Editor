// src/use-cases/diagrams/snapshots.ts
import { BlobKeys, type DiagramDraft } from '../../domain/Diagram';
import { PngImage } from '../../domain/PngImage';
import { SafeSvg } from '../../domain/SafeSvg';
import type { BlobStore } from '../ports';

export interface PreparedSnapshots {
  svg?: SafeSvg;
  png?: PngImage;
  og?: PngImage;
}

export interface SnapshotKeys {
  svgKey?: string;
  pngKey?: string;
  ogKey?: string;
}

/** Validates every snapshot first so nothing is written when one of them is invalid. */
export function prepareSnapshots(
  draft: Pick<DiagramDraft, 'svgSnapshot' | 'pngSnapshot' | 'ogSnapshot'>
): PreparedSnapshots {
  return {
    ...(draft.svgSnapshot ? { svg: SafeSvg.from(draft.svgSnapshot) } : {}),
    ...(draft.pngSnapshot ? { png: PngImage.fromBase64(draft.pngSnapshot) } : {}),
    ...(draft.ogSnapshot ? { og: PngImage.fromBase64(draft.ogSnapshot) } : {})
  };
}

export async function writeSnapshots(
  blobs: BlobStore,
  slug: string,
  prepared: PreparedSnapshots
): Promise<SnapshotKeys> {
  const keys: SnapshotKeys = {};
  if (prepared.svg) {
    keys.svgKey = BlobKeys.svg(slug);
    await blobs.put(keys.svgKey, prepared.svg.value, 'image/svg+xml; charset=utf-8');
  }
  if (prepared.png) {
    keys.pngKey = BlobKeys.png(slug);
    await blobs.put(keys.pngKey, prepared.png.bytes, 'image/png');
  }
  if (prepared.og) {
    keys.ogKey = BlobKeys.og(slug);
    await blobs.put(keys.ogKey, prepared.og.bytes, 'image/png');
  }
  return keys;
}
