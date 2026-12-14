import type { CloudDiagramRecord, SaveCloudDiagramInput } from '../shared/cloudContracts';

export async function fetchCloudDiagrams(): Promise<CloudDiagramRecord[]> {
  const response = await fetch('/api/diagrams');
  if (!response.ok) {
    throw new Error('Failed to load cloud diagrams');
  }
  const data = (await response.json()) as { diagrams?: CloudDiagramRecord[] };
  return data.diagrams ?? [];
}

export async function saveCloudDiagram(
  payload: SaveCloudDiagramInput
): Promise<CloudDiagramRecord> {
  const response = await fetch('/api/diagrams', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = (await response.json()) as { diagram?: CloudDiagramRecord; error?: string };
  if (!response.ok || !data.diagram) {
    throw new Error(data.error ?? 'Failed to save diagram to cloud');
  }
  return data.diagram;
}

export async function deleteCloudDiagram(slug: string): Promise<void> {
  const response = await fetch(`/api/diagrams/${encodeURIComponent(slug)}`, {
    method: 'DELETE'
  });
  if (!response.ok) {
    throw new Error('Failed to delete cloud diagram');
  }
}

export function captureCurrentSvgSnapshot(): string | undefined {
  const svg = document.querySelector<SVGSVGElement>('#diagram-container svg');
  if (!svg) return undefined;
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const viewport = clone.querySelector<SVGGElement>('.svg-pan-zoom_viewport');
  if (viewport) {
    viewport.removeAttribute('transform');
    viewport.removeAttribute('style');
  }
  return clone.outerHTML;
}
