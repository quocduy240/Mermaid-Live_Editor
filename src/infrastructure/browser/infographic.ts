// src/infrastructure/browser/infographic.ts
import { infographicTemplateOf } from '../../domain/DiagramEngine';
import type { ValidationResult } from '../../use-cases/ports';

type AntV = typeof import('@antv/infographic');

let antvPromise: Promise<AntV> | null = null;

/**
 * System fonts instead of AntV's default web font (Alibaba PuHuiTi from a CDN):
 * full Vietnamese diacritics, no external request, identical in PNG exports.
 * A `theme` block in the syntax can still override it.
 */
export const INFOGRAPHIC_FONT_STACK =
  'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif';

/** AntV Infographic is large: load it only when an infographic is actually used. */
export function loadAntV(): Promise<AntV> {
  antvPromise ??= import('@antv/infographic').then((mod) => {
    mod.setDefaultFont(INFOGRAPHIC_FONT_STACK);
    return mod;
  });
  return antvPromise;
}

interface AntvSyntaxError {
  line?: number;
  message?: string;
}

function describeErrors(payload: unknown): string[] {
  const list = Array.isArray(payload) ? payload : [payload];
  return list.map((item) => {
    if (item instanceof Error) return item.message;
    const err = item as AntvSyntaxError;
    if (err && typeof err.message === 'string') {
      return err.line ? `Line ${err.line}: ${err.message}` : err.message;
    }
    return String(item);
  });
}

export interface InfographicIssue {
  message: string;
  line: number;
}

/** Syntax + template check without rendering. */
export async function checkInfographic(code: string): Promise<InfographicIssue | null> {
  const template = infographicTemplateOf(code);
  if (!template) {
    return { message: 'The first line must be "infographic <template-name>"', line: 1 };
  }
  const { getTemplates, parseSyntax } = await loadAntV();
  if (!getTemplates().includes(template)) {
    const lineIndex = code.split('\n').findIndex((l) => l.trim().startsWith('infographic'));
    return { message: `Unknown infographic template "${template}"`, line: lineIndex + 1 };
  }
  const { errors } = parseSyntax(code);
  if (errors.length > 0) {
    const first = errors[0];
    return { message: describeErrors(errors).join('\n'), line: Math.max(1, first.line ?? 1) };
  }
  return null;
}

export async function validateInfographic(code: string): Promise<ValidationResult> {
  const issue = await checkInfographic(code);
  return issue ? { ok: false, error: issue.message } : { ok: true, diagramType: 'infographic' };
}

export interface RenderedInfographic {
  svg: SVGSVGElement;
  destroy: () => void;
  toPngDataUrl: () => Promise<string>;
}

/** Renders into `container` and resolves once remote resources (fonts/icons) settled or after a timeout. */
export async function renderInfographic(
  container: HTMLElement,
  code: string,
  waitForResourcesMs = 1500
): Promise<RenderedInfographic> {
  const { Infographic } = await loadAntV();
  const errors: string[] = [];
  const instance = new Infographic({ container, width: '100%', height: '100%' });
  const loaded = new Promise<void>((resolve) => {
    instance.on('loaded', () => resolve());
    setTimeout(resolve, waitForResourcesMs);
  });
  instance.on('error', (payload: unknown) => errors.push(...describeErrors(payload)));
  instance.render(code);

  if (errors.length > 0) {
    instance.destroy();
    throw new Error(errors.join('\n'));
  }
  const svg = container.querySelector<SVGSVGElement>('svg');
  if (!svg) {
    instance.destroy();
    throw new Error('Infographic rendering produced no SVG');
  }
  await loaded;
  return {
    svg,
    destroy: () => instance.destroy(),
    toPngDataUrl: () => instance.toDataURL({ type: 'png', dpr: 2 })
  };
}

/** Off-screen render → PNG (base64 without the data: prefix). */
export async function infographicToPngBase64(code: string): Promise<string> {
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;left:-20000px;top:0;width:1200px;height:800px;pointer-events:none;';
  document.body.appendChild(host);
  try {
    const rendered = await renderInfographic(host, code);
    try {
      const dataUrl = await rendered.toPngDataUrl();
      return dataUrl.replace(/^data:image\/png;base64,/, '');
    } finally {
      rendered.destroy();
    }
  } finally {
    host.remove();
  }
}
