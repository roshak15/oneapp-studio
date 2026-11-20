import { AiProvider, AiModelSpec, CurriculumPromptContext, AiGenerationOptions } from '../types';
import { extractJsonValue } from '../../ingest/jsonExtract';
import { LectureDeck } from '../../../core/types/presentation';
import { QuizQuestion } from '../../../core/types/document';
import { createId } from '../../../core/utils/ids';

export class OpenAiProvider implements AiProvider {
  readonly id = 'openai' as const;
  readonly name = 'OpenAI (ChatGPT GPT-4o)';
  readonly defaultModel = 'gpt-4o-mini';

  getAvailableModels(): AiModelSpec[] {
    return [
      {
        id: 'gpt-4o',
        name: 'GPT-4o',
        description: 'Vlajkový model OpenAI pro komplexní uvažování a přesný kód.',
        contextWindow: 128000,
        recommendedFor: ['materials', 'slides', 'questions'],
      },
      {
        id: 'gpt-4o-mini',
        name: 'GPT-4o Mini',
        description: 'Rychlý a cenově dostupný model vhodný pro rychlé generování otázek.',
        contextWindow: 128000,
        recommendedFor: ['questions', 'notes'],
      },
    ];
  }

  private async callChat(
    messages: { role: string; content: string }[],
    options?: AiGenerationOptions
  ): Promise<string> {
    const apiKey = options?.apiKey || '';
    if (!apiKey) throw new Error('Chybí API klíč pro OpenAI.');

    const model = options?.model || this.defaultModel;

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey.trim()}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: options?.temperature ?? 0.3,
        response_format: { type: 'json_object' },
      }),
      signal: options?.signal,
    });

    if (!response.ok) {
      const errBody = await response.text();
      let msg = `OpenAI API chyba (${response.status})`;
      try {
        const parsed = JSON.parse(errBody);
        if (parsed.error?.message) msg += `: ${parsed.error.message}`;
      } catch {
        msg += `: ${errBody}`;
      }
      throw new Error(msg);
    }

    const data = await response.json();
    return data.choices?.[0]?.message?.content || '{}';
  }

  async generateMaterial(
    prompt: string,
    context?: CurriculumPromptContext,
    options?: AiGenerationOptions
  ): Promise<Record<string, unknown>> {
    const systemPrompt = `Jsi pedagogický expert pro SPŠE Františka Křižíka (předmět ${context?.subjectTitle || 'IT'}, třída ${context?.targetClass || '2.Op'}).
Výstupem MUSÍ být validní JSON balíček ve formátu:
{
  "schema": "spse-studio/v1",
  "meta": { "topic": string, "subject": string, "author": string },
  "slides": [
    { "id": string, "title": string, "type": "theory" | "terminal_output" | "network_topology" | "table", "content": { "bullet_points"?: string[], "terminal"?: { "command": string, "output": string }, "mermaid_diagram"?: string, "table"?: { "headers": string[], "rows": string[][] } } }
  ],
  "document": {
    "title": string,
    "subject": string,
    "summary": string,
    "learning_objectives": string[],
    "sections": [{ "id": string, "title": string, "content": string, "bullet_points"?: string[] }]
  },
  "quiz_bank": [
    { "id": string, "text": string, "type": "multiple_choice" | "multiple_select" | "true_false" | "short_answer" | "open_ended", "options"?: string[], "correct_index"?: number, "correct_indices"?: number[], "correct_answer"?: string, "points": number, "feedback"?: string }
  ]
}`;

    const content = await this.callChat(
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `Téma: ${context?.topic || 'Téma výuky'}\n\n${prompt}` },
      ],
      options
    );

    const jsonText = extractJsonValue(content) || content;
    return JSON.parse(jsonText);
  }

  async generateQuestions(
    topic: string,
    count: number,
    context?: CurriculumPromptContext,
    options?: AiGenerationOptions
  ): Promise<QuizQuestion[]> {
    const systemPrompt = `Jsi tvůrce testů pro SPŠE Františka Křižíka.
Vrať JSON objekt ve tvaru { "questions": QuizQuestion[] } s přesně ${count} otázkami.
Otázky musí pokrývat typy: multiple_choice, multiple_select, true_false, short_answer, open_ended.`;

    const content = await this.callChat(
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `Vytvoř test k tématu "${topic}" pro třídu ${context?.targetClass || 'SPŠE'}.` },
      ],
      options
    );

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
      id: q.id || `q-openai-${createId('q')}-${i + 1}`,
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
    const systemPrompt = `Vytvoř JSON objekt reprezentující prezentaci pro studenty SPŠE Františka Křižíka ve tvaru:
{
  "title": string,
  "subject": string,
  "author": string,
  "slides": [
    {
      "id": string,
      "title": string,
      "type": "theory" | "terminal_output" | "network_topology" | "table",
      "content": {
        "bullet_points"?: string[],
        "terminal"?: { "command": string, "output": string },
        "mermaid_diagram"?: string
      }
    }
  ]
}`;

    const content = await this.callChat(
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `Vytvoř ${slideCount} snímků prezentace k tématu "${topic}" pro ${context?.targetClass || 'SPŠE'}.` },
      ],
      options
    );

    const jsonText = extractJsonValue(content) || content;
    return JSON.parse(jsonText);
  }
}
