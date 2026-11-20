/**
 * Pluggable AI API Provider Types (Requirement R2)
 * Supports Google Gemini, OpenAI, Anthropic Claude, and local Ollama.
 */

import { LectureDeck } from '../../core/types/presentation';
import { QuizQuestion } from '../../core/types/document';

export type AiProviderId = 'gemini' | 'openai' | 'claude' | 'ollama';

export interface AiModelSpec {
  id: string;
  name: string;
  description: string;
  contextWindow: number;
  recommendedFor: ('materials' | 'slides' | 'questions' | 'notes')[];
}

export interface CurriculumPromptContext {
  targetClass: '2Op' | '3Op' | '4Op' | '4Ky';
  subjectTitle: string;
  topic: string;
  unit?: string;
  hours?: number;
  bloomLevel?: 'K1' | 'K2' | 'K3' | 'K4' | 'K5' | 'K6';
}

export interface AiGenerationOptions {
  apiKey?: string;
  baseUrl?: string; // např. http://localhost:11434 pro Ollama
  model?: string;
  temperature?: number;
  signal?: AbortSignal;
}

export interface AiProvider {
  readonly id: AiProviderId;
  readonly name: string;
  readonly defaultModel: string;
  getAvailableModels(): AiModelSpec[];

  /**
   * Generuje kompletní výukový balíček (slajdy, výpisky, testovou banku)
   */
  generateMaterial(
    prompt: string,
    context?: CurriculumPromptContext,
    options?: AiGenerationOptions
  ): Promise<Record<string, unknown>>;

  /**
   * Generuje sadu testových otázek
   */
  generateQuestions(
    topic: string,
    count: number,
    context?: CurriculumPromptContext,
    options?: AiGenerationOptions
  ): Promise<QuizQuestion[]>;

  /**
   * Generuje prezentační snímky
   */
  generateSlideDeck(
    topic: string,
    slideCount: number,
    context?: CurriculumPromptContext,
    options?: AiGenerationOptions
  ): Promise<LectureDeck>;
}

export interface ByokSettings {
  activeProvider: AiProviderId;
  keys: Partial<Record<AiProviderId, string>>;
  ollamaBaseUrl?: string;
  models: Partial<Record<AiProviderId, string>>;
}
