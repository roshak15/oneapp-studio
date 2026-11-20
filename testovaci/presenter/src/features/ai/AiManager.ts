import { AiProvider, AiProviderId, ByokSettings, CurriculumPromptContext, AiGenerationOptions } from './types';
import { GeminiProvider } from './providers/GeminiProvider';
import { OpenAiProvider } from './providers/OpenAiProvider';
import { ClaudeProvider } from './providers/ClaudeProvider';
import { OllamaProvider } from './providers/OllamaProvider';
import { LectureDeck } from '../../core/types/presentation';
import { QuizQuestion } from '../../core/types/document';
import { useSettingsStore } from '../../core/store/useSettingsStore';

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
    return this.getProvider(this.getSettings().activeProvider);
  }

  loadSettings(): ByokSettings {
    const storeState = useSettingsStore.getState();
    if (storeState.isHydrated) {
      const ai = storeState.settings.ai;
      return {
        activeProvider: ai.activeProvider,
        keys: {
          gemini: ai.providers.gemini.apiKey,
          openai: ai.providers.openai.apiKey,
          claude: ai.providers.claude.apiKey,
        },
        ollamaBaseUrl: ai.providers.ollama.baseUrl,
        models: {
          gemini: ai.providers.gemini.model,
          openai: ai.providers.openai.model,
          claude: ai.providers.claude.model,
          ollama: ai.providers.ollama.model,
        },
      };
    }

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

    // Defaultní nastavení (bez embeddingu tajných klíčů z env do klientského bundlu)
    return {
      activeProvider: 'gemini',
      keys: {
        gemini: '',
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
    const base = this.getSettings();
    this.settings = {
      ...base,
      ...newSettings,
      keys: { ...base.keys, ...newSettings.keys },
      models: { ...base.models, ...newSettings.models },
    };

    const storeState = useSettingsStore.getState();
    if (storeState.isHydrated) {
      void storeState.updateAiFromByok(newSettings);
      return;
    }

    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      /* ignore */
    }
  }

  getSettings(): ByokSettings {
    if (useSettingsStore.getState().isHydrated) {
      return this.loadSettings();
    }
    return { ...this.settings };
  }

  getKeyForProvider(id: AiProviderId): string | undefined {
    const current = this.getSettings();
    return current.keys[id as keyof typeof current.keys];
  }

  getModelForProvider(id: AiProviderId): string | undefined {
    const current = this.getSettings();
    return current.models[id as keyof typeof current.models];
  }

  /**
   * Vygeneruje kompletní materiály s automatickým použitím klíče a modelu pro aktivního poskytovatele
   */
  async generateMaterial(
    prompt: string,
    context?: CurriculumPromptContext,
    options?: AiGenerationOptions
  ): Promise<Record<string, unknown>> {
    const current = this.getSettings();
    const provider = this.getProvider(current.activeProvider);
    const apiKey = options?.apiKey || current.keys[provider.id as keyof typeof current.keys];
    const model = options?.model || current.models[provider.id as keyof typeof current.models];
    const baseUrl = options?.baseUrl || current.ollamaBaseUrl;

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
    const current = this.getSettings();
    const provider = this.getProvider(current.activeProvider);
    const apiKey = options?.apiKey || current.keys[provider.id as keyof typeof current.keys];
    const model = options?.model || current.models[provider.id as keyof typeof current.models];
    const baseUrl = options?.baseUrl || current.ollamaBaseUrl;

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
    const current = this.getSettings();
    const provider = this.getProvider(current.activeProvider);
    const apiKey = options?.apiKey || current.keys[provider.id as keyof typeof current.keys];
    const model = options?.model || current.models[provider.id as keyof typeof current.models];
    const baseUrl = options?.baseUrl || current.ollamaBaseUrl;

    return provider.generateSlideDeck(topic, slideCount, context, {
      ...options,
      apiKey,
      model,
      baseUrl,
    });
  }
}

export const aiManager = new AiManager();
