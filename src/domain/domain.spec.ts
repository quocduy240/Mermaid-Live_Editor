// src/domain/domain.spec.ts
import { describe, expect, it } from '@jest/globals';
import { createDiagramRequest } from './DiagramRequest';
import {
  InvalidDiagramCodeError,
  InvalidDiagramRequestError,
  InvalidImageError,
  InvalidSlugError,
  InvalidSvgError,
  UnsafeDiagramCodeError
} from './errors';
import { MermaidCode } from './MermaidCode';
import { MAX_PNG_BYTES, PngImage } from './PngImage';
import { SafeSvg } from './SafeSvg';
import { Slug } from './Slug';

describe('SafeSvg', () => {
  it('removes script elements and inline event handlers but keeps shapes', () => {
    const svg = SafeSvg.from(
      '<svg onload="alert(1)"><script>alert(2)</script><rect width="10" height="10" /></svg>'
    ).value;
    expect(svg).not.toContain('<script');
    expect(svg).not.toContain('onload');
    expect(svg).toContain('<rect width="10" height="10" />');
  });

  it('removes javascript: and data:text/html links, including obfuscated schemes', () => {
    const svg = SafeSvg.from(
      '<svg><a href="javascript:alert(1)"><text>x</text></a><a xlink:href="java\nscript:alert(1)">y</a>' +
        '<use href="data:text/html;base64,PHNjcmlwdD4="/></svg>'
    ).value;
    expect(svg).not.toMatch(/javascript/i);
    expect(svg).not.toMatch(/java\s*script/i);
    expect(svg).not.toContain('data:text/html');
    expect(svg).toContain('<text>x</text>');
  });

  it('keeps embedded raster images', () => {
    const svg = SafeSvg.from('<svg><image href="data:image/png;base64,AAAA" /></svg>').value;
    expect(svg).toContain('data:image/png;base64,AAAA');
  });

  it('strips foreignObject, iframe and embed elements', () => {
    const svg = SafeSvg.from(
      '<svg><foreignObject><div>html</div></foreignObject><iframe src="x"></iframe><embed src="y"/><g/></svg>'
    ).value;
    expect(svg).not.toMatch(/foreignObject|iframe|embed/i);
    expect(svg).toContain('<g/>');
  });

  it('accepts an XML prolog and rejects non-SVG documents', () => {
    expect(SafeSvg.from('<?xml version="1.0"?>\n<svg></svg>').value).toBe('<svg></svg>');
    expect(() => SafeSvg.from('<html><body>bad</body></html>')).toThrow(InvalidSvgError);
  });
});

describe('PngImage', () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);

  it('accepts a PNG with or without the data: prefix', () => {
    expect(PngImage.fromBase64(png.toString('base64')).bytes.length).toBe(10);
    expect(PngImage.fromBase64(`data:image/png;base64,${png.toString('base64')}`).bytes[0]).toBe(0x89);
  });

  it('rejects other formats and invalid base64', () => {
    expect(() => PngImage.fromBase64(Buffer.from('GIF89a....').toString('base64'))).toThrow(InvalidImageError);
    expect(() => PngImage.fromBase64('not base64 !!')).toThrow(InvalidImageError);
  });

  it('rejects images over the size limit', () => {
    expect(() => PngImage.fromBytes(new Uint8Array(MAX_PNG_BYTES + 1))).toThrow(InvalidImageError);
  });
});

describe('MermaidCode', () => {
  it('strips markdown fences and whitespace', () => {
    expect(MermaidCode.from('```mermaid\nflowchart TD\n  A-->B\n```\n').value).toBe('flowchart TD\n  A-->B');
    expect(MermaidCode.from('  mindmap\n  root  ').value).toBe('mindmap\n  root');
  });

  it('rejects click callbacks, scripts, javascript: URLs and securityLevel overrides', () => {
    expect(() => MermaidCode.from('flowchart TD\nA-->B\nclick A callback')).toThrow(UnsafeDiagramCodeError);
    expect(() => MermaidCode.from('flowchart TD\nA["<script>x</script>"]')).toThrow(UnsafeDiagramCodeError);
    expect(() => MermaidCode.from('flowchart TD\nA["javascript:alert(1)"]')).toThrow(UnsafeDiagramCodeError);
    expect(() => MermaidCode.from("%%{init: {'securityLevel': 'loose'}}%%\nflowchart TD\nA-->B")).toThrow(
      UnsafeDiagramCodeError
    );
  });

  it('allows a normal init directive', () => {
    expect(MermaidCode.from("%%{init: {'theme': 'forest'}}%%\nflowchart TD\nA-->B").value).toContain('forest');
  });

  it('rejects empty code', () => {
    expect(() => MermaidCode.from('```\n```')).toThrow(InvalidDiagramCodeError);
  });
});

describe('Slug', () => {
  it('builds ASCII slugs from Vietnamese titles, max 24 chars before the suffix', () => {
    const slug = Slug.fromTitle('Quy trình nấu gạo lứt (Đặc biệt)', 'x1y2z3');
    expect(slug).toBe('quy-trinh-nau-gao-lut-da-x1y2z3');
    expect(Slug.isValid(slug)).toBe(true);
  });

  it('falls back to "diagram" and validates input', () => {
    expect(Slug.fromTitle('!!!', 'abc123')).toBe('diagram-abc123');
    expect(() => Slug.assertValid('../etc/passwd')).toThrow(InvalidSlugError);
  });
});

describe('createDiagramRequest', () => {
  it('applies defaults and drops direction for non-flowcharts', () => {
    const request = createDiagramRequest({ sourceText: 'Một đoạn văn đủ dài', kind: 'mindmap', direction: 'LR' });
    expect(request).toEqual({ sourceText: 'Một đoạn văn đủ dài', kind: 'mindmap', language: 'vi', detail: 'normal' });
  });

  it('rejects too short text and unknown kinds', () => {
    expect(() => createDiagramRequest({ sourceText: 'ngắn' })).toThrow(InvalidDiagramRequestError);
    expect(() => createDiagramRequest({ sourceText: 'đủ dài để hợp lệ', kind: 'pie3d' })).toThrow(
      InvalidDiagramRequestError
    );
  });
});
