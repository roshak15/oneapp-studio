import { AiProvider, AiProviderId, ByokSettings, CurriculumPromptContext, AiGenerationOptions } from './types';
import { GeminiProvider } from './providers/GeminiProvider';
import { OpenAiProvider } from './providers/OpenAiProvider';
import { ClaudeProvider } from './providers/ClaudeProvider';
import { OllamaProvider } from './providers/OllamaProvider';
import { LectureDeck } from '../types/presentation';
import { QuizQuestion } from '../types/document';

const SETTINGS_STORAGE_KEY = 'spse_byok_ai_settings';

export class AiManager {
  private providers: Map<AiProviderId, AiProvider> = new Map();
  private settings: ByokSettings;

  constructor() {
    // Registrace poskytovatelů
    this.registerProvider(new GeminiProvider());
    this.registerProvider(new OpenAiProvider());
    this.registerProvider(new ClaudeProvider());
    this.registerProvider(new OllamaProvider());

    this.settings = this.loadSettings();
  }

  registerProvider(provider: AiProvider) {
    this.providers.set(provider.id, provider);
  }

  getProvider(id: AiProviderId): AiProvider {
    const p = this.providers.get(id);
    if (!p) throw new Error(`Poskytovatel AI "${id}" nebyl nalezen.`);
    return p;
  }

  getAllProviders(): AiProvider[] {
    return Array.from(this.providers.values());
  }

  getActiveProvider(): AiProvider {
    return this.getProvider(this.settings.activeProvider);
  }

  loadSettings(): ByokSettings {
    try {
      const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          activeProvider: parsed.activeProvider || 'gemini',
          keys: parsed.keys || {},
          ollamaBaseUrl: parsed.ollamaBaseUrl || 'http://localhost:11434',
          models: parsed.models || {},
        };
      }
    } catch {
      /* ignore */
    }

    // Defaultní nastavení (pokus o načtení z ENV)
    const envGeminiKey =
      (typeof import.meta !== 'undefined' && import.meta.env?.VITE_GEMINI_API_KEY) || '';

    return {
      activeProvider: 'gemini',
      keys: {
        gemini: envGeminiKey,
      },
      ollamaBaseUrl: 'http://localhost:11434',
      models: {
        gemini: 'gemini-2.5-flash',
        openai: 'gpt-4o-mini',
        claude: 'claude-3-5-sonnet-latest',
        ollama: 'llama3',
      },
    };
  }

  saveSettings(newSettings: Partial<ByokSettings>) {
    this.settings = {
      ...this.settings,
      ...newSettings,
      keys: { ...this.settings.keys, ...newSettings.keys },
      models: { ...this.settings.models, ...newSettings.models },
    };
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      /* ignore */
    }
  }

  getSettings(): ByokSettings {
    return { ...this.settings };
  }

  getKeyForProvider(id: AiProviderId): string | undefined {
    return this.settings.keys[id as keyof typeof this.settings.keys];
  }

  getModelForProvider(id: AiProviderId): string | undefined {
    return this.settings.models[id as keyof typeof this.settings.models];
  }

  /**
   * Vygeneruje kompletní materiály s automatickým použitím klíče a modelu pro aktivního poskytovatele
   */
  async generateMaterial(
    prompt: string,
    context?: CurriculumPromptContext,
    options?: AiGenerationOptions
  ): Promise<Record<string, unknown>> {
    const provider = this.getActiveProvider();
    const apiKey = options?.apiKey || this.getKeyForProvider(provider.id);
    const model = options?.model || this.getModelForProvider(provider.id);
    const baseUrl = options?.baseUrl || this.settings.ollamaBaseUrl;

    return provider.generateMaterial(prompt, context, {
      ...options,
      apiKey,
      model,
      baseUrl,
    });
  }

  /**
   * Vygeneruje testové otázky
   */
  async generateQuestions(
    topic: string,
    count: number,
    context?: CurriculumPromptContext,
    options?: AiGenerationOptions
  ): Promise<QuizQuestion[]> {
    const provider = this.getActiveProvider();
    const apiKey = options?.apiKey || this.getKeyForProvider(provider.id);
    const model = options?.model || this.getModelForProvider(provider.id);
    const baseUrl = options?.baseUrl || this.settings.ollamaBaseUrl;

    return provider.generateQuestions(topic, count, context, {
      ...options,
      apiKey,
      model,
      baseUrl,
    });
  }

  /**
   * Vygeneruje prezentaci
   */
  async generateSlideDeck(
    topic: string,
    slideCount: number,
    context?: CurriculumPromptContext,
    options?: AiGenerationOptions
  ): Promise<LectureDeck> {
    const provider = this.getActiveProvider();
    const apiKey = options?.apiKey || this.getKeyForProvider(provider.id);
    const model = options?.model || this.getModelForProvider(provider.id);
    const baseUrl = options?.baseUrl || this.settings.ollamaBaseUrl;

    return provider.generateSlideDeck(topic, slideCount, context, {
      ...options,
      apiKey,
      model,
      baseUrl,
    });
  }
}

export const aiManager = new AiManager();
