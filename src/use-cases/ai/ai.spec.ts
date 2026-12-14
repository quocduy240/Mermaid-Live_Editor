// src/use-cases/ai/ai.spec.ts
import { describe, expect, it, jest } from '@jest/globals';
import type { DiagramRequest } from '../../domain/DiagramRequest';
import {
  AiUnavailableError,
  DiagramGenerationFailedError,
  InvalidDiagramRequestError,
  RateLimitedError,
  UnsafeDiagramCodeError
} from '../../domain/errors';
import { allowAll, silentLogger } from '../__fixtures__/fakes';
import { EnforceRateLimit } from '../access/AccessControl';
import type { DiagramAi, DiagramValidator, ProgressEvent, ValidationResult } from '../ports';
import { GenerateDiagram } from './GenerateDiagram';
import { RequestDiagramFromAi } from './RequestDiagramFromAi';

const request: DiagramRequest = {
  sourceText: 'Vo gạo, ngâm 6 tiếng, nấu, ủ 15 phút',
  kind: 'flowchart',
  language: 'vi',
  detail: 'normal'
};

function fakeAi(generated: string, repairs: string[] = []) {
  const queue = [...repairs];
  return {
    generate: jest.fn(async (_r: DiagramRequest) => generated),
    repair: jest.fn(async (_r: DiagramRequest | null, _code: string, _error: string) => queue.shift() ?? 'still broken')
  } satisfies DiagramAi;
}

function fakeValidator(results: ValidationResult[]) {
  const queue = [...results];
  return {
    validate: jest.fn(async (_code: string) => queue.shift() ?? { ok: false as const, error: 'Parse error' })
  } satisfies DiagramValidator;
}

describe('GenerateDiagram', () => {
  it('returns immediately when the first result is valid', async () => {
    const ai = fakeAi('```mermaid\nflowchart TD\nA-->B\n```');
    const validator = fakeValidator([{ ok: true, diagramType: 'flowchart-v2' }]);
    const result = await new GenerateDiagram(ai, validator).execute(request);

    expect(result).toEqual({ code: 'flowchart TD\nA-->B', diagramType: 'flowchart-v2', attempts: 1 });
    expect(ai.repair).not.toHaveBeenCalled();
    expect(validator.validate).toHaveBeenCalledWith('flowchart TD\nA-->B');
  });

  it('repairs with the parser error and succeeds on the second attempt', async () => {
    const ai = fakeAi('flowchart TD\nA-->', ['flowchart TD\nA-->B']);
    const validator = fakeValidator([
      { ok: false, error: 'Parse error on line 2' },
      { ok: true, diagramType: 'flowchart-v2' }
    ]);
    const events: ProgressEvent[] = [];
    const result = await new GenerateDiagram(ai, validator).execute(request, { report: (e) => events.push(e) });

    expect(result.attempts).toBe(2);
    expect(ai.repair).toHaveBeenCalledWith(request, 'flowchart TD\nA-->', 'Parse error on line 2');
    expect(events.map((e) => e.phase)).toEqual(['generating', 'validating', 'repairing', 'validating', 'done']);
  });

  it('treats unsafe AI output as an error to repair', async () => {
    const ai = fakeAi('flowchart TD\nA-->B\nclick A cb', ['flowchart TD\nA-->B']);
    const validator = fakeValidator([{ ok: true, diagramType: 'flowchart-v2' }]);
    const result = await new GenerateDiagram(ai, validator).execute(request);

    expect(result.attempts).toBe(2);
    expect(ai.repair.mock.calls[0][2]).toMatch(/click callbacks/);
  });

  it('gives up after maxAttempts with the last error', async () => {
    const ai = fakeAi('bad 1', ['bad 2', 'bad 3']);
    const validator = fakeValidator([
      { ok: false, error: 'e1' },
      { ok: false, error: 'e2' },
      { ok: false, error: 'e3' }
    ]);
    const promise = new GenerateDiagram(ai, validator, 3).execute(request);

    await expect(promise).rejects.toBeInstanceOf(DiagramGenerationFailedError);
    await expect(promise).rejects.toMatchObject({ lastError: 'e3', lastCode: 'bad 3', attempts: 3 });
    expect(ai.repair).toHaveBeenCalledTimes(2);
  });

  it('repairs existing editor code', async () => {
    const ai = fakeAi('', ['flowchart TD\nA-->B']);
    const validator = fakeValidator([{ ok: true, diagramType: 'flowchart-v2' }]);
    const result = await new GenerateDiagram(ai, validator).repair('flowchart TD\nA-->', 'Parse error');

    expect(ai.generate).not.toHaveBeenCalled();
    expect(ai.repair).toHaveBeenCalledWith(null, 'flowchart TD\nA-->', 'Parse error');
    expect(result.code).toBe('flowchart TD\nA-->B');
  });
});

describe('RequestDiagramFromAi', () => {
  const limits = { perClientPerHour: 20, globalPerDay: 200 };

  it('validates, rate limits per client and globally, then sanitises output', async () => {
    const ai = fakeAi('```\nflowchart TD\nA-->B\n```');
    const limiter = { consume: jest.fn(async (_b: string, _l: number, _w: number) => true) };
    const useCase = new RequestDiagramFromAi(ai, new EnforceRateLimit(limiter), limits, silentLogger());

    const result = await useCase.execute({ mode: 'generate', request: { sourceText: request.sourceText } }, '1.2.3.4');

    expect(result).toEqual({ code: 'flowchart TD\nA-->B' });
    expect(limiter.consume).toHaveBeenCalledWith('ai:client:1.2.3.4', 20, 3600);
    expect(limiter.consume).toHaveBeenCalledWith('ai:global', 200, 86_400);
  });

  it('rejects invalid input before consuming quota', async () => {
    const limiter = { consume: jest.fn(async () => true) };
    const useCase = new RequestDiagramFromAi(fakeAi('x'), new EnforceRateLimit(limiter), limits, silentLogger());

    await expect(
      useCase.execute({ mode: 'generate', request: { sourceText: 'ngắn' } }, 'ip')
    ).rejects.toBeInstanceOf(InvalidDiagramRequestError);
    await expect(useCase.execute({ mode: 'repair', code: 'flowchart TD', error: ' ' }, 'ip')).rejects.toBeInstanceOf(
      InvalidDiagramRequestError
    );
    expect(limiter.consume).not.toHaveBeenCalled();
  });

  it('throws RateLimitedError when a bucket is exhausted', async () => {
    const useCase = new RequestDiagramFromAi(
      fakeAi('flowchart TD'),
      new EnforceRateLimit({ consume: async () => false }),
      limits,
      silentLogger()
    );
    await expect(
      useCase.execute({ mode: 'generate', request: { sourceText: request.sourceText } }, 'ip')
    ).rejects.toBeInstanceOf(RateLimitedError);
  });

  it('hides provider failures behind AiUnavailableError and logs them', async () => {
    const ai = fakeAi('x');
    ai.generate.mockRejectedValueOnce(new Error('quota exceeded for key AIza...'));
    const logger = silentLogger();
    const useCase = new RequestDiagramFromAi(ai, new EnforceRateLimit(allowAll), limits, logger);

    const promise = useCase.execute({ mode: 'generate', request: { sourceText: request.sourceText } }, 'ip');
    await expect(promise).rejects.toBeInstanceOf(AiUnavailableError);
    await expect(promise).rejects.not.toHaveProperty('message', expect.stringContaining('AIza'));
    expect(logger.error).toHaveBeenCalled();
  });

  it('rejects unsafe AI output', async () => {
    const useCase = new RequestDiagramFromAi(
      fakeAi('flowchart TD\nA-->B\nclick A call'),
      new EnforceRateLimit(allowAll),
      limits,
      silentLogger()
    );
    await expect(
      useCase.execute({ mode: 'generate', request: { sourceText: request.sourceText } }, 'ip')
    ).rejects.toBeInstanceOf(UnsafeDiagramCodeError);
  });
});
