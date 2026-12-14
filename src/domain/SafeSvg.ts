// src/domain/SafeSvg.ts
import { InvalidSvgError } from './errors';

export const MAX_SVG_BYTES = 2_000_000;

const FORBIDDEN_ELEMENTS = ['script', 'foreignObject', 'iframe', 'object', 'embed', 'audio', 'video'];
const SAFE_DATA_URI = /^data:image\/(png|jpeg|gif|webp)[;,]/i;

function stripElements(svg: string, tag: string): string {
  const paired = new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}\\s*>`, 'gi');
  const selfClosing = new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi');
  return svg.replace(paired, '').replace(selfClosing, '');
}

function isUnsafeUrl(rawValue: string): boolean {
  // Remove whitespace/control chars that browsers ignore inside URL schemes ("java\nscript:")
  const value = rawValue.replace(/[\s\u0000-\u001f]+/g, '').toLowerCase();
  if (value.startsWith('javascript:') || value.startsWith('vbscript:')) return true;
  if (value.startsWith('data:')) return !SAFE_DATA_URI.test(value);
  return false;
}

/**
 * String-only SVG sanitizer (no DOM) so it runs identically in Workers, Node and tests.
 * Defence in depth: images are also served with a sandbox CSP.
 */
export class SafeSvg {
  private constructor(readonly value: string) {}

  static from(raw: string): SafeSvg {
    if (new TextEncoder().encode(raw).length > MAX_SVG_BYTES) {
      throw new InvalidSvgError('SVG snapshot is too large');
    }

    let svg = raw.trim().replace(/^<\?xml[^>]*\?>\s*/i, '');
    if (!/^<svg[\s>/]/i.test(svg)) {
      throw new InvalidSvgError('Snapshot is not an SVG document');
    }

    svg = svg.replace(/<!--[\s\S]*?-->/g, '');
    for (const tag of FORBIDDEN_ELEMENTS) {
      svg = stripElements(svg, tag);
    }

    // Inline event handlers: onload=, onclick=...
    svg = svg.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

    // href / xlink:href with dangerous schemes
    svg = svg.replace(
      /\s+((?:xlink:)?href)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/gi,
      (match, _attr: string, _quoted: string, dq?: string, sq?: string, bare?: string) => {
        const url = dq ?? sq ?? bare ?? '';
        return isUnsafeUrl(url) ? '' : match;
      }
    );

    if (!/^<svg[\s>/]/i.test(svg.trim())) {
      throw new InvalidSvgError('Snapshot is not an SVG document');
    }
    return new SafeSvg(svg.trim());
  }
}
