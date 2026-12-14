import dayjs from 'dayjs';
import { toBase64 } from 'js-base64';
import type { ImageSize } from '../types/diagram';

const getFileName = (extension: string) =>
  `mermaid-diagram-${dayjs().format('YYYY-MM-DD-HHmmss')}.${extension}`;

export function triggerDownload(filename: string, url: string): void {
  const anchor = document.createElement('a');
  anchor.setAttribute('href', url);
  anchor.setAttribute('download', filename);
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

const fixForeignObjectClipping = (svg: Element) => {
  const foreignObjects = svg.querySelectorAll('foreignObject');
  foreignObjects.forEach((foreignObj) => {
    const currentHeight = parseFloat(foreignObj.getAttribute('height') || '0');
    if (currentHeight <= 0) return;
    const currentY = parseFloat(foreignObj.getAttribute('y') || '0');
    const newHeight = currentHeight * 1.4;
    const heightDiff = newHeight - currentHeight;
    foreignObj.setAttribute('height', newHeight.toString());
    foreignObj.setAttribute('y', (currentY - heightDiff / 2).toString());
  });
};

const getExportSvgElement = (containerId = 'diagram-container'): SVGSVGElement | null => {
  const rawSvg = document.querySelector<SVGSVGElement>(`#${containerId} svg`);
  if (!rawSvg) return null;
  const clone = rawSvg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');

  // Remove svg-pan-zoom inline viewport transform for clean full-bounds export
  const viewport = clone.querySelector<SVGGElement>('.svg-pan-zoom_viewport');
  if (viewport) {
    viewport.removeAttribute('transform');
    viewport.removeAttribute('style');
  }
  return clone;
};

export function getBase64SVG(
  svg?: SVGSVGElement | null,
  width?: number,
  height?: number,
  isRough = false
): string {
  const target = svg ? (svg.cloneNode(true) as SVGSVGElement) : getExportSvgElement();
  if (!target) {
    throw new Error('Diagram SVG not found');
  }

  if (width) target.setAttribute('width', `${width}px`);
  if (height) target.setAttribute('height', `${height}px`);
  if (isRough) {
    fixForeignObjectClipping(target);
  }

  const bg = window.getComputedStyle(document.body).backgroundColor || '#ffffff';
  target.style.backgroundColor = bg;

  const svgString = target.outerHTML
    .replaceAll('<br>', '<br/>')
    .replaceAll(/<img([^>]*)>/g, (_m, attrs: string) => `<img ${attrs} />`);

  return toBase64(`<?xml version="1.0" encoding="UTF-8"?>${svgString}`);
}

export function downloadSVG(isRough = false): void {
  const base64 = getBase64SVG(undefined, undefined, undefined, isRough);
  triggerDownload(getFileName('svg'), `data:image/svg+xml;base64,${base64}`);
}

export function downloadMMD(code: string): void {
  triggerDownload(
    getFileName('mmd'),
    `data:text/plain;charset=utf-8,${encodeURIComponent(code)}`
  );
}

async function renderSvgToCanvas(
  { mode, size }: ImageSize,
  isRough: boolean
): Promise<HTMLCanvasElement> {
  const svg = getExportSvgElement();
  if (!svg) {
    throw new Error('Diagram SVG not found');
  }

  const viewBox = svg.viewBox?.baseVal;
  const box = document.querySelector<SVGSVGElement>('#diagram-container svg')?.getBoundingClientRect();
  const contentWidth = viewBox && viewBox.width > 0 ? viewBox.width : box?.width || 800;
  const contentHeight = viewBox && viewBox.height > 0 ? viewBox.height : box?.height || 600;

  const canvas = document.createElement('canvas');
  if (mode === 'width') {
    const ratio = contentHeight / contentWidth;
    canvas.width = Math.max(10, size);
    canvas.height = Math.max(10, Math.round(size * ratio));
  } else if (mode === 'height') {
    const ratio = contentWidth / contentHeight;
    canvas.width = Math.max(10, Math.round(size * ratio));
    canvas.height = Math.max(10, size);
  } else {
    const multiplier = 2;
    canvas.width = Math.round(contentWidth * multiplier);
    canvas.height = Math.round(contentHeight * multiplier);
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context');
  }

  ctx.fillStyle = window.getComputedStyle(document.body).backgroundColor || '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const svgDataUrl = `data:image/svg+xml;base64,${getBase64SVG(svg, canvas.width, canvas.height, isRough)}`;

  await new Promise<void>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve();
    };
    img.onerror = () => reject(new Error('Failed to rasterize SVG into image'));
    img.src = svgDataUrl;
  });

  return canvas;
}

export async function downloadPNG(imageSize: ImageSize, isRough = false): Promise<void> {
  const canvas = await renderSvgToCanvas(imageSize, isRough);
  triggerDownload(getFileName('png'), canvas.toDataURL('image/png'));
}

export async function copyPNGToClipboard(imageSize: ImageSize, isRough = false): Promise<void> {
  const canvas = await renderSvgToCanvas(imageSize, isRough);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) {
    throw new Error('Could not create PNG blob');
  }
  await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
}

export function isClipboardImageAvailable(): boolean {
  return typeof window !== 'undefined' && 'ClipboardItem' in window && Boolean(navigator.clipboard?.write);
}

export function buildMermaidInkUrls(serializedState: string, editUrl: string) {
  const png = `https://mermaid.ink/img/${serializedState}`;
  const svg = `https://mermaid.ink/svg/${serializedState}`;
  const mdCode = `[![](${png})](${editUrl})`;
  return { png, svg, mdCode };
}

export function buildMarkdownCodeBlock(code: string): string {
  return `\`\`\`mermaid\n${code.trim()}\n\`\`\``;
}
