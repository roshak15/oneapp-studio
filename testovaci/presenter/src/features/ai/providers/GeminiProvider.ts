import { AiProvider, AiModelSpec, CurriculumPromptContext, AiGenerationOptions } from '../types';
import { generateWithGemini, GEMINI_MODELS } from '../geminiBridge';
import { extractJsonValue } from '../../ingest/jsonExtract';
import { LectureDeck } from '../../../core/types/presentation';
import { QuizQuestion } from '../../../core/types/document';
import { createId } from '../../../core/utils/ids';

export class GeminiProvider implements AiProvider {
  readonly id = 'gemini' as const;
  readonly name = 'Google Gemini (AI Studio)';
  readonly defaultModel = 'gemini-2.5-flash';

  getAvailableModels(): AiModelSpec[] {
    return GEMINI_MODELS.map((m) => ({
      id: m.id,
      name: m.label,
      description: m.hint,
      contextWindow: 1000000,
      recommendedFor: ['materials', 'slides', 'questions', 'notes'],
    }));
  }

  async generateMaterial(
    prompt: string,
    context?: CurriculumPromptContext,
    options?: AiGenerationOptions
  ): Promise<Record<string, unknown>> {
    const apiKey = options?.apiKey || '';
    if (!apiKey) throw new Error('Chybí API klíč pro Google Gemini.');

    const enrichedPrompt = context
      ? `Jsi zkušený pedagog na SPŠE Františka Křižíka pro předmět ${context.subjectTitle} (třída ${context.targetClass}).
Téma: ${context.topic} ${context.unit ? `(tematický celek: ${context.unit})` : ''}.
Vytvoř kompletní didaktický balíček (slajdy prezentace, výpisky pro žáky a testové otázky se všemi 5 typy otázek).

${prompt}`
      : prompt;

    const res = await generateWithGemini({
      apiKey,
      model: options?.model || this.defaultModel,
      prompt: enrichedPrompt,
      kind: 'bundle',
      signal: options?.signal,
    });

    if (!res.ok || !res.text) {
      throw new Error(res.error || 'Generování pomocí Gemini selhalo.');
    }

    const jsonText = extractJsonValue(res.text) || res.text;
    return JSON.parse(jsonText);
  }

  async generateQuestions(
    topic: string,
    count: number,
    context?: CurriculumPromptContext,
    options?: AiGenerationOptions
  ): Promise<QuizQuestion[]> {
    const apiKey = options?.apiKey || '';
    if (!apiKey) throw new Error('Chybí API klíč pro Google Gemini.');

    const prompt = `Vytvoř ${count} testových otázek k tématu "${topic}" pro studenty ${context?.targetClass || 'střední školy'}.
Zahrň různé typy otázek: výběr z možností, více správných možností, pravda/nepravda, krátká odpověď a otevřená otázka.
Uveď vysvětlení (feedback) a správnou odpověď.`;

    const res = await generateWithGemini({
      apiKey,
      model: options?.model || this.defaultModel,
      prompt,
      kind: 'questions',
      signal: options?.signal,
    });

    if (!res.ok || !res.text) {
      throw new Error(res.error || 'Generování otázek pomocí Gemini selhalo.');
    }

    const jsonText = extractJsonValue(res.text) || res.text;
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
      id: q.id || `q-gemini-${createId('q')}-${i + 1}`,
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
    const apiKey = options?.apiKey || '';
    if (!apiKey) throw new Error('Chybí API klíč pro Google Gemini.');

    const prompt = `Vytvoř prezentaci o ${slideCount} snímcích k tématu "${topic}" pro ${context?.targetClass || 'SPŠE Františka Křižíka'}.
Zahrň teoretické body, terminálové ukázky bash a případně síťové schéma v Mermaid syntaxi.`;

    const res = await generateWithGemini({
      apiKey,
      model: options?.model || this.defaultModel,
      prompt,
      kind: 'deck',
      signal: options?.signal,
    });

    if (!res.ok || !res.text) {
      throw new Error(res.error || 'Generování prezentace pomocí Gemini selhalo.');
    }

    const jsonText = extractJsonValue(res.text) || res.text;
    return JSON.parse(jsonText);
  }
}
