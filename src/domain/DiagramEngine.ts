// src/domain/DiagramEngine.ts
import { InvalidDiagramCodeError, UnsafeDiagramCodeError } from './errors';

export type DiagramEngine = 'mermaid' | 'infographic';

export const MAX_INFOGRAPHIC_CODE_LENGTH = 20_000;

const INFOGRAPHIC_HEADER = /^infographic\s+([a-z0-9-]+)\s*$/;

function firstMeaningfulLine(code: string): string {
  for (const line of code.split('\n')) {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith('%%') && !trimmed.startsWith('#')) {
      return trimmed;
    }
  }
  return '';
}

/** AntV Infographic sources start with `infographic <template>`; everything else is Mermaid. */
export function detectEngine(code: string): DiagramEngine {
  return /^infographic\s/.test(firstMeaningfulLine(code)) ? 'infographic' : 'mermaid';
}

export function infographicTemplateOf(code: string): string | null {
  const match = INFOGRAPHIC_HEADER.exec(firstMeaningfulLine(code));
  return match ? match[1] : null;
}

const UNSAFE_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /<\s*script/i, reason: 'script tags are not allowed' },
  { pattern: /javascript\s*:/i, reason: 'javascript: URLs are not allowed' },
  { pattern: /<\s*(iframe|object|embed)/i, reason: 'embedded documents are not allowed' }
];

/** Value object for AntV Infographic syntax coming from an untrusted generator. */
export class InfographicCode {
  private constructor(
    readonly value: string,
    readonly template: string
  ) {}

  static from(raw: string, allowedTemplates?: ReadonlySet<string>): InfographicCode {
    let text = raw.replace(/\r\n/g, '\n').trim();
    text = text.replace(/^```[a-zA-Z-]*\s*\n?/, '').replace(/\n?```\s*$/, '').trim();

    if (!text) {
      throw new InvalidDiagramCodeError('Infographic code is empty');
    }
    if (text.length > MAX_INFOGRAPHIC_CODE_LENGTH) {
      throw new InvalidDiagramCodeError('Infographic code is too long');
    }
    const template = infographicTemplateOf(text);
    if (!template) {
      throw new InvalidDiagramCodeError('Infographic code must start with "infographic <template>"');
    }
    if (allowedTemplates && !allowedTemplates.has(template)) {
      throw new InvalidDiagramCodeError(`Unknown infographic template "${template}"`);
    }
    for (const { pattern, reason } of UNSAFE_PATTERNS) {
      if (pattern.test(text)) {
        throw new UnsafeDiagramCodeError(`Unsafe infographic code: ${reason}`);
      }
    }
    return new InfographicCode(text, template);
  }
}
