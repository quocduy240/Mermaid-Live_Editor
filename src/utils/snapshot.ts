// src/utils/snapshot.ts
import type { MermaidConfig } from 'mermaid';
import { detectEngine } from '../domain/DiagramEngine';
import { infographicToPngBase64 } from '../infrastructure/browser/infographic';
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

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;
const BRAND = '#E0004D';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load snapshot image'));
    img.src = src;
  });
}

function wrapTitle(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth || !line) {
      line = next;
    } else {
      lines.push(line);
      line = word;
      if (lines.length === maxLines) break;
    }
  }
  if (lines.length < maxLines && line) lines.push(line);
  if (lines.length === maxLines && words.join(' ') !== lines.join(' ')) {
    let last = lines[maxLines - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
    lines[maxLines - 1] = `${last}…`;
  }
  return lines;
}

/**
 * 1200x630 Open Graph card: brand bar, title, the diagram fitted below and the
 * site name. Used by Facebook/Zalo/X previews of /s/<slug> and by articles.
 */
export async function composeOgPngBase64(diagramPngBase64: string, title: string, site = window.location.host): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = OG_WIDTH;
  canvas.height = OG_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize 2D canvas context');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, OG_WIDTH, OG_HEIGHT);
  ctx.fillStyle = BRAND;
  ctx.fillRect(0, 0, 14, OG_HEIGHT);

  const font = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
  ctx.fillStyle = '#0f172a';
  ctx.font = `700 44px ${font}`;
  ctx.textBaseline = 'top';
  const lines = wrapTitle(ctx, title.trim() || 'Diagram', OG_WIDTH - 120, 2);
  lines.forEach((l, i) => ctx.fillText(l, 60, 40 + i * 54));

  const top = 40 + lines.length * 54 + 24;
  const bottom = OG_HEIGHT - 64;
  const box = { x: 60, y: top, w: OG_WIDTH - 120, h: bottom - top };
  const img = await loadImage(`data:image/png;base64,${diagramPngBase64}`);
  const scale = Math.min(box.w / img.width, box.h / img.height, 1.5);
  const w = img.width * scale;
  const h = img.height * scale;
  ctx.drawImage(img, box.x + (box.w - w) / 2, box.y + (box.h - h) / 2, w, h);

  ctx.fillStyle = '#64748b';
  ctx.font = `500 22px ${font}`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'right';
  ctx.fillText(site, OG_WIDTH - 60, OG_HEIGHT - 28);

  return canvas.toDataURL('image/png').replace(/^data:image\/png;base64,/, '');
}

export interface CloudSnapshots {
  svgSnapshot?: string;
  pngSnapshot?: string;
  ogSnapshot?: string;
}

/**
 * Snapshots for cloud save/update. Mermaid → SVG (text labels) + PNG + OG.
 * Infographic → PNG + OG only: AntV draws text with <foreignObject>, which
 * the server-side SVG sanitizer removes on purpose. Failures degrade gracefully.
 */
export async function buildCloudSnapshots(
  code: string,
  configText: string,
  rough: boolean,
  title = ''
): Promise<CloudSnapshots> {
  const result: CloudSnapshots = {};
  try {
    if (detectEngine(code) === 'infographic') {
      result.pngSnapshot = await infographicToPngBase64(code);
    } else {
      result.svgSnapshot = await renderSnapshotSvg(code, configText, rough);
      result.pngSnapshot = await svgToPngBase64(result.svgSnapshot);
    }
  } catch {
    return result;
  }
  try {
    result.ogSnapshot = await composeOgPngBase64(result.pngSnapshot, title);
  } catch {
    // OG image is optional
  }
  return result;
}
