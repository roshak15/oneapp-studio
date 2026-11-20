import type { AppSettings, AiProviderId } from '../../core/types/workspace';
import { legacyBundleToCanonical } from '../../core/types/legacy';
import type { LectureDeck } from '../../core/types/presentation';
import type { StudyDocument } from '../../core/types/document';
import { createUuid } from '../../core/utils/ids';
import { isSubjectTheme } from '../../shared/theme/subjectTheme';
import { getStorageClient, type StorageClient } from './idbClient';
import { readStorage, STORAGE_KEYS } from './storage';

const BYOK_STORAGE_KEY = 'spse_byok_ai_settings';
const PROJECT_SLOTS_INDEX_KEY = 'spse_project_slots_index';
const PROJECT_SLOT_PREFIX = 'spse_project_slot_';
const LEGACY_SINGLE_PROJECT_KEY = 'spse_saved_project';

export const DEFAULT_SCHOOL_NAME = 'VOŠ a SPŠE Františka Křižíka';

export function createDefaultAppSettings(): AppSettings {
  return {
    id: 'app_settings',
    colorScheme: 'light',
    defaultSubjectTheme: 'os',
    teacherProfile: {
      displayName: '',
      email: '',
      schoolName: DEFAULT_SCHOOL_NAME,
    },
    ai: {
      activeProvider: 'gemini',
      providers: {
        gemini: { apiKey: '', model: 'gemini-2.5-flash' },
        openai: { apiKey: '', model: 'gpt-4o-mini' },
        claude: { apiKey: '', model: 'claude-3-5-sonnet-latest' },
        ollama: { baseUrl: 'http://localhost:11434', model: 'llama3' },
      },
    },
    publish: {
      mode: 'personal_pat',
      githubOwner: 'filiphanel-art',
      githubRepo: 'spse-materialy',
      githubBranch: 'main',
    },
    migratedLegacyFlags: {
      aiUnifiedV2: false,
      localProjectsV2: false,
    },
  };
}

export interface MigrationReport {
  aiMigrated: boolean;
  projectsMigratedCount: number;
  lastOpenedProjectId: string | null;
  errors: string[];
}

function safeParseJson(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function asRecord(val: unknown): Record<string, unknown> | null {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return null;
  return val as Record<string, unknown>;
}

function nonEmptyString(val: unknown): string | undefined {
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : undefined;
}

function isValidProviderId(val: unknown): val is AiProviderId {
  return val === 'gemini' || val === 'openai' || val === 'claude' || val === 'ollama';
}

interface LegacyProjectSlotPayload {
  id: string;
  name: string;
  deck: LectureDeck;
  document: StudyDocument;
  updatedAt: number;
}

function extractLegacyProjectPayload(raw: unknown, fallbackId: string): LegacyProjectSlotPayload | null {
  const obj = asRecord(raw);
  if (!obj) return null;
  const deck = asRecord(obj.deck) as LectureDeck | null;
  const doc = asRecord(obj.document) as StudyDocument | null;
  if (!deck || !doc || !Array.isArray(deck.slides) || !Array.isArray(doc.sections)) {
    return null;
  }
  const id = nonEmptyString(obj.id) || fallbackId;
  const name = nonEmptyString(obj.name) || nonEmptyString(deck.title) || nonEmptyString(doc.title) || 'Migrovaný projekt';
  const updatedAt = typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) ? obj.updatedAt : Date.now();
  return {
    id,
    name,
    deck,
    document: doc,
    updatedAt,
  };
}

async function performLocalMigration(storage: StorageClient): Promise<MigrationReport> {
  const report: MigrationReport = {
    aiMigrated: false,
    projectsMigratedCount: 0,
    lastOpenedProjectId: null,
    errors: [],
  };

  let settings = (await storage.getSettings()) || createDefaultAppSettings();
  let meta = await storage.getWorkspaceMeta();
  if (!meta) {
    meta = {
      id: 'workspace_meta',
      lastOpenedProjectId: null,
      deviceId: createUuid(),
    };
    await storage.saveWorkspaceMeta(meta);
  }

  let settingsChanged = false;

  if (!settings.migratedLegacyFlags.aiUnifiedV2) {
    const legacyGemini = asRecord(safeParseJson(readStorage(STORAGE_KEYS.gemini)));
    const legacyByok = asRecord(safeParseJson(readStorage(BYOK_STORAGE_KEY)));
    const legacyByokKeys = asRecord(legacyByok?.keys);
    const legacyByokModels = asRecord(legacyByok?.models);

    const geminiKey =
      nonEmptyString(legacyByokKeys?.gemini) ||
      nonEmptyString(legacyGemini?.apiKey) ||
      settings.ai.providers.gemini.apiKey;
    const geminiModel =
      nonEmptyString(legacyByokModels?.gemini) ||
      nonEmptyString(legacyGemini?.model) ||
      settings.ai.providers.gemini.model;

    const openaiKey = nonEmptyString(legacyByokKeys?.openai) || settings.ai.providers.openai.apiKey;
    const openaiModel = nonEmptyString(legacyByokModels?.openai) || settings.ai.providers.openai.model;

    const claudeKey = nonEmptyString(legacyByokKeys?.claude) || settings.ai.providers.claude.apiKey;
    const claudeModel = nonEmptyString(legacyByokModels?.claude) || settings.ai.providers.claude.model;

    const ollamaBaseUrl =
      nonEmptyString(legacyByok?.ollamaBaseUrl) || settings.ai.providers.ollama.baseUrl;
    const ollamaModel = nonEmptyString(legacyByokModels?.ollama) || settings.ai.providers.ollama.model;

    const activeProvider = isValidProviderId(legacyByok?.activeProvider)
      ? legacyByok.activeProvider
      : settings.ai.activeProvider;

    const savedColorScheme = readStorage(STORAGE_KEYS.colorScheme);
    const colorScheme =
      savedColorScheme === 'dark' || savedColorScheme === 'light'
        ? savedColorScheme
        : settings.colorScheme;

    const savedSubjectTheme = readStorage(STORAGE_KEYS.subjectTheme);
    const defaultSubjectTheme = isSubjectTheme(savedSubjectTheme)
      ? savedSubjectTheme
      : settings.defaultSubjectTheme;

    const legacyPat =
      nonEmptyString(readStorage('GITHUB_PAT')) ||
      nonEmptyString(readStorage('spse_github_pat')) ||
      settings.publish.personalPat;

    settings = {
      ...settings,
      colorScheme,
      defaultSubjectTheme,
      ai: {
        activeProvider,
        providers: {
          gemini: { apiKey: geminiKey, model: geminiModel },
          openai: { apiKey: openaiKey, model: openaiModel },
          claude: { apiKey: claudeKey, model: claudeModel },
          ollama: { baseUrl: ollamaBaseUrl, model: ollamaModel },
        },
      },
      publish: {
        ...settings.publish,
        ...(legacyPat ? { personalPat: legacyPat } : {}),
      },
      migratedLegacyFlags: {
        ...settings.migratedLegacyFlags,
        aiUnifiedV2: true,
      },
    };
    settingsChanged = true;
    report.aiMigrated = true;
  }

  if (!settings.migratedLegacyFlags.localProjectsV2) {
    const collectedSlots: LegacyProjectSlotPayload[] = [];
    const seenIds = new Set<string>();

    const indexRaw = safeParseJson(readStorage(PROJECT_SLOTS_INDEX_KEY));
    if (Array.isArray(indexRaw)) {
      for (const item of indexRaw) {
        const metaItem = asRecord(item);
        const slotId = nonEmptyString(metaItem?.id);
        if (!slotId || seenIds.has(slotId)) continue;
        try {
          const slotRaw = safeParseJson(readStorage(`${PROJECT_SLOT_PREFIX}${slotId}`));
          const extracted = extractLegacyProjectPayload(slotRaw, slotId);
          if (extracted) {
            seenIds.add(slotId);
            collectedSlots.push(extracted);
          }
        } catch (err) {
          report.errors.push(`Slot ${slotId}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    }

    const legacySingleRaw = safeParseJson(readStorage(LEGACY_SINGLE_PROJECT_KEY));
    const singleExtracted = extractLegacyProjectPayload(legacySingleRaw, 'legacy-default');
    if (singleExtracted && !seenIds.has(singleExtracted.id)) {
      seenIds.add(singleExtracted.id);
      collectedSlots.push(singleExtracted);
    }

    let newestSlot: { workspaceId: string; updatedAt: number } | null = null;

    for (const slot of collectedSlots) {
      try {
        const workspaceId = `migrated-slot-${slot.id}`;
        const bundle = legacyBundleToCanonical({
          id: workspaceId,
          title: slot.name,
          deck: slot.deck,
          document: slot.document,
          ownerUid: 'guest',
          deviceId: meta.deviceId,
          updatedAt: new Date(slot.updatedAt).toISOString(),
          syncStatus: 'local',
        });
        await storage.saveWorkspaceBundle(bundle);
        report.projectsMigratedCount += 1;

        if (!newestSlot || slot.updatedAt > newestSlot.updatedAt) {
          newestSlot = { workspaceId, updatedAt: slot.updatedAt };
        }
      } catch (err) {
        report.errors.push(`Migrace projektu ${slot.id}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    if (!meta.lastOpenedProjectId && newestSlot) {
      meta = {
        ...meta,
        lastOpenedProjectId: newestSlot.workspaceId,
      };
      await storage.saveWorkspaceMeta(meta);
    }

    settings = {
      ...settings,
      migratedLegacyFlags: {
        ...settings.migratedLegacyFlags,
        localProjectsV2: true,
      },
    };
    settingsChanged = true;
  }

  if (settingsChanged) {
    await storage.saveSettings(settings);
  }

  report.lastOpenedProjectId = meta.lastOpenedProjectId;
  return report;
}

let migrationPromise: Promise<MigrationReport> | null = null;

export function runLocalMigration(customStorage?: StorageClient): Promise<MigrationReport> {
  if (customStorage) {
    return performLocalMigration(customStorage);
  }
  if (!migrationPromise) {
    migrationPromise = getStorageClient().then((client) => performLocalMigration(client));
  }
  return migrationPromise;
}

export function resetMigrationForTests(): void {
  migrationPromise = null;
}
