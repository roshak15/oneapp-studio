import { describe, it, expect, beforeEach } from 'vitest';
import { AiManager } from '../features/ai/AiManager';
import { GeminiProvider } from '../features/ai/providers/GeminiProvider';
import { OpenAiProvider } from '../features/ai/providers/OpenAiProvider';
import { ClaudeProvider } from '../features/ai/providers/ClaudeProvider';
import { OllamaProvider } from '../features/ai/providers/OllamaProvider';

describe('Pluggable AI API Interface (M4 / R2)', () => {
  let aiManager: AiManager;

  beforeEach(() => {
    // Clear localStorage for clean test state
    if (typeof window !== 'undefined') {
      window.localStorage.clear();
    }
    aiManager = new AiManager();
  });

  describe('Provider Registry & Models', () => {
    it('registers all 4 core providers (Gemini, OpenAI, Claude, Ollama)', () => {
      const providers = aiManager.getAllProviders();
      const ids = providers.map((p) => p.id);
      expect(ids).toContain('gemini');
      expect(ids).toContain('openai');
      expect(ids).toContain('claude');
      expect(ids).toContain('ollama');
    });

    it('GeminiProvider lists Gemini 2.5 and 2.0 models', () => {
      const gemini = new GeminiProvider();
      const models = gemini.getAvailableModels();
      const modelIds = models.map((m) => m.id);
      expect(modelIds).toContain('gemini-2.5-flash');
      expect(modelIds).toContain('gemini-2.5-pro');
      expect(modelIds).toContain('gemini-2.0-flash');
    });

    it('OpenAiProvider lists GPT-4o models', () => {
      const openai = new OpenAiProvider();
      const models = openai.getAvailableModels();
      const modelIds = models.map((m) => m.id);
      expect(modelIds).toContain('gpt-4o');
      expect(modelIds).toContain('gpt-4o-mini');
    });

    it('ClaudeProvider lists Claude 3.5 models', () => {
      const claude = new ClaudeProvider();
      const models = claude.getAvailableModels();
      const modelIds = models.map((m) => m.id);
      expect(modelIds).toContain('claude-3-5-sonnet-latest');
      expect(modelIds).toContain('claude-3-5-haiku-latest');
    });

    it('OllamaProvider lists local models (Llama 3, Mistral, Qwen)', () => {
      const ollama = new OllamaProvider();
      const models = ollama.getAvailableModels();
      const modelIds = models.map((m) => m.id);
      expect(modelIds).toContain('llama3');
      expect(modelIds).toContain('mistral');
      expect(modelIds).toContain('qwen2.5');
    });
  });

  describe('BYOK Settings & Persistence', () => {
    it('saves and restores API keys in localStorage', () => {
      aiManager.saveSettings({
        activeProvider: 'openai',
        keys: {
          openai: 'sk-test-secret-12345',
          claude: 'sk-ant-test-67890',
        },
      });

      const restored = aiManager.getSettings();
      expect(restored.activeProvider).toBe('openai');
      expect(restored.keys.openai).toBe('sk-test-secret-12345');
      expect(restored.keys.claude).toBe('sk-ant-test-67890');
    });

    it('retrieves active provider based on saved settings', () => {
      aiManager.saveSettings({ activeProvider: 'claude' });
      const active = aiManager.getActiveProvider();
      expect(active.id).toBe('claude');
      expect(active.name).toBe('Anthropic Claude');
    });
  });

  describe('Provider Validation & Error Handling', () => {
    it('throws meaningful error if API key is missing for cloud providers', async () => {
      const gemini = new GeminiProvider();
      await expect(gemini.generateMaterial('test topic', undefined, { apiKey: '' })).rejects.toThrow(
        /Chybí API klíč/
      );

      const openai = new OpenAiProvider();
      await expect(openai.generateQuestions('test', 5, undefined, { apiKey: '' })).rejects.toThrow(
        /Chybí API klíč/
      );

      const claude = new ClaudeProvider();
      await expect(claude.generateSlideDeck('test', 8, undefined, { apiKey: '' })).rejects.toThrow(
        /Chybí API klíč/
      );
    });
  });
});
