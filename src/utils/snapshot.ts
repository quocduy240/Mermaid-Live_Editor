// src/utils/snapshot.ts
import type { MermaidConfig } from 'mermaid';
import { renderAndPlaceDiagram } from './mermaidRenderer';

export const SNAPSHOT_PNG_WIDTH = 1600;
/** Narrow diagrams are upscaled at most this much (crisp on retina, not gigantic). */
const MAX_SCALE = 2.5;
const SNAPSHOT_PADDING = 32;
const MAX_PNG_HEIGHT = 12_000;

let snapshotCounter = 0;

function viewBoxSize(svg: SVGSVGElement): { width: number; height: number } {
  const vb = svg.viewBox?.baseVal;
  if (vb && vb.width > 0 && vb.height > 0) {
    return { width: vb.width, height: vb.height };
  }
  const width = parseFloat(svg.getAttribute('width') ?? '') || 800;
  const height = parseFloat(svg.getAttribute('height') ?? '') || 600;
  return { width, height };
}

/**
 * Renders the diagram off-screen with plain SVG text labels (no <foreignObject>),
 * so the stored snapshot survives server-side sanitising and renders anywhere.
 */
export async function renderSnapshotSvg(code: string, configText: string, rough: boolean): Promise<string> {
  let userConfig: MermaidConfig = {};
  try {
    userConfig = JSON.parse(configText || '{}') as MermaidConfig;
  } catch {
    userConfig = {};
  }
  const config = {
    ...userConfig,
    htmlLabels: false,
    flowchart: { ...(userConfig.flowchart ?? {}), htmlLabels: false }
  } as MermaidConfig;

  snapshotCounter += 1;
  const host = document.createElement('div');
  host.id = `snapshot-host-${snapshotCounter}`;
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;left:-20000px;top:0;width:1400px;height:1000px;visibility:hidden;pointer-events:none;';
  document.body.appendChild(host);

  try {
    await renderAndPlaceDiagram({
      code,
      config,
      container: host as HTMLDivElement,
      rough,
      viewId: `snapshot-svg-${snapshotCounter}`,
      securityLevel: 'strict'
    });
    const svg = host.querySelector<SVGSVGElement>('svg');
    if (!svg) {
      throw new Error('Snapshot SVG not found');
    }
    const { width, height } = viewBoxSize(svg);
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(Math.round(width)));
    clone.setAttribute('height', String(Math.round(height)));
    if (!clone.getAttribute('viewBox')) {
      clone.setAttribute('viewBox', `0 0 ${width} ${height}`);
    }
    clone.style.removeProperty('max-width');
    return clone.outerHTML;
  } finally {
    host.remove();
  }
}

/** Rasterises an SVG string to a base64 PNG (no data: prefix), white background, max `targetWidth` wide. */
export async function svgToPngBase64(
  svgText: string,
  targetWidth = SNAPSHOT_PNG_WIDTH,
  background = '#ffffff'
): Promise<string> {
  const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
  const root = doc.documentElement as unknown as SVGSVGElement;
  const viewBox = (root.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number);
  const srcWidth = viewBox[2] > 0 ? viewBox[2] : parseFloat(root.getAttribute('width') ?? '') || 800;
  const srcHeight = viewBox[3] > 0 ? viewBox[3] : parseFloat(root.getAttribute('height') ?? '') || 600;

  const scale = Math.min((targetWidth - SNAPSHOT_PADDING * 2) / srcWidth, MAX_SCALE);
  const innerWidth = Math.round(srcWidth * scale);
  const drawHeight = Math.min(Math.round(srcHeight * scale), MAX_PNG_HEIGHT);

  const canvas = document.createElement('canvas');
  canvas.width = innerWidth + SNAPSHOT_PADDING * 2;
  canvas.height = drawHeight + SNAPSHOT_PADDING * 2;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context');
  }
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  root.setAttribute('width', String(innerWidth));
  root.setAttribute('height', String(drawHeight));
  const serialized = new XMLSerializer().serializeToString(root);
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(serialized)}`;

  await new Promise<void>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, SNAPSHOT_PADDING, SNAPSHOT_PADDING, innerWidth, drawHeight);
      resolve();
    };
    img.onerror = () => reject(new Error('Failed to rasterize SVG snapshot'));
    img.src = url;
  });

  return canvas.toDataURL('image/png').replace(/^data:image\/png;base64,/, '');
}

/** SVG + PNG snapshots for cloud save/update. Failures degrade to "no snapshot". */
export async function buildCloudSnapshots(
  code: string,
  configText: string,
  rough: boolean
): Promise<{ svgSnapshot?: string; pngSnapshot?: string }> {
  try {
    const svgSnapshot = await renderSnapshotSvg(code, configText, rough);
    try {
      const pngSnapshot = await svgToPngBase64(svgSnapshot);
      return { svgSnapshot, pngSnapshot };
    } catch {
      return { svgSnapshot };
    }
  } catch {
    return {};
  }
}
