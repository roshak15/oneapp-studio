import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  CurriculumPlan,
} from '../../core/types/curriculum';
import type {
  LessonDocument,
  PresentationDeck,
  QuizBank,
  SourceMaterial,
} from '../../core/types/content';
import type {
  AppSettings,
  ProjectWorkspace,
  SyncOutboxItem,
  WorkspaceBundle,
  WorkspaceMeta,
  WorkspaceSummary,
} from '../../core/types/workspace';
import { createUuid } from '../../core/utils/ids';
import { isIndexedDbAvailable } from '../../core/utils/browserEnv';

export const DB_NAME = 'oneapp_krz_v2';
export const DB_VERSION = 1;

interface OneAppDbSchema extends DBSchema {
  workspaces: {
    key: string;
    value: ProjectWorkspace;
    indexes: {
      'by-updatedAt': string;
      'by-ownerUid': string;
      'by-syncStatus': string;
    };
  };
  sources: {
    key: string;
    value: SourceMaterial;
    indexes: {
      'by-projectId': string;
    };
  };
  documents: {
    key: string;
    value: LessonDocument;
    indexes: {
      'by-projectId': string;
    };
  };
  decks: {
    key: string;
    value: PresentationDeck;
    indexes: {
      'by-projectId': string;
    };
  };
  quizBanks: {
    key: string;
    value: QuizBank;
    indexes: {
      'by-projectId': string;
    };
  };
  plans: {
    key: string;
    value: CurriculumPlan;
    indexes: {
      'by-classCode': string;
    };
  };
  settings: {
    key: string;
    value: AppSettings | WorkspaceMeta;
  };
  syncOutbox: {
    key: string;
    value: SyncOutboxItem;
    indexes: {
      'by-createdAt': string;
      'by-entityId': string;
    };
  };
}

export interface StorageClient {
  readonly kind: 'indexeddb' | 'memory';
  saveWorkspaceBundle(bundle: WorkspaceBundle): Promise<void>;
  loadWorkspaceBundle(workspaceId: string): Promise<WorkspaceBundle | null>;
  listWorkspaces(): Promise<WorkspaceSummary[]>;
  deleteWorkspace(
    workspaceId: string,
    options?: { soft?: boolean; enqueueOutbox?: boolean }
  ): Promise<void>;
  getSettings(): Promise<AppSettings | null>;
  saveSettings(settings: AppSettings): Promise<void>;
  getWorkspaceMeta(): Promise<WorkspaceMeta | null>;
  saveWorkspaceMeta(meta: WorkspaceMeta): Promise<void>;
  listPlans(): Promise<CurriculumPlan[]>;
  savePlan(plan: CurriculumPlan): Promise<void>;
  deletePlan(planId: string): Promise<void>;
  listOutbox(): Promise<SyncOutboxItem[]>;
  enqueueOutbox(item: SyncOutboxItem): Promise<void>;
  upsertCoalescedOutboxItem?(item: SyncOutboxItem): Promise<void>;
  removeOutbox(id: string): Promise<void>;
}

function cloneData<T>(value: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

function buildWorkspaceSummary(
  workspace: ProjectWorkspace,
  doc?: LessonDocument,
  decks?: PresentationDeck[],
  quizBank?: QuizBank
): WorkspaceSummary {
  const legacySlides = workspace.legacySnapshot?.deck.slides.length;
  const legacySections = workspace.legacySnapshot?.document.sections.length;
  const legacyQuestions = workspace.legacySnapshot?.document.quiz_bank?.length;

  const slidesCount =
    decks && decks.length > 0
      ? decks.reduce((sum, deck) => sum + deck.slides.length, 0)
      : (legacySlides ?? 0);
  const sectionsCount = legacySections ?? doc?.sections.length ?? 0;
  const questionsCount = legacyQuestions ?? quizBank?.questions.length ?? 0;

  return {
    id: workspace.id,
    title: workspace.title,
    subjectTheme: workspace.subjectTheme,
    authors: [...workspace.authors],
    tags: [...workspace.tags],
    curriculumRefs: cloneData(workspace.curriculumRefs),
    slidesCount,
    sectionsCount,
    questionsCount,
    sync: cloneData(workspace.sync),
  };
}

class IndexedDbStorageDriver implements StorageClient {
  readonly kind = 'indexeddb' as const;
  private db: IDBPDatabase<OneAppDbSchema>;

  constructor(db: IDBPDatabase<OneAppDbSchema>) {
    this.db = db;
  }

  async saveWorkspaceBundle(bundle: WorkspaceBundle): Promise<void> {
    const tx = this.db.transaction(
      ['workspaces', 'sources', 'documents', 'decks', 'quizBanks'],
      'readwrite'
    );
    await tx.objectStore('workspaces').put(cloneData(bundle.workspace));
    await tx.objectStore('documents').put(cloneData(bundle.document));

    // Prune stale decks whose IDs are no longer part of bundle.decks
    const deckStore = tx.objectStore('decks');
    const existingDecks = await deckStore.index('by-projectId').getAll(bundle.workspace.id);
    const keepDeckIds = new Set(bundle.decks.map((d) => d.id));
    for (const existingDeck of existingDecks) {
      if (!keepDeckIds.has(existingDeck.id)) {
        await deckStore.delete(existingDeck.id);
      }
    }

    for (const deck of bundle.decks) {
      await deckStore.put(cloneData(deck));
    }
    if (bundle.quizBank) {
      await tx.objectStore('quizBanks').put(cloneData(bundle.quizBank));
    }
    if (bundle.sourceMaterial) {
      await tx.objectStore('sources').put(cloneData(bundle.sourceMaterial));
    }
    await tx.done;
  }

  async loadWorkspaceBundle(workspaceId: string): Promise<WorkspaceBundle | null> {
    const tx = this.db.transaction(
      ['workspaces', 'sources', 'documents', 'decks', 'quizBanks'],
      'readonly'
    );
    const workspace = await tx.objectStore('workspaces').get(workspaceId);
    if (!workspace || workspace.sync.deletedAt) {
      await tx.done;
      return null;
    }

    const docs = await tx.objectStore('documents').index('by-projectId').getAll(workspaceId);
    const decks = await tx.objectStore('decks').index('by-projectId').getAll(workspaceId);
    const quizBanks = await tx.objectStore('quizBanks').index('by-projectId').getAll(workspaceId);
    const sources = await tx.objectStore('sources').index('by-projectId').getAll(workspaceId);
    await tx.done;

    const primaryDoc =
      docs.find((d) => workspace.documentIds.includes(d.id)) ||
      docs[0] ||
      createFallbackDocument(workspace);
    const orderedDecks =
      decks.length > 0
        ? decks.sort((a, b) => a.lessonPartIndex - b.lessonPartIndex)
        : [];
    const quizBank =
      quizBanks.find((q) => q.id === workspace.quizBankId) || quizBanks[0];
    const sourceMaterial =
      sources.find((s) => workspace.sourceIds.includes(s.id)) || sources[0];

    return {
      workspace,
      document: primaryDoc,
      decks: orderedDecks,
      ...(quizBank ? { quizBank } : {}),
      ...(sourceMaterial ? { sourceMaterial } : {}),
    };
  }

  async listWorkspaces(): Promise<WorkspaceSummary[]> {
    const tx = this.db.transaction(['workspaces', 'documents', 'decks', 'quizBanks'], 'readonly');
    const allWorkspaces = await tx.objectStore('workspaces').getAll();
    const allDocs = await tx.objectStore('documents').getAll();
    const allDecks = await tx.objectStore('decks').getAll();
    const allQuizzes = await tx.objectStore('quizBanks').getAll();
    await tx.done;

    const docsByProject = new Map<string, LessonDocument>();
    for (const d of allDocs) docsByProject.set(d.projectId, d);

    const decksByProject = new Map<string, PresentationDeck[]>();
    for (const dk of allDecks) {
      const list = decksByProject.get(dk.projectId) || [];
      list.push(dk);
      decksByProject.set(dk.projectId, list);
    }

    const quizzesByProject = new Map<string, QuizBank>();
    for (const q of allQuizzes) quizzesByProject.set(q.projectId, q);

    return allWorkspaces
      .filter((w) => !w.sync.deletedAt)
      .sort((a, b) => b.sync.updatedAt.localeCompare(a.sync.updatedAt))
      .map((w) =>
        buildWorkspaceSummary(
          w,
          docsByProject.get(w.id),
          decksByProject.get(w.id),
          quizzesByProject.get(w.id)
        )
      );
  }

  async deleteWorkspace(
    workspaceId: string,
    options?: { soft?: boolean; enqueueOutbox?: boolean }
  ): Promise<void> {
    const existing = await this.db.get('workspaces', workspaceId);
    if (!existing) return;

    const shouldSoftDelete =
      options?.soft ?? existing.sync.baseRevision > 0;

    if (shouldSoftDelete) {
      const now = new Date().toISOString();
      const updated: ProjectWorkspace = {
        ...existing,
        sync: {
          ...existing.sync,
          deletedAt: now,
          updatedAt: now,
          localRevision: existing.sync.localRevision + 1,
        },
      };
      const tx = this.db.transaction(['workspaces', 'syncOutbox'], 'readwrite');
      await tx.objectStore('workspaces').put(updated);
      if (options?.enqueueOutbox) {
        const outboxStore = tx.objectStore('syncOutbox');
        const existingOutbox = await outboxStore.index('by-entityId').getAll(workspaceId);
        for (const entry of existingOutbox) {
          if (entry.entityType === 'workspace') {
            await outboxStore.delete(entry.id);
          }
        }
        await outboxStore.put({
          id: createUuid(),
          entityType: 'workspace',
          entityId: workspaceId,
          workspaceId,
          operation: 'DELETE',
          payload: { id: workspaceId, deletedAt: now },
          createdAt: now,
          retryCount: 0,
        });
      }
      await tx.done;
      return;
    }

    const tx = this.db.transaction(
      ['workspaces', 'sources', 'documents', 'decks', 'quizBanks'],
      'readwrite'
    );
    await tx.objectStore('workspaces').delete(workspaceId);

    const deleteByProject = async (
      storeName: 'sources' | 'documents' | 'decks' | 'quizBanks'
    ) => {
      const store = tx.objectStore(storeName);
      const keys = await store.index('by-projectId').getAllKeys(workspaceId);
      for (const k of keys) {
        await store.delete(k);
      }
    };

    await deleteByProject('sources');
    await deleteByProject('documents');
    await deleteByProject('decks');
    await deleteByProject('quizBanks');
    await tx.done;
  }

  async getSettings(): Promise<AppSettings | null> {
    const entry = await this.db.get('settings', 'app_settings');
    if (!entry || entry.id !== 'app_settings') return null;
    return entry as AppSettings;
  }

  async saveSettings(settings: AppSettings): Promise<void> {
    await this.db.put('settings', cloneData(settings));
  }

  async getWorkspaceMeta(): Promise<WorkspaceMeta | null> {
    const entry = await this.db.get('settings', 'workspace_meta');
    if (!entry || entry.id !== 'workspace_meta') return null;
    return entry as WorkspaceMeta;
  }

  async saveWorkspaceMeta(meta: WorkspaceMeta): Promise<void> {
    await this.db.put('settings', cloneData(meta));
  }

  async listPlans(): Promise<CurriculumPlan[]> {
    return this.db.getAll('plans');
  }

  async savePlan(plan: CurriculumPlan): Promise<void> {
    await this.db.put('plans', cloneData(plan));
  }

  async deletePlan(planId: string): Promise<void> {
    await this.db.delete('plans', planId);
  }

  async listOutbox(): Promise<SyncOutboxItem[]> {
    return this.db.getAllFromIndex('syncOutbox', 'by-createdAt');
  }

  async enqueueOutbox(item: SyncOutboxItem): Promise<void> {
    await this.db.put('syncOutbox', cloneData(item));
  }

  async upsertCoalescedOutboxItem(item: SyncOutboxItem): Promise<void> {
    const tx = this.db.transaction('syncOutbox', 'readwrite');
    const store = tx.objectStore('syncOutbox');
    const matching = await store.index('by-entityId').getAll(item.entityId);
    const sameType = matching.filter((entry) => entry.entityType === item.entityType);

    if (item.operation === 'DELETE') {
      for (const existing of sameType) {
        await store.delete(existing.id);
      }
      await store.put(cloneData(item));
      await tx.done;
      return;
    }

    const existingUpsert = sameType.find((entry) => entry.operation === 'UPSERT');
    if (existingUpsert) {
      const nextId =
        item.id && item.id !== existingUpsert.id ? item.id : createUuid();
      await store.delete(existingUpsert.id);
      await store.put(
        cloneData({
          ...existingUpsert,
          id: nextId,
          workspaceId: item.workspaceId ?? existingUpsert.workspaceId,
          payload: item.payload,
          createdAt: item.createdAt,
          retryCount: 0,
          lastError: undefined,
          nextRetryAt: undefined,
        })
      );
      await tx.done;
      return;
    }

    await store.put(cloneData(item));
    await tx.done;
  }

  async removeOutbox(id: string): Promise<void> {
    await this.db.delete('syncOutbox', id);
  }
}

function createFallbackDocument(workspace: ProjectWorkspace): LessonDocument {
  return {
    id: workspace.documentIds[0] || createUuid(),
    projectId: workspace.id,
    title: workspace.title,
    summary: '',
    learningObjectives: [],
    sections: [],
    citationIds: [],
    sync: cloneData(workspace.sync),
  };
}

export function createInMemoryStorageDriver(): StorageClient {
  const workspaces = new Map<string, ProjectWorkspace>();
  const sources = new Map<string, SourceMaterial>();
  const documents = new Map<string, LessonDocument>();
  const decks = new Map<string, PresentationDeck>();
  const quizBanks = new Map<string, QuizBank>();
  const plans = new Map<string, CurriculumPlan>();
  const settingsMap = new Map<string, AppSettings | WorkspaceMeta>();
  const outbox = new Map<string, SyncOutboxItem>();

  return {
    kind: 'memory',

    async saveWorkspaceBundle(bundle: WorkspaceBundle): Promise<void> {
      const cloned = cloneData(bundle);
      workspaces.set(cloned.workspace.id, cloned.workspace);
      documents.set(cloned.document.id, cloned.document);

      const keepDeckIds = new Set(cloned.decks.map((d) => d.id));
      for (const [deckId, existingDeck] of decks.entries()) {
        if (existingDeck.projectId === cloned.workspace.id && !keepDeckIds.has(deckId)) {
          decks.delete(deckId);
        }
      }

      for (const deck of cloned.decks) {
        decks.set(deck.id, deck);
      }
      if (cloned.quizBank) {
        quizBanks.set(cloned.quizBank.id, cloned.quizBank);
      }
      if (cloned.sourceMaterial) {
        sources.set(cloned.sourceMaterial.id, cloned.sourceMaterial);
      }
    },

    async loadWorkspaceBundle(workspaceId: string): Promise<WorkspaceBundle | null> {
      const workspace = workspaces.get(workspaceId);
      if (!workspace || workspace.sync.deletedAt) return null;

      const projectDocs = Array.from(documents.values()).filter((d) => d.projectId === workspaceId);
      const projectDecks = Array.from(decks.values())
        .filter((d) => d.projectId === workspaceId)
        .sort((a, b) => a.lessonPartIndex - b.lessonPartIndex);
      const projectQuizzes = Array.from(quizBanks.values()).filter((q) => q.projectId === workspaceId);
      const projectSources = Array.from(sources.values()).filter((s) => s.projectId === workspaceId);

      const primaryDoc =
        projectDocs.find((d) => workspace.documentIds.includes(d.id)) ||
        projectDocs[0] ||
        createFallbackDocument(workspace);
      const quizBank =
        projectQuizzes.find((q) => q.id === workspace.quizBankId) || projectQuizzes[0];
      const sourceMaterial =
        projectSources.find((s) => workspace.sourceIds.includes(s.id)) || projectSources[0];

      return cloneData({
        workspace,
        document: primaryDoc,
        decks: projectDecks,
        ...(quizBank ? { quizBank } : {}),
        ...(sourceMaterial ? { sourceMaterial } : {}),
      });
    },

    async listWorkspaces(): Promise<WorkspaceSummary[]> {
      return Array.from(workspaces.values())
        .filter((w) => !w.sync.deletedAt)
        .sort((a, b) => b.sync.updatedAt.localeCompare(a.sync.updatedAt))
        .map((w) => {
          const doc = Array.from(documents.values()).find((d) => d.projectId === w.id);
          const dk = Array.from(decks.values()).filter((d) => d.projectId === w.id);
          const qb = Array.from(quizBanks.values()).find((q) => q.projectId === w.id);
          return buildWorkspaceSummary(w, doc, dk, qb);
        });
    },

    async deleteWorkspace(
      workspaceId: string,
      options?: { soft?: boolean; enqueueOutbox?: boolean }
    ): Promise<void> {
      const existing = workspaces.get(workspaceId);
      if (!existing) return;

      const shouldSoftDelete =
        options?.soft ?? existing.sync.baseRevision > 0;

      if (shouldSoftDelete) {
        const now = new Date().toISOString();
        workspaces.set(workspaceId, {
          ...existing,
          sync: {
            ...existing.sync,
            deletedAt: now,
            updatedAt: now,
            localRevision: existing.sync.localRevision + 1,
          },
        });
        if (options?.enqueueOutbox) {
          for (const [entryId, entry] of outbox.entries()) {
            if (entry.entityType === 'workspace' && entry.entityId === workspaceId) {
              outbox.delete(entryId);
            }
          }
          const outboxId = createUuid();
          outbox.set(outboxId, {
            id: outboxId,
            entityType: 'workspace',
            entityId: workspaceId,
            workspaceId,
            operation: 'DELETE',
            payload: { id: workspaceId, deletedAt: now },
            createdAt: now,
            retryCount: 0,
          });
        }
        return;
      }

      workspaces.delete(workspaceId);
      for (const [k, v] of sources) if (v.projectId === workspaceId) sources.delete(k);
      for (const [k, v] of documents) if (v.projectId === workspaceId) documents.delete(k);
      for (const [k, v] of decks) if (v.projectId === workspaceId) decks.delete(k);
      for (const [k, v] of quizBanks) if (v.projectId === workspaceId) quizBanks.delete(k);
    },

    async getSettings(): Promise<AppSettings | null> {
      const entry = settingsMap.get('app_settings');
      if (!entry || entry.id !== 'app_settings') return null;
      return cloneData(entry as AppSettings);
    },

    async saveSettings(settings: AppSettings): Promise<void> {
      settingsMap.set('app_settings', cloneData(settings));
    },

    async getWorkspaceMeta(): Promise<WorkspaceMeta | null> {
      const entry = settingsMap.get('workspace_meta');
      if (!entry || entry.id !== 'workspace_meta') return null;
      return cloneData(entry as WorkspaceMeta);
    },

    async saveWorkspaceMeta(meta: WorkspaceMeta): Promise<void> {
      settingsMap.set('workspace_meta', cloneData(meta));
    },

    async listPlans(): Promise<CurriculumPlan[]> {
      return cloneData(Array.from(plans.values()));
    },

    async savePlan(plan: CurriculumPlan): Promise<void> {
      plans.set(plan.id, cloneData(plan));
    },

    async deletePlan(planId: string): Promise<void> {
      plans.delete(planId);
    },

    async listOutbox(): Promise<SyncOutboxItem[]> {
      return cloneData(
        Array.from(outbox.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      );
    },

    async enqueueOutbox(item: SyncOutboxItem): Promise<void> {
      outbox.set(item.id, cloneData(item));
    },

    async upsertCoalescedOutboxItem(item: SyncOutboxItem): Promise<void> {
      const sameEntity = Array.from(outbox.values()).filter(
        (entry) => entry.entityId === item.entityId && entry.entityType === item.entityType
      );

      if (item.operation === 'DELETE') {
        for (const existing of sameEntity) {
          outbox.delete(existing.id);
        }
        outbox.set(item.id, cloneData(item));
        return;
      }

      const existingUpsert = sameEntity.find((entry) => entry.operation === 'UPSERT');
      if (existingUpsert) {
        const nextId =
          item.id && item.id !== existingUpsert.id ? item.id : createUuid();
        outbox.delete(existingUpsert.id);
        outbox.set(
          nextId,
          cloneData({
            ...existingUpsert,
            id: nextId,
            workspaceId: item.workspaceId ?? existingUpsert.workspaceId,
            payload: item.payload,
            createdAt: item.createdAt,
            retryCount: 0,
            lastError: undefined,
            nextRetryAt: undefined,
          })
        );
        return;
      }

      outbox.set(item.id, cloneData(item));
    },

    async removeOutbox(id: string): Promise<void> {
      outbox.delete(id);
    },
  };
}

let clientPromise: Promise<StorageClient> | null = null;
let overrideDriver: StorageClient | null = null;
let detectedBackendKind: 'indexeddb' | 'memory' = 'memory';

async function initStorageClient(): Promise<StorageClient> {
  if (overrideDriver) {
    detectedBackendKind = overrideDriver.kind;
    return overrideDriver;
  }

  if (!isIndexedDbAvailable()) {
    detectedBackendKind = 'memory';
    return createInMemoryStorageDriver();
  }

  try {
    const db = await openDB<OneAppDbSchema>(DB_NAME, DB_VERSION, {
      upgrade(database) {
        if (!database.objectStoreNames.contains('workspaces')) {
          const wsStore = database.createObjectStore('workspaces', { keyPath: 'id' });
          wsStore.createIndex('by-updatedAt', 'sync.updatedAt');
          wsStore.createIndex('by-ownerUid', 'sync.ownerUid');
          wsStore.createIndex('by-syncStatus', 'sync.syncStatus');
        }
        if (!database.objectStoreNames.contains('sources')) {
          const srcStore = database.createObjectStore('sources', { keyPath: 'id' });
          srcStore.createIndex('by-projectId', 'projectId');
        }
        if (!database.objectStoreNames.contains('documents')) {
          const docStore = database.createObjectStore('documents', { keyPath: 'id' });
          docStore.createIndex('by-projectId', 'projectId');
        }
        if (!database.objectStoreNames.contains('decks')) {
          const deckStore = database.createObjectStore('decks', { keyPath: 'id' });
          deckStore.createIndex('by-projectId', 'projectId');
        }
        if (!database.objectStoreNames.contains('quizBanks')) {
          const qbStore = database.createObjectStore('quizBanks', { keyPath: 'id' });
          qbStore.createIndex('by-projectId', 'projectId');
        }
        if (!database.objectStoreNames.contains('plans')) {
          const planStore = database.createObjectStore('plans', { keyPath: 'id' });
          planStore.createIndex('by-classCode', 'classCode');
        }
        if (!database.objectStoreNames.contains('settings')) {
          database.createObjectStore('settings', { keyPath: 'id' });
        }
        if (!database.objectStoreNames.contains('syncOutbox')) {
          const outboxStore = database.createObjectStore('syncOutbox', { keyPath: 'id' });
          outboxStore.createIndex('by-createdAt', 'createdAt');
          outboxStore.createIndex('by-entityId', 'entityId');
        }
      },
    });
    detectedBackendKind = 'indexeddb';
    return new IndexedDbStorageDriver(db);
  } catch (err) {
    console.warn('IndexedDB není dostupné, přepínám na paměťový fallback:', err);
    detectedBackendKind = 'memory';
    return createInMemoryStorageDriver();
  }
}

export function getStorageClient(): Promise<StorageClient> {
  if (overrideDriver) {
    detectedBackendKind = overrideDriver.kind;
    return Promise.resolve(overrideDriver);
  }
  if (!clientPromise) {
    clientPromise = initStorageClient();
  }
  return clientPromise;
}

export function getStorageBackendKind(): 'indexeddb' | 'memory' {
  return detectedBackendKind;
}

export function setStorageDriverForTests(driver: StorageClient | null): void {
  overrideDriver = driver;
  clientPromise = null;
  detectedBackendKind = driver ? driver.kind : 'memory';
}

export function resetStorageClientForTests(): void {
  overrideDriver = null;
  clientPromise = null;
  detectedBackendKind = 'memory';
}

export async function saveWorkspaceBundle(bundle: WorkspaceBundle): Promise<void> {
  const client = await getStorageClient();
  await client.saveWorkspaceBundle(bundle);
}

export async function loadWorkspaceBundle(workspaceId: string): Promise<WorkspaceBundle | null> {
  const client = await getStorageClient();
  return client.loadWorkspaceBundle(workspaceId);
}

export async function listWorkspaces(): Promise<WorkspaceSummary[]> {
  const client = await getStorageClient();
  return client.listWorkspaces();
}

export async function deleteWorkspace(
  workspaceId: string,
  options?: { soft?: boolean; enqueueOutbox?: boolean }
): Promise<void> {
  const client = await getStorageClient();
  await client.deleteWorkspace(workspaceId, options);
}

export async function getStoredAppSettings(): Promise<AppSettings | null> {
  const client = await getStorageClient();
  return client.getSettings();
}

export async function saveStoredAppSettings(settings: AppSettings): Promise<void> {
  const client = await getStorageClient();
  await client.saveSettings(settings);
}

export async function getWorkspaceMeta(): Promise<WorkspaceMeta | null> {
  const client = await getStorageClient();
  return client.getWorkspaceMeta();
}

export async function saveWorkspaceMeta(meta: WorkspaceMeta): Promise<void> {
  const client = await getStorageClient();
  await client.saveWorkspaceMeta(meta);
}

export async function listCurriculumPlans(): Promise<CurriculumPlan[]> {
  const client = await getStorageClient();
  return client.listPlans();
}

export async function saveCurriculumPlan(plan: CurriculumPlan): Promise<void> {
  const client = await getStorageClient();
  await client.savePlan(plan);
}

export async function deleteCurriculumPlan(planId: string): Promise<void> {
  const client = await getStorageClient();
  await client.deletePlan(planId);
}

export async function upsertCoalescedOutboxItem(item: SyncOutboxItem): Promise<void> {
  const client = await getStorageClient();
  if (typeof client.upsertCoalescedOutboxItem === 'function') {
    await client.upsertCoalescedOutboxItem(item);
    return;
  }
  const existing = await client.listOutbox();
  const matching = existing.filter(
    (entry) => entry.entityId === item.entityId && entry.entityType === item.entityType
  );
  if (item.operation === 'DELETE') {
    for (const entry of matching) {
      await client.removeOutbox(entry.id);
    }
    await client.enqueueOutbox(item);
    return;
  }
  const existingUpsert = matching.find((entry) => entry.operation === 'UPSERT');
  if (existingUpsert) {
    const nextId =
      item.id && item.id !== existingUpsert.id ? item.id : createUuid();
    await client.removeOutbox(existingUpsert.id);
    await client.enqueueOutbox({
      ...existingUpsert,
      id: nextId,
      workspaceId: item.workspaceId ?? existingUpsert.workspaceId,
      payload: item.payload,
      createdAt: item.createdAt,
      retryCount: 0,
      lastError: undefined,
      nextRetryAt: undefined,
    });
    return;
  }
  await client.enqueueOutbox(item);
}
