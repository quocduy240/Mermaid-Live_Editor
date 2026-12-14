// src/domain/week2.spec.ts
import { describe, expect, it } from '@jest/globals';
import { detectEngine, InfographicCode, infographicTemplateOf } from './DiagramEngine';
import { InvalidDiagramCodeError, UnsafeDiagramCodeError } from './errors';
import { ALLOWED_INFOGRAPHIC_TEMPLATES, parseVisualSuggestions } from './VisualSuggestion';

const steps = 'infographic sequence-steps-simple\ndata\n  items\n    - label Vo gạo\n    - label Ngâm';

describe('detectEngine', () => {
  it('recognises AntV infographic sources, ignoring blank and comment lines', () => {
    expect(detectEngine(steps)).toBe('infographic');
    expect(detectEngine('\n%% comment\ninfographic list-grid-simple\ndata')).toBe('infographic');
    expect(infographicTemplateOf('  infographic chart-pie-plain-text  \ndata')).toBe('chart-pie-plain-text');
  });

  it('treats everything else as Mermaid', () => {
    expect(detectEngine('flowchart TD\nA-->B')).toBe('mermaid');
    expect(detectEngine('mindmap\n  infographic')).toBe('mermaid');
    expect(detectEngine('')).toBe('mermaid');
  });
});

describe('InfographicCode', () => {
  it('strips fences and returns the template', () => {
    const code = InfographicCode.from('```\n' + steps + '\n```', ALLOWED_INFOGRAPHIC_TEMPLATES);
    expect(code.template).toBe('sequence-steps-simple');
    expect(code.value.startsWith('infographic sequence-steps-simple')).toBe(true);
  });

  it('rejects missing headers, unknown templates and unsafe content', () => {
    expect(() => InfographicCode.from('data\n  items')).toThrow(InvalidDiagramCodeError);
    expect(() => InfographicCode.from('infographic made-up-template\ndata', ALLOWED_INFOGRAPHIC_TEMPLATES)).toThrow(
      InvalidDiagramCodeError
    );
    expect(() => InfographicCode.from(`${steps}\n      desc <script>x</script>`)).toThrow(UnsafeDiagramCodeError);
    expect(() => InfographicCode.from(`${steps}\n      desc javascript:alert(1)`)).toThrow(UnsafeDiagramCodeError);
  });
});

describe('parseVisualSuggestions', () => {
  it('keeps valid suggestions from both engines, max 3', () => {
    const raw = JSON.stringify({
      suggestions: [
        { title: 'Các bước', engine: 'infographic', code: steps },
        { title: 'Lưu đồ', engine: 'mermaid', code: '```mermaid\nflowchart TD\nA-->B\n```' },
        { title: 'Sơ đồ tư duy', engine: 'mermaid', code: 'mindmap\n  root((Gạo lứt))' },
        { title: 'Thừa', engine: 'mermaid', code: 'flowchart LR\nX-->Y' }
      ]
    });
    const result = parseVisualSuggestions(raw);
    expect(result).toHaveLength(3);
    expect(result[0]).toEqual({ title: 'Các bước', engine: 'infographic', code: steps });
    expect(result[1].code).toBe('flowchart TD\nA-->B');
  });

  it('drops unsafe or hallucinated items and tolerates fenced / chatty JSON', () => {
    const raw =
      'Đây là gợi ý:\n```json\n' +
      JSON.stringify({
        suggestions: [
          { title: 'Bad', engine: 'mermaid', code: 'flowchart TD\nclick A cb' },
          { title: 'Fake', engine: 'infographic', code: 'infographic super-chart\ndata' },
          { title: 'OK', engine: 'mermaid', code: 'flowchart TD\nA-->B' }
        ]
      }) +
      '\n```';
    expect(parseVisualSuggestions(raw)).toEqual([{ title: 'OK', engine: 'mermaid', code: 'flowchart TD\nA-->B' }]);
  });

  it('throws when nothing usable is returned', () => {
    expect(() => parseVisualSuggestions('not json')).toThrow(InvalidDiagramCodeError);
    expect(() => parseVisualSuggestions('{"suggestions":[]}')).toThrow(InvalidDiagramCodeError);
  });
});
