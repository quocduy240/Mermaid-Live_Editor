// src/infrastructure/gemini/GeminiDiagramAi.ts
import { GoogleGenAI } from '@google/genai';
import type { DiagramLanguage, DiagramRequest } from '../../domain/DiagramRequest';
import { INFOGRAPHIC_TEMPLATES } from '../../domain/VisualSuggestion';
import { AiUnavailableError } from '../../domain/errors';
import type { DiagramAi, VisualSuggester } from '../../use-cases/ports';
import {
  generateSystemPrompt,
  generateUserPrompt,
  REPAIR_SYSTEM_PROMPT,
  repairUserPrompt,
  visualsSystemPrompt,
  visualsUserPrompt
} from './prompts';

export const DEFAULT_GEMINI_MODEL = 'gemini-flash-latest';

export interface GeminiOptions {
  apiKey: string | undefined;
  model?: string;
  timeoutMs?: number;
}

export class GeminiDiagramAi implements DiagramAi, VisualSuggester {
  private readonly client: GoogleGenAI | null;
  private readonly model: string;
  private readonly timeoutMs: number;

  constructor(options: GeminiOptions) {
    this.client = options.apiKey ? new GoogleGenAI({ apiKey: options.apiKey }) : null;
    this.model = options.model || DEFAULT_GEMINI_MODEL;
    this.timeoutMs = options.timeoutMs ?? 25_000;
  }

  get configured(): boolean {
    return this.client !== null;
  }

  async generate(request: DiagramRequest): Promise<string> {
    return this.call(generateSystemPrompt(request), generateUserPrompt(request));
  }

  async repair(request: DiagramRequest | null, code: string, error: string): Promise<string> {
    return this.call(REPAIR_SYSTEM_PROMPT, repairUserPrompt(code, error, request));
  }

  async suggest(input: { sourceText: string; language: DiagramLanguage }): Promise<string> {
    return this.call(
      visualsSystemPrompt(input.language, INFOGRAPHIC_TEMPLATES),
      visualsUserPrompt(input.sourceText),
      { json: true, temperature: 0.5 }
    );
  }

  private async call(
    systemInstruction: string,
    prompt: string,
    options: { json?: boolean; temperature?: number } = {}
  ): Promise<string> {
    if (!this.client) {
      throw new AiUnavailableError();
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.client.models.generateContent({
        model: this.model,
        contents: prompt,
        config: {
          systemInstruction,
          temperature: options.temperature ?? 0.2,
          ...(options.json ? { responseMimeType: 'application/json' } : {}),
          abortSignal: controller.signal
        }
      });
      const text = response.text;
      if (!text) {
        throw new Error('Gemini returned an empty response');
      }
      return text;
    } finally {
      clearTimeout(timer);
    }
  }
}
