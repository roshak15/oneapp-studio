import { AiProvider, AiModelSpec, CurriculumPromptContext, AiGenerationOptions } from '../types';
import { extractJsonValue } from '../../ingest/jsonExtract';
import { LectureDeck } from '../../../core/types/presentation';
import { QuizQuestion } from '../../../core/types/document';
import { createId } from '../../../core/utils/ids';

export class OllamaProvider implements AiProvider {
  readonly id = 'ollama' as const;
  readonly name = 'Ollama (Lokální školní modely)';
  readonly defaultModel = 'llama3';

  getAvailableModels(): AiModelSpec[] {
    return [
      {
        id: 'llama3',
        name: 'Llama 3 (8B)',
        description: 'Populární open-source model od Mety běžící lokálně na GPU/CPU.',
        contextWindow: 8192,
        recommendedFor: ['materials', 'slides', 'questions'],
      },
      {
        id: 'mistral',
        name: 'Mistral 7B',
        description: 'Kompaktní a rychlý model pro běžné lokální generování.',
        contextWindow: 8192,
        recommendedFor: ['questions', 'notes'],
      },
      {
        id: 'qwen2.5',
        name: 'Qwen 2.5 Coder',
        description: 'Vynikající model pro programování, Bash skripty a terminál.',
        contextWindow: 32768,
        recommendedFor: ['materials', 'slides'],
      },
    ];
  }

  private async callOllama(
    prompt: string,
    systemInstruction: string,
    options?: AiGenerationOptions
  ): Promise<string> {
    const baseUrl = (options?.baseUrl || 'http://localhost:11434').replace(/\/+$/, '');
    const model = options?.model || this.defaultModel;

    const response = await fetch(`${baseUrl}/api/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        prompt: `${systemInstruction}\n\n${prompt}\nOdpověz VÝHRADNĚ platným JSON objektem.`,
        format: 'json',
        stream: false,
        options: {
          temperature: options?.temperature ?? 0.3,
        },
      }),
      signal: options?.signal,
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Ollama chyba (${response.status}): ${errText || 'Zkontrolujte, zda Ollama běží na ' + baseUrl}`);
    }

    const data = await response.json();
    return data.response || '{}';
  }

  async generateMaterial(
    prompt: string,
    context?: CurriculumPromptContext,
    options?: AiGenerationOptions
  ): Promise<Record<string, unknown>> {
    const system = `Jsi pedagog na SPŠE Františka Křižíka pro ${context?.subjectTitle || 'IT'} (${context?.targetClass || '2.Op'}).
Vrať platný JSON balíček ve formátu:
{
  "schema": "spse-studio/v1",
  "meta": { "topic": "${context?.topic || 'Téma'}", "subject": "${context?.subjectTitle || 'IT'}", "author": "Učitel" },
  "slides": [{ "id": "s1", "title": "Úvod", "type": "theory", "content": { "bullet_points": ["Bod 1", "Bod 2"] } }],
  "document": { "title": "${context?.topic || 'Téma'}", "subject": "${context?.subjectTitle || 'IT'}", "summary": "Shrnutí", "learning_objectives": ["Cíl 1"], "sections": [] },
  "quiz_bank": [{ "id": "q1", "text": "Otázka 1?", "type": "multiple_choice", "options": ["A", "B"], "correct_index": 0, "points": 1 }]
}`;

    const content = await this.callOllama(prompt, system, options);
    const jsonText = extractJsonValue(content) || content;
    return JSON.parse(jsonText);
  }

  async generateQuestions(
    topic: string,
    count: number,
    context?: CurriculumPromptContext,
    options?: AiGenerationOptions
  ): Promise<QuizQuestion[]> {
    const system = `Vytvoř ${count} testových otázek pro SPŠE. Vrať JSON ve formátu { "questions": QuizQuestion[] }.`;
    const content = await this.callOllama(`Téma: ${topic} (${context?.targetClass || 'SPŠE'})`, system, options);
    const jsonText = extractJsonValue(content) || content;
    const parsed = JSON.parse(jsonText);
    const questions: Array<{
      id?: string;
      text?: string;
      question?: string;
      type?: QuizQuestion['type'];
      options?: string[];
      correct_index?: number;
      correct_indices?: number[];
      correct_answer?: string;
      points?: number;
      feedback?: string;
      explanation?: string;
    }> = Array.isArray(parsed) ? parsed : parsed.questions || parsed.quiz_bank || [];
    return questions.map((q, i: number) => ({
      id: q.id || `q-ollama-${createId('q')}-${i + 1}`,
      text: q.text || q.question || '',
      type: q.type || 'multiple_choice',
      options: q.options || [],
      correct_index: q.correct_index,
      correct_indices: q.correct_indices,
      correct_answer: q.correct_answer,
      points: q.points || 1,
      feedback: q.feedback || q.explanation,
    }));
  }

  async generateSlideDeck(
    topic: string,
    slideCount: number,
    context?: CurriculumPromptContext,
    options?: AiGenerationOptions
  ): Promise<LectureDeck> {
    const system = `Vytvoř prezentaci pro SPŠE v JSON { "title": string, "subject": string, "slides": Slide[] }.`;
    const content = await this.callOllama(`Vytvoř ${slideCount} snímků k tématu ${topic}`, system, options);
    const jsonText = extractJsonValue(content) || content;
    return JSON.parse(jsonText);
  }
}
