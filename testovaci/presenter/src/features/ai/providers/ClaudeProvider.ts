import { AiProvider, AiModelSpec, CurriculumPromptContext, AiGenerationOptions } from '../types';
import { extractJsonValue } from '../../ingest/jsonExtract';
import { LectureDeck } from '../../../core/types/presentation';
import { QuizQuestion } from '../../../core/types/document';
import { createId } from '../../../core/utils/ids';

export class ClaudeProvider implements AiProvider {
  readonly id = 'claude' as const;
  readonly name = 'Anthropic Claude';
  readonly defaultModel = 'claude-3-5-sonnet-latest';

  getAvailableModels(): AiModelSpec[] {
    return [
      {
        id: 'claude-3-5-sonnet-latest',
        name: 'Claude 3.5 Sonnet',
        description: 'Špičkový model od Anthropic pro hlubokou technickou didaktiku a kód.',
        contextWindow: 200000,
        recommendedFor: ['materials', 'slides', 'notes'],
      },
      {
        id: 'claude-3-5-haiku-latest',
        name: 'Claude 3.5 Haiku',
        description: 'Bleskový model s nízkou latencí, skvělý pro rychlou tvorbu testů.',
        contextWindow: 200000,
        recommendedFor: ['questions'],
      },
    ];
  }

  private async callMessages(
    system: string,
    userPrompt: string,
    options?: AiGenerationOptions
  ): Promise<string> {
    const apiKey = options?.apiKey || '';
    if (!apiKey) throw new Error('Chybí API klíč pro Anthropic Claude.');

    const model = options?.model || this.defaultModel;

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey.trim(),
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        system: `${system}\nOdpověz VÝHRADNĚ platným JSON objektem bez úvodních či závěrečných řečí a bez markdown fences.`,
        messages: [{ role: 'user', content: userPrompt }],
        temperature: options?.temperature ?? 0.3,
      }),
      signal: options?.signal,
    });

    if (!response.ok) {
      const errBody = await response.text();
      let msg = `Anthropic API chyba (${response.status})`;
      try {
        const parsed = JSON.parse(errBody);
        if (parsed.error?.message) msg += `: ${parsed.error.message}`;
      } catch {
        msg += `: ${errBody}`;
      }
      throw new Error(msg);
    }

    const data = await response.json();
    const textPart =
      data.content?.find((c: { type?: string; text?: string }) => c.type === 'text')?.text || '{}';
    return textPart;
  }

  async generateMaterial(
    prompt: string,
    context?: CurriculumPromptContext,
    options?: AiGenerationOptions
  ): Promise<Record<string, unknown>> {
    const system = `Jsi pedagog na SPŠE Františka Křižíka pro předmět ${context?.subjectTitle || 'IT'} (${context?.targetClass || '2.Op'}).
Vygeneruj výukový materiál ve formátu JSON bundle:
{
  "schema": "spse-studio/v1",
  "meta": { "topic": string, "subject": string, "author": string },
  "slides": [{ "id": string, "title": string, "type": "theory" | "terminal_output" | "network_topology" | "table", "content": { "bullet_points"?: string[], "terminal"?: { "command": string, "output": string } } }],
  "document": { "title": string, "subject": string, "summary": string, "learning_objectives": string[], "sections": [{ "id": string, "title": string, "content": string }] },
  "quiz_bank": [{ "id": string, "text": string, "type": "multiple_choice", "options": string[], "correct_index": number, "points": number, "feedback": string }]
}`;

    const content = await this.callMessages(system, `Téma: ${context?.topic || 'Výuka'}\n${prompt}`, options);
    const jsonText = extractJsonValue(content) || content;
    return JSON.parse(jsonText);
  }

  async generateQuestions(
    topic: string,
    count: number,
    context?: CurriculumPromptContext,
    options?: AiGenerationOptions
  ): Promise<QuizQuestion[]> {
    const system = `Vytvoř ${count} testových otázek pro studenty SPŠE. Vrať JSON { "questions": QuizQuestion[] }.`;
    const content = await this.callMessages(system, `Téma: ${topic} (${context?.targetClass || 'SPŠE'})`, options);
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
      id: q.id || `q-claude-${createId('q')}-${i + 1}`,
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
    const system = `Vytvoř prezentaci pro SPŠE Františka Křižíka v JSON: { "title": string, "subject": string, "slides": Slide[] }`;
    const content = await this.callMessages(system, `Vytvoř ${slideCount} snímků k tématu ${topic}`, options);
    const jsonText = extractJsonValue(content) || content;
    return JSON.parse(jsonText);
  }
}
