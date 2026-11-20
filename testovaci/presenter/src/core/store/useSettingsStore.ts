import { create } from 'zustand';
import type { AiProviderId, AppSettings } from '../types/workspace';
import {
  applyColorScheme,
  applySubjectTheme,
  type SubjectTheme,
} from '../../shared/theme/subjectTheme';
import {
  getStorageClient,
  saveStoredAppSettings,
} from '../../services/storage/idbClient';
import { createDefaultAppSettings } from '../../services/storage/localMigration';
import type { ByokSettings } from '../../features/ai/types';

interface SettingsState {
  settings: AppSettings;
  isHydrated: boolean;
  isSaving: boolean;
  hydrateSettings: () => Promise<AppSettings>;
  updateSettings: (
    updater: Partial<AppSettings> | ((prev: AppSettings) => AppSettings)
  ) => Promise<void>;
  setColorScheme: (scheme: AppSettings['colorScheme']) => Promise<void>;
  setSubjectTheme: (theme: SubjectTheme) => Promise<void>;
  setActiveAiProvider: (provider: AiProviderId) => Promise<void>;
  updateAiProviderConfig: (
    provider: AiProviderId,
    patch: { apiKey?: string; model?: string; baseUrl?: string }
  ) => Promise<void>;
  updateAiFromByok: (partial: Partial<ByokSettings>) => Promise<void>;
  updatePublishConfig: (patch: Partial<AppSettings['publish']>) => Promise<void>;
  updateTeacherProfile: (patch: Partial<AppSettings['teacherProfile']>) => Promise<void>;
  clearAiKey: (provider: Exclude<AiProviderId, 'ollama'>) => Promise<void>;
  resetSettingsForTests: () => void;
}

function applyThemePreferencesToDom(settings: AppSettings): void {
  if (typeof window === 'undefined' || typeof window.document === 'undefined') return;
  const resolvedScheme =
    settings.colorScheme === 'system'
      ? window.matchMedia?.('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
      : settings.colorScheme;
  applyColorScheme(resolvedScheme, false);
  applySubjectTheme(settings.defaultSubjectTheme, false);
}

async function persistSettings(next: AppSettings, set: (s: Partial<SettingsState>) => void): Promise<void> {
  set({ settings: next, isSaving: true });
  applyThemePreferencesToDom(next);
  try {
    await saveStoredAppSettings(next);
  } finally {
    set({ isSaving: false });
  }
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: createDefaultAppSettings(),
  isHydrated: false,
  isSaving: false,

  hydrateSettings: async () => {
    const client = await getStorageClient();
    const stored = (await client.getSettings()) || createDefaultAppSettings();
    applyThemePreferencesToDom(stored);
    set({ settings: stored, isHydrated: true });
    return stored;
  },

  updateSettings: async (updater) => {
    const prev = get().settings;
    const next = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
    await persistSettings(next, set);
  },

  setColorScheme: async (colorScheme) => {
    const prev = get().settings;
    await persistSettings({ ...prev, colorScheme }, set);
  },

  setSubjectTheme: async (defaultSubjectTheme) => {
    const prev = get().settings;
    await persistSettings({ ...prev, defaultSubjectTheme }, set);
  },

  setActiveAiProvider: async (activeProvider) => {
    const prev = get().settings;
    await persistSettings(
      {
        ...prev,
        ai: {
          ...prev.ai,
          activeProvider,
        },
      },
      set
    );
  },

  updateAiProviderConfig: async (provider, patch) => {
    const prev = get().settings;
    const currentProviders = prev.ai.providers;
    const nextProviders =
      provider === 'ollama'
        ? {
            ...currentProviders,
            ollama: {
              baseUrl: patch.baseUrl ?? currentProviders.ollama.baseUrl,
              model: patch.model ?? currentProviders.ollama.model,
            },
          }
        : {
            ...currentProviders,
            [provider]: {
              apiKey: patch.apiKey ?? currentProviders[provider].apiKey,
              model: patch.model ?? currentProviders[provider].model,
            },
          };

    await persistSettings(
      {
        ...prev,
        ai: {
          ...prev.ai,
          providers: nextProviders,
        },
      },
      set
    );
  },

  updateAiFromByok: async (partial) => {
    const prev = get().settings;
    const nextProviders = {
      gemini: {
        apiKey: partial.keys?.gemini ?? prev.ai.providers.gemini.apiKey,
        model: partial.models?.gemini ?? prev.ai.providers.gemini.model,
      },
      openai: {
        apiKey: partial.keys?.openai ?? prev.ai.providers.openai.apiKey,
        model: partial.models?.openai ?? prev.ai.providers.openai.model,
      },
      claude: {
        apiKey: partial.keys?.claude ?? prev.ai.providers.claude.apiKey,
        model: partial.models?.claude ?? prev.ai.providers.claude.model,
      },
      ollama: {
        baseUrl: partial.ollamaBaseUrl ?? prev.ai.providers.ollama.baseUrl,
        model: partial.models?.ollama ?? prev.ai.providers.ollama.model,
      },
    };
    await persistSettings(
      {
        ...prev,
        ai: {
          activeProvider: partial.activeProvider ?? prev.ai.activeProvider,
          providers: nextProviders,
        },
      },
      set
    );
  },

  updatePublishConfig: async (patch) => {
    const prev = get().settings;
    await persistSettings(
      {
        ...prev,
        publish: {
          ...prev.publish,
          ...patch,
        },
      },
      set
    );
  },

  updateTeacherProfile: async (patch) => {
    const prev = get().settings;
    await persistSettings(
      {
        ...prev,
        teacherProfile: {
          ...prev.teacherProfile,
          ...patch,
        },
      },
      set
    );
  },

  clearAiKey: async (provider) => {
    const prev = get().settings;
    await persistSettings(
      {
        ...prev,
        ai: {
          ...prev.ai,
          providers: {
            ...prev.ai.providers,
            [provider]: {
              ...prev.ai.providers[provider],
              apiKey: '',
            },
          },
        },
      },
      set
    );
  },

  resetSettingsForTests: () => {
    set({
      settings: createDefaultAppSettings(),
      isHydrated: false,
      isSaving: false,
    });
  },
}));
