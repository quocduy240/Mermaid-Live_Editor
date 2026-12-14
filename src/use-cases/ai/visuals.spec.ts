// src/use-cases/ai/visuals.spec.ts
import { describe, expect, it, jest } from '@jest/globals';
import { AiUnavailableError, InvalidDiagramRequestError, RateLimitedError } from '../../domain/errors';
import type { VisualSuggestion } from '../../domain/VisualSuggestion';
import { allowAll, silentLogger } from '../__fixtures__/fakes';
import { EnforceRateLimit } from '../access/AccessControl';
import type { DiagramAi, DiagramValidator, ValidationResult, VisualSuggestionSource } from '../ports';
import { GenerateDiagram } from './GenerateDiagram';
import { PrepareVisualSuggestions } from './PrepareVisualSuggestions';
import { SuggestVisuals } from './SuggestVisuals';

const limits = { perClientPerHour: 20, globalPerDay: 200 };
const text = 'Quy trình nấu gạo lứt: vo gạo, ngâm 6 tiếng, nấu, ủ 15 phút';
const infographic = 'infographic sequence-steps-simple\ndata\n  items\n    - label Vo gạo';

describe('SuggestVisuals', () => {
  it('rate limits, calls the suggester once and returns parsed suggestions', async () => {
    const suggester = {
      suggest: jest.fn(async (_i: { sourceText: string; language: 'vi' | 'en' }) =>
        JSON.stringify({ suggestions: [{ title: 'Bước', engine: 'infographic', code: infographic }] })
      )
    };
    const limiter = { consume: jest.fn(async (_b: string, _l: number, _w: number) => true) };
    const result = await new SuggestVisuals(suggester, new EnforceRateLimit(limiter), limits, silentLogger()).execute(
      { sourceText: text },
      '9.9.9.9'
    );

    expect(result).toEqual([{ title: 'Bước', engine: 'infographic', code: infographic }]);
    expect(suggester.suggest).toHaveBeenCalledWith({ sourceText: text, language: 'vi' });
    expect(limiter.consume).toHaveBeenCalledWith('ai:client:9.9.9.9', 20, 3600);
  });

  it('validates input before using quota', async () => {
    const limiter = { consume: jest.fn(async () => true) };
    const useCase = new SuggestVisuals({ suggest: async () => '' }, new EnforceRateLimit(limiter), limits, silentLogger());
    await expect(useCase.execute({ sourceText: 'ngắn' }, 'ip')).rejects.toBeInstanceOf(InvalidDiagramRequestError);
    expect(limiter.consume).not.toHaveBeenCalled();
  });

  it('maps provider errors and exhausted quota', async () => {
    const failing = new SuggestVisuals(
      { suggest: async () => { throw new Error('quota for key AIza…'); } },
      new EnforceRateLimit(allowAll),
      limits,
      silentLogger()
    );
    await expect(failing.execute({ sourceText: text }, 'ip')).rejects.toBeInstanceOf(AiUnavailableError);

    const limited = new SuggestVisuals(
      { suggest: async () => '{}' },
      new EnforceRateLimit({ consume: async () => false }),
      limits,
      silentLogger()
    );
    await expect(limited.execute({ sourceText: text }, 'ip')).rejects.toBeInstanceOf(RateLimitedError);
  });
});

describe('PrepareVisualSuggestions', () => {
  function setup(suggestions: VisualSuggestion[], results: Record<string, ValidationResult>, repaired = 'flowchart TD\nA-->B') {
    const source: VisualSuggestionSource = { suggest: async () => suggestions };
    const validator: DiagramValidator = {
      validate: async (code) => results[code] ?? { ok: true, diagramType: 'flowchart-v2' }
    };
    const ai: DiagramAi = { generate: async () => '', repair: jest.fn(async () => repaired) };
    return { useCase: new PrepareVisualSuggestions(source, validator, new GenerateDiagram(ai, validator, 2)), ai };
  }

  it('keeps valid suggestions, repairs broken Mermaid and drops broken infographics', async () => {
    const { useCase, ai } = setup(
      [
        { title: 'Infographic', engine: 'infographic', code: infographic },
        { title: 'Broken flow', engine: 'mermaid', code: 'flowchart TD\nA-->' },
        { title: 'Broken info', engine: 'infographic', code: 'infographic sequence-steps-simple\nbad' }
      ],
      {
        [infographic]: { ok: true, diagramType: 'infographic' },
        'flowchart TD\nA-->': { ok: false, error: 'Parse error' },
        'infographic sequence-steps-simple\nbad': { ok: false, error: 'bad_syntax' }
      }
    );

    const result = await useCase.execute({ sourceText: text, language: 'vi' });

    expect(result.map((r) => r.title)).toEqual(['Infographic', 'Broken flow']);
    expect(result[0]).toMatchObject({ diagramType: 'infographic', repaired: false });
    expect(result[1]).toMatchObject({ code: 'flowchart TD\nA-->B', repaired: true });
    expect(ai.repair).toHaveBeenCalledTimes(1);
  });

  it('drops Mermaid suggestions that cannot be repaired', async () => {
    const { useCase } = setup(
      [{ title: 'Broken', engine: 'mermaid', code: 'flowchart TD\nA-->' }],
      { 'flowchart TD\nA-->': { ok: false, error: 'e' }, 'still bad': { ok: false, error: 'e2' } },
      'still bad'
    );
    await expect(useCase.execute({ sourceText: text, language: 'vi' })).resolves.toEqual([]);
  });
});
