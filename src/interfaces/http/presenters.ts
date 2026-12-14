// src/interfaces/http/presenters.ts
import type { Diagram } from '../../domain/Diagram';
import type { CloudDiagramRecord } from '../../shared/cloudContracts';
import { serializeState } from '../../utils/serde';

/** Keeps the JSON shape the frontend already consumes (r2SvgKey etc.). */
export function toRecord(diagram: Diagram): CloudDiagramRecord {
  return {
    id: diagram.id,
    slug: diagram.slug,
    title: diagram.title,
    code: diagram.code,
    config: diagram.config,
    rough: diagram.rough,
    ...(diagram.diagramType ? { diagramType: diagram.diagramType } : {}),
    projectKey: diagram.projectKey,
    tags: diagram.tags,
    ...(diagram.deletedAt !== undefined ? { deletedAt: diagram.deletedAt } : {}),
    ...(diagram.svgKey ? { r2SvgKey: diagram.svgKey } : {}),
    ...(diagram.pngKey ? { r2PngKey: diagram.pngKey } : {}),
    ...(diagram.ogKey ? { r2OgKey: diagram.ogKey } : {}),
    version: diagram.version,
    createdAt: diagram.createdAt,
    updatedAt: diagram.updatedAt
  };
}

export function toEditorHash(diagram: Diagram): string {
  return serializeState({
    code: diagram.code,
    mermaid: diagram.config,
    rough: diagram.rough,
    grid: true,
    panZoom: true
  });
}
