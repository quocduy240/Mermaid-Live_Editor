// src/domain/MermaidCode.ts
import { InvalidDiagramCodeError, UnsafeDiagramCodeError } from './errors';

export const MAX_DIAGRAM_CODE_LENGTH = 20_000;

const UNSAFE_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /^\s*click\s/im, reason: 'click callbacks are not allowed' },
  { pattern: /<\s*script/i, reason: 'script tags are not allowed' },
  { pattern: /javascript\s*:/i, reason: 'javascript: URLs are not allowed' },
  { pattern: /%%\{[\s\S]*?securityLevel[\s\S]*?\}%%/i, reason: 'securityLevel overrides are not allowed' }
];

/**
 * Value object for Mermaid source produced by an untrusted generator (AI).
 * Normalises the text and rejects constructs that could execute code.
 */
export class MermaidCode {
  private constructor(readonly value: string) {}

  static from(raw: string): MermaidCode {
    let text = raw.replace(/\r\n/g, '\n').trim();

    const fenced = /^```[a-zA-Z]*\s*\n([\s\S]*?)\n?```\s*$/.exec(text);
    if (fenced) {
      text = fenced[1].trim();
    } else {
      text = text.replace(/^```[a-zA-Z]*\s*\n?/, '').replace(/\n?```\s*$/, '').trim();
    }

    if (!text) {
      throw new InvalidDiagramCodeError('Diagram code is empty');
    }
    if (text.length > MAX_DIAGRAM_CODE_LENGTH) {
      throw new InvalidDiagramCodeError('Diagram code is too long');
    }
    for (const { pattern, reason } of UNSAFE_PATTERNS) {
      if (pattern.test(text)) {
        throw new UnsafeDiagramCodeError(`Unsafe diagram code: ${reason}`);
      }
    }
    return new MermaidCode(text);
  }
}
