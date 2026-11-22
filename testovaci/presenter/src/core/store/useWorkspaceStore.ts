import { create } from 'zustand';
import type { LectureDeck } from '../types/presentation';
import type { StudyDocument } from '../types/document';
import type { CurriculumRef } from '../types/curriculum';
import type {
  LessonDocument,
  PresentationDeck,
  QuizBank,
  SourceMaterial,
} from '../types/content';
import {
  canonicalDeckToLegacy,
  canonicalToLegacyBundle,
  createSyncMetadata,
  legacyBundleToCanonical,
  legacySlideToCanonical,
} from '../types/legacy';
import type {
  ProjectWorkspace,
  WorkspaceBundle,
  WorkspaceMeta,
} from '../types/workspace';
import { createUuid } from '../utils/ids';
import {
  getStorageClient,
  getWorkspaceMeta,
  loadWorkspaceBundle,
  saveWorkspaceBundle,
  saveWorkspaceMeta,
  upsertCoalescedOutboxItem,
} from '../../services/storage/idbClient';
import { withWorkspaceStorageLock } from '../../services/storage/workspaceLock';
import { computeBundleContentHash } from '../../services/sync/bundleHash';
import { useLibraryStore } from './useLibraryStore';
import { getOutboxProcessorInstance, useAuthSyncStore } from './useAuthSyncStore';

export const AUTOSAVE_DEBOUNCE_MS = 400;
const MAX_UNDO_STEPS = 30;
const COALESCE_WINDOW_MS = 500;

export interface WorkspaceHistoryEntry {
  label?: string;
  timestamp: number;
  coalesceKey?: string;
  legacyDeck: LectureDeck;
  legacyDocument: StudyDocument;
  workspace: ProjectWorkspace;
  decks: PresentationDeck[];
  activeDeckId: string | null;
}

interface WorkspaceState {
  activeWorkspaceId: string | null;
  workspace: ProjectWorkspace | null;
  document: LessonDocument | null;
  decks: PresentationDeck[];
  activeDeckId: string | null;
  quizBank: QuizBank | null;
  sourceMaterial: SourceMaterial | null;
  legacyDeck: LectureDeck | null;
  legacyDocument: StudyDocument | null;
  undoStack: WorkspaceHistoryEntry[];
  redoStack: WorkspaceHistoryEntry[];
  canUndo: boolean;
  canRedo: boolean;
  isDirty: boolean;
  isSaving: boolean;
  lastSavedAt: string | null;
  saveError: string | null;
  isHydrated: boolean;

  hydrateStartupWorkspace: () => Promise<WorkspaceBundle | null>;
  openWorkspace: (id: string) => Promise<WorkspaceBundle | null>;
  setActiveBundle: (bundle: WorkspaceBundle, options?: { markSaved?: boolean }) => Promise<void>;
  closeWorkspace: (options?: { clearLastOpened?: boolean }) => Promise<void>;
  selectActiveDeck: (deckId: string) => void;
  updateDeck: (
    updater: LectureDeck | ((prev: LectureDeck) => LectureDeck),
    options?: { label?: string; skipHistory?: boolean; coalesceKey?: string }
  ) => void;
  updateDocument: (
    updater: StudyDocument | ((prev: StudyDocument) => StudyDocument),
    options?: { label?: string; skipHistory?: boolean; coalesceKey?: string }
  ) => void;
  replaceMaterial: (
    material: { deck: LectureDeck; document: StudyDocument },
    options?: { label?: string; skipHistory?: boolean }
  ) => void;
  updateCurriculumRefs: (refs: CurriculumRef[]) => void;
  updatePublishedTargets: (
    patch: Partial<NonNullable<ProjectWorkspace['publishedTargets']>>
  ) => Promise<void>;
  refreshActiveWorkspaceFromStorage: (options?: { force?: boolean }) => Promise<void>;
  undo: () => boolean;
  redo: () => boolean;
  flushPendingSave: () => Promise<void>;
  discardPendingSave: () => Promise<void>;
  initWorkspaceLifecycleFlush: () => () => void;
  disposeLifecycleListeners: () => void;
  resetForTests: () => void;
}

function cloneValue<T>(value: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

let autosaveTimer: ReturnType<typeof setTimeout> | null = null;
let lastHistoryTimestamp = 0;
let lastHistoryCoalesceKey: string | undefined;
let lifecycleCleanup: (() => void) | null = null;
let workspaceSwitchEpoch = 0;
let pendingOpenCount = 0;
let activeFlushPromise: Promise<void> | null = null;
let flushRequestedAgain = false;
let resetGeneration = 0;

function clearAutosaveTimer(): void {
  if (autosaveTimer !== null) {
    clearTimeout(autosaveTimer);
    autosaveTimer = null;
  }
}

async function ensureMetaWithLastOpened(projectId: string | null): Promise<WorkspaceMeta> {
  const existing = await getWorkspaceMeta();
  const meta: WorkspaceMeta = {
    id: 'workspace_meta',
    lastOpenedProjectId: projectId,
    deviceId: existing?.deviceId || createUuid(),
  };
  await saveWorkspaceMeta(meta);
  return meta;
}

function applyBundleState(bundle: WorkspaceBundle): Partial<WorkspaceState> {
  const legacy = canonicalToLegacyBundle(bundle);
  return {
    activeWorkspaceId: bundle.workspace.id,
    workspace: bundle.workspace,
    document: bundle.document,
    decks: bundle.decks,
    activeDeckId: bundle.decks[0]?.id || null,
    quizBank: bundle.quizBank || null,
    sourceMaterial: bundle.sourceMaterial || null,
    legacyDeck: legacy.deck,
    legacyDocument: legacy.document,
  };
}

function scheduleAutosave(flushFn: () => Promise<void>): void {
  clearAutosaveTimer();
  autosaveTimer = setTimeout(() => {
    autosaveTimer = null;
    void flushFn();
  }, AUTOSAVE_DEBOUNCE_MS);
}

function pushUndoEntry(
  state: WorkspaceState,
  label?: string,
  coalesceKey?: string
): WorkspaceHistoryEntry[] {
  if (!state.legacyDeck || !state.legacyDocument || !state.workspace) {
    return state.undoStack;
  }

  const now = Date.now();
  if (
    coalesceKey &&
    coalesceKey === lastHistoryCoalesceKey &&
    now - lastHistoryTimestamp < COALESCE_WINDOW_MS &&
    state.undoStack.length > 0
  ) {
    lastHistoryTimestamp = now;
    return state.undoStack;
  }

  lastHistoryTimestamp = now;
  lastHistoryCoalesceKey = coalesceKey;

  const entry: WorkspaceHistoryEntry = {
    label,
    timestamp: now,
    coalesceKey,
    legacyDeck: cloneValue(state.legacyDeck),
    legacyDocument: cloneValue(state.legacyDocument),
    workspace: cloneValue(state.workspace),
    decks: cloneValue(state.decks),
    activeDeckId: state.activeDeckId,
  };

  return [...state.undoStack, entry].slice(-MAX_UNDO_STEPS);
}

function markAuthSyncLocalDraft(): void {
  const authSync = useAuthSyncStore.getState();
  if (authSync.syncStatus === 'synced') {
    authSync.setSyncStatus('local');
  }
  authSync.setSyncBadge('local_draft');
}

function nextDirtySyncStatus(
  status: ProjectWorkspace['sync']['syncStatus']
): ProjectWorkspace['sync']['syncStatus'] {
  return status === 'synced' ? 'local' : status;
}

function restoreWorkspaceWithLiveMeta(
  targetWorkspace: ProjectWorkspace,
  currentWorkspace: ProjectWorkspace
): ProjectWorkspace {
  const restored: ProjectWorkspace = {
    ...cloneValue(targetWorkspace),
    sync: {
      ...cloneValue(currentWorkspace.sync),
      updatedAt: new Date().toISOString(),
      localRevision: currentWorkspace.sync.localRevision + 1,
      syncStatus: nextDirtySyncStatus(currentWorkspace.sync.syncStatus),
    },
  };
  if (currentWorkspace.publishedTargets !== undefined) {
    restored.publishedTargets = cloneValue(currentWorkspace.publishedTargets);
  } else {
    delete restored.publishedTargets;
  }
  return restored;
}

function reconcilePersistedSyncMetadata(
  currentSync: ProjectWorkspace['sync'],
  persistedSync: ProjectWorkspace['sync'] | undefined,
  options?: { isDirty?: boolean }
): { sync: ProjectWorkspace['sync']; changed: boolean } {
  if (!persistedSync) {
    return { sync: currentSync, changed: false };
  }

  const nextBaseRevision = Math.max(currentSync.baseRevision, persistedSync.baseRevision);
  const persistedHasNewerBaseRev = persistedSync.baseRevision > currentSync.baseRevision;
  const persistedHasNewerSyncedAt = Boolean(
    persistedSync.lastSyncedAt &&
      persistedSync.baseRevision >= currentSync.baseRevision &&
      (!currentSync.lastSyncedAt || persistedSync.lastSyncedAt > currentSync.lastSyncedAt)
  );
  const persistedHasNewerHash = Boolean(
    persistedSync.lastSyncedHash &&
      persistedSync.lastSyncedHash !== currentSync.lastSyncedHash &&
      persistedSync.baseRevision >= currentSync.baseRevision
  );
  const shouldAdoptSyncedMeta =
    persistedHasNewerBaseRev || persistedHasNewerSyncedAt || persistedHasNewerHash;

  const nextOwnerUid =
    persistedSync.ownerUid !== 'guest' &&
    (currentSync.ownerUid === 'guest' || persistedSync.baseRevision >= currentSync.baseRevision)
      ? persistedSync.ownerUid
      : currentSync.ownerUid;

  const nextLastSyncedHash = shouldAdoptSyncedMeta
    ? (persistedSync.lastSyncedHash ?? currentSync.lastSyncedHash)
    : currentSync.lastSyncedHash;

  const nextLastSyncedAt = shouldAdoptSyncedMeta
    ? (persistedSync.lastSyncedAt ?? currentSync.lastSyncedAt)
    : currentSync.lastSyncedAt;

  let nextSyncStatus = currentSync.syncStatus;
  let nextConflictSnapshot = currentSync.conflictRemoteSnapshot;

  if (persistedSync.syncStatus === 'conflict') {
    nextSyncStatus = 'conflict';
    nextConflictSnapshot = persistedSync.conflictRemoteSnapshot
      ? cloneValue(persistedSync.conflictRemoteSnapshot)
      : currentSync.conflictRemoteSnapshot
        ? cloneValue(currentSync.conflictRemoteSnapshot)
        : undefined;
  } else if (
    currentSync.syncStatus === 'conflict' &&
    !persistedSync.conflictRemoteSnapshot &&
    (persistedSync.baseRevision > currentSync.baseRevision ||
      persistedSync.syncStatus === 'synced' ||
      persistedSync.syncStatus === 'syncing')
  ) {
    nextSyncStatus = options?.isDirty ? 'local' : persistedSync.syncStatus;
    nextConflictSnapshot = undefined;
  }

  const conflictSnapshotChanged =
    Boolean(nextConflictSnapshot) !== Boolean(currentSync.conflictRemoteSnapshot) ||
    nextConflictSnapshot?.contentHash !== currentSync.conflictRemoteSnapshot?.contentHash ||
    nextConflictSnapshot?.revision !== currentSync.conflictRemoteSnapshot?.revision ||
    nextConflictSnapshot?.updatedAt !== currentSync.conflictRemoteSnapshot?.updatedAt;

  const changed =
    nextBaseRevision !== currentSync.baseRevision ||
    nextOwnerUid !== currentSync.ownerUid ||
    nextLastSyncedHash !== currentSync.lastSyncedHash ||
    nextLastSyncedAt !== currentSync.lastSyncedAt ||
    nextSyncStatus !== currentSync.syncStatus ||
    conflictSnapshotChanged;

  if (!changed) {
    return { sync: currentSync, changed: false };
  }

  const nextSync: ProjectWorkspace['sync'] = {
    ...currentSync,
    ownerUid: nextOwnerUid,
    baseRevision: nextBaseRevision,
    syncStatus: nextSyncStatus,
    ...(nextLastSyncedHash ? { lastSyncedHash: nextLastSyncedHash } : {}),
    ...(nextLastSyncedAt ? { lastSyncedAt: nextLastSyncedAt } : {}),
  };

  if (nextConflictSnapshot) {
    nextSync.conflictRemoteSnapshot = nextConflictSnapshot;
  } else {
    delete nextSync.conflictRemoteSnapshot;
  }

  return {
    changed: true,
    sync: nextSync,
  };
}

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  activeWorkspaceId: null,
  workspace: null,
  document: null,
  decks: [],
  activeDeckId: null,
  quizBank: null,
  sourceMaterial: null,
  legacyDeck: null,
  legacyDocument: null,
  undoStack: [],
  redoStack: [],
  canUndo: false,
  canRedo: false,
  isDirty: false,
  isSaving: false,
  lastSavedAt: null,
  saveError: null,
  isHydrated: false,

  hydrateStartupWorkspace: async () => {
    const startEpoch = workspaceSwitchEpoch;
    const startResetGen = resetGeneration;
    const hasConcurrentWorkspace = () =>
      resetGeneration !== startResetGen ||
      get().activeWorkspaceId !== null ||
      pendingOpenCount > 0 ||
      workspaceSwitchEpoch !== startEpoch;

    if (hasConcurrentWorkspace()) {
      if (resetGeneration === startResetGen) {
        set({ isHydrated: true });
      }
      return null;
    }

    try {
      const client = await getStorageClient();
      if (resetGeneration !== startResetGen) return null;
      useAuthSyncStore.getState().setStorageBackend(client.kind);

      if (hasConcurrentWorkspace()) {
        set({ isHydrated: true });
        return null;
      }

      const meta = await client.getWorkspaceMeta();
      if (resetGeneration !== startResetGen) return null;
      if (hasConcurrentWorkspace()) {
        set({ isHydrated: true });
        return null;
      }

      if (!meta?.lastOpenedProjectId) {
        set({ isHydrated: true, activeWorkspaceId: null });
        return null;
      }

      const bundle = await client.loadWorkspaceBundle(meta.lastOpenedProjectId);
      if (resetGeneration !== startResetGen) return null;
      if (hasConcurrentWorkspace()) {
        set({ isHydrated: true });
        return null;
      }

      if (!bundle) {
        await client.saveWorkspaceMeta({ ...meta, lastOpenedProjectId: null });
        if (resetGeneration !== startResetGen) return null;
        if (hasConcurrentWorkspace()) {
          set({ isHydrated: true });
          return null;
        }
        set({ isHydrated: true, activeWorkspaceId: null });
        return null;
      }

      set({
        ...applyBundleState(bundle),
        undoStack: [],
        redoStack: [],
        canUndo: false,
        canRedo: false,
        isDirty: false,
        lastSavedAt: bundle.workspace.sync.updatedAt,
        isHydrated: true,
      });
      useAuthSyncStore.getState().setSyncStatus(bundle.workspace.sync.syncStatus);
      useAuthSyncStore.getState().markSavedOffline(bundle.workspace.sync.updatedAt);
      return bundle;
    } catch (err) {
      if (resetGeneration === startResetGen) {
        set({
          isHydrated: true,
          saveError: err instanceof Error ? err.message : String(err),
        });
      }
      return null;
    }
  },

  openWorkspace: async (id) => {
    const startResetGen = resetGeneration;
    const myEpoch = ++workspaceSwitchEpoch;
    pendingOpenCount += 1;
    try {
      const current = get();
      if (
        (current.isDirty || current.isSaving) &&
        current.activeWorkspaceId
      ) {
        await current.flushPendingSave();
      }

      if (resetGeneration !== startResetGen || workspaceSwitchEpoch !== myEpoch) {
        return null;
      }

      const bundle = await withWorkspaceStorageLock(id, () => loadWorkspaceBundle(id));
      if (!bundle) {
        return null;
      }

      if (resetGeneration !== startResetGen || workspaceSwitchEpoch !== myEpoch) {
        return null;
      }

      await ensureMetaWithLastOpened(id);
      if (resetGeneration !== startResetGen || workspaceSwitchEpoch !== myEpoch) {
        return null;
      }

      set({
        ...applyBundleState(bundle),
        undoStack: [],
        redoStack: [],
        canUndo: false,
        canRedo: false,
        isDirty: false,
        saveError: null,
        lastSavedAt: bundle.workspace.sync.updatedAt,
        isHydrated: true,
      });
      useAuthSyncStore.getState().setSyncStatus(bundle.workspace.sync.syncStatus);
      useAuthSyncStore.getState().markSavedOffline(bundle.workspace.sync.updatedAt);
      return bundle;
    } finally {
      if (resetGeneration === startResetGen) {
        pendingOpenCount = Math.max(0, pendingOpenCount - 1);
      }
    }
  },

  setActiveBundle: async (bundle, options) => {
    const startResetGen = resetGeneration;
    const myEpoch = ++workspaceSwitchEpoch;
    const current = get();
    if (
      (current.isDirty || current.isSaving) &&
      current.activeWorkspaceId &&
      current.activeWorkspaceId !== bundle.workspace.id
    ) {
      await current.flushPendingSave();
    }

    if (resetGeneration !== startResetGen || workspaceSwitchEpoch !== myEpoch) {
      return;
    }

    clearAutosaveTimer();
    await withWorkspaceStorageLock(bundle.workspace.id, () => saveWorkspaceBundle(bundle));
    if (resetGeneration !== startResetGen || workspaceSwitchEpoch !== myEpoch) {
      return;
    }
    await ensureMetaWithLastOpened(bundle.workspace.id);
    if (resetGeneration !== startResetGen || workspaceSwitchEpoch !== myEpoch) {
      return;
    }

    useLibraryStore.getState().upsertSummaryFromBundle(bundle);

    const savedAt = bundle.workspace.sync.updatedAt;
    set({
      ...applyBundleState(bundle),
      undoStack: [],
      redoStack: [],
      canUndo: false,
      canRedo: false,
      isDirty: false,
      saveError: null,
      lastSavedAt: options?.markSaved === false ? null : savedAt,
      isHydrated: true,
    });
    useAuthSyncStore.getState().setSyncStatus(bundle.workspace.sync.syncStatus);
    useAuthSyncStore.getState().markSavedOffline(savedAt);
  },

  closeWorkspace: async (options) => {
    const startResetGen = resetGeneration;
    const myEpoch = ++workspaceSwitchEpoch;
    const current = get();
    if (current.isDirty || current.isSaving) {
      await current.flushPendingSave();
    }
    if (resetGeneration !== startResetGen || workspaceSwitchEpoch !== myEpoch) return;
    clearAutosaveTimer();
    if (options?.clearLastOpened) {
      await ensureMetaWithLastOpened(null);
    }
    if (resetGeneration !== startResetGen || workspaceSwitchEpoch !== myEpoch) return;
    set({
      activeWorkspaceId: null,
      workspace: null,
      document: null,
      decks: [],
      activeDeckId: null,
      quizBank: null,
      sourceMaterial: null,
      legacyDeck: null,
      legacyDocument: null,
      undoStack: [],
      redoStack: [],
      canUndo: false,
      canRedo: false,
      isDirty: false,
    });
  },

  selectActiveDeck: (deckId) => {
    const state = get();
    if (!state.workspace || state.decks.length === 0) return;
    if (state.activeDeckId === deckId && state.legacyDeck) return;
    const target = state.decks.find((d) => d.id === deckId);
    if (!target) return;
    const nextLegacyDeck = canonicalDeckToLegacy(
      target,
      state.workspace,
      state.sourceMaterial || undefined
    );
    set({
      activeDeckId: target.id,
      legacyDeck: nextLegacyDeck,
    });
  },

  updateDeck: (updater, options) => {
    const state = get();
    if (!state.legacyDeck || !state.legacyDocument || !state.workspace) return;
    workspaceSwitchEpoch += 1;

    const nextDeck =
      typeof updater === 'function' ? updater(state.legacyDeck) : updater;
    const nextUndo = options?.skipHistory
      ? state.undoStack
      : pushUndoEntry(state, options?.label || 'Úprava prezentace', options?.coalesceKey);

    const now = new Date().toISOString();
    const titleChanged = nextDeck.title !== state.legacyDeck.title;
    const isSingleDeck = state.decks.length <= 1;
    const updatedWorkspace: ProjectWorkspace = {
      ...state.workspace,
      title:
        isSingleDeck && titleChanged
          ? (nextDeck.title || state.workspace.title)
          : state.workspace.title,
      sync: {
        ...state.workspace.sync,
        updatedAt: now,
        localRevision: state.workspace.sync.localRevision + 1,
        syncStatus: nextDirtySyncStatus(state.workspace.sync.syncStatus),
      },
    };

    const nextDecks = state.decks.map((d, idx) => {
      const isTarget = state.activeDeckId ? d.id === state.activeDeckId : idx === 0;
      if (!isTarget) return d;
      const updatedPayload = {
        id: d.id,
        projectId: d.projectId,
        ...(d.sourceId ? { sourceId: d.sourceId } : {}),
        title: nextDeck.title || d.title,
        lessonPartIndex: nextDeck.lessonPartIndex ?? d.lessonPartIndex,
        lessonPartTotal: nextDeck.lessonPartTotal ?? d.lessonPartTotal,
        durationMinutes: nextDeck.durationMinutes ?? d.durationMinutes,
        template: nextDeck.template || d.template || 'default',
        slides: (nextDeck.slides || []).map((s, sIdx) => legacySlideToCanonical(s, sIdx)),
      };
      return {
        ...updatedPayload,
        sync: createSyncMetadata(updatedPayload, {
          localDraftId: d.sync.localDraftId,
          deviceId: d.sync.deviceId,
          ownerUid: d.sync.ownerUid,
          visibility: d.sync.visibility,
          baseRevision: d.sync.baseRevision,
          localRevision: d.sync.localRevision + 1,
          updatedAt: now,
          syncStatus: d.sync.syncStatus,
        }),
      };
    });

    set({
      legacyDeck: nextDeck,
      decks: nextDecks,
      workspace: updatedWorkspace,
      undoStack: nextUndo,
      redoStack: options?.skipHistory ? state.redoStack : [],
      canUndo: nextUndo.length > 0,
      canRedo: options?.skipHistory ? state.redoStack.length > 0 : false,
      isDirty: true,
      saveError: null,
    });
    markAuthSyncLocalDraft();
    scheduleAutosave(get().flushPendingSave);
  },

  updateDocument: (updater, options) => {
    const state = get();
    if (!state.legacyDeck || !state.legacyDocument || !state.workspace) return;
    workspaceSwitchEpoch += 1;

    const nextDoc =
      typeof updater === 'function' ? updater(state.legacyDocument) : updater;
    const nextUndo = options?.skipHistory
      ? state.undoStack
      : pushUndoEntry(state, options?.label || 'Úprava dokumentu/testu', options?.coalesceKey);

    const now = new Date().toISOString();
    const titleChanged = nextDoc.title !== state.legacyDocument.title;
    const updatedWorkspace: ProjectWorkspace = {
      ...state.workspace,
      title: titleChanged ? (nextDoc.title || state.workspace.title) : state.workspace.title,
      sync: {
        ...state.workspace.sync,
        updatedAt: now,
        localRevision: state.workspace.sync.localRevision + 1,
        syncStatus: nextDirtySyncStatus(state.workspace.sync.syncStatus),
      },
    };

    set({
      legacyDocument: nextDoc,
      workspace: updatedWorkspace,
      undoStack: nextUndo,
      redoStack: options?.skipHistory ? state.redoStack : [],
      canUndo: nextUndo.length > 0,
      canRedo: options?.skipHistory ? state.redoStack.length > 0 : false,
      isDirty: true,
      saveError: null,
    });
    markAuthSyncLocalDraft();
    scheduleAutosave(get().flushPendingSave);
  },

  replaceMaterial: (material, options) => {
    const state = get();
    if (!state.workspace) return;
    workspaceSwitchEpoch += 1;

    const nextUndo = options?.skipHistory
      ? state.undoStack
      : pushUndoEntry(state, options?.label || 'Nahrazení materiálu');

    const now = new Date().toISOString();
    const updatedWorkspace: ProjectWorkspace = {
      ...state.workspace,
      title: material.document.title || material.deck.title || state.workspace.title,
      sync: {
        ...state.workspace.sync,
        updatedAt: now,
        localRevision: state.workspace.sync.localRevision + 1,
        syncStatus: nextDirtySyncStatus(state.workspace.sync.syncStatus),
      },
    };

    const nextDecks = state.decks.map((d, idx) => {
      const isTarget = state.activeDeckId ? d.id === state.activeDeckId : idx === 0;
      if (!isTarget) return d;
      const updatedPayload = {
        id: d.id,
        projectId: d.projectId,
        ...(d.sourceId ? { sourceId: d.sourceId } : {}),
        title: material.deck.title || d.title,
        lessonPartIndex: material.deck.lessonPartIndex ?? d.lessonPartIndex,
        lessonPartTotal: material.deck.lessonPartTotal ?? d.lessonPartTotal,
        durationMinutes: material.deck.durationMinutes ?? d.durationMinutes,
        template: material.deck.template || d.template || 'default',
        slides: (material.deck.slides || []).map((s, sIdx) => legacySlideToCanonical(s, sIdx)),
      };
      return {
        ...updatedPayload,
        sync: createSyncMetadata(updatedPayload, {
          localDraftId: d.sync.localDraftId,
          deviceId: d.sync.deviceId,
          ownerUid: d.sync.ownerUid,
          visibility: d.sync.visibility,
          baseRevision: d.sync.baseRevision,
          localRevision: d.sync.localRevision + 1,
          updatedAt: now,
          syncStatus: d.sync.syncStatus,
        }),
      };
    });

    set({
      legacyDeck: cloneValue(material.deck),
      legacyDocument: cloneValue(material.document),
      decks: nextDecks,
      activeDeckId: state.activeDeckId ?? nextDecks[0]?.id ?? null,
      workspace: updatedWorkspace,
      undoStack: nextUndo,
      redoStack: options?.skipHistory ? state.redoStack : [],
      canUndo: nextUndo.length > 0,
      canRedo: options?.skipHistory ? state.redoStack.length > 0 : false,
      isDirty: true,
      saveError: null,
    });
    markAuthSyncLocalDraft();
    scheduleAutosave(get().flushPendingSave);
  },

  updateCurriculumRefs: (curriculumRefs) => {
    const state = get();
    if (!state.workspace || !state.legacyDeck || !state.legacyDocument) return;
    workspaceSwitchEpoch += 1;

    const nextUndo = pushUndoEntry(state, 'Změna vazby na ŠVP');
    const now = new Date().toISOString();
    set({
      workspace: {
        ...state.workspace,
        curriculumRefs: cloneValue(curriculumRefs),
        sync: {
          ...state.workspace.sync,
          updatedAt: now,
          localRevision: state.workspace.sync.localRevision + 1,
          syncStatus: nextDirtySyncStatus(state.workspace.sync.syncStatus),
        },
      },
      undoStack: nextUndo,
      redoStack: [],
      canUndo: nextUndo.length > 0,
      canRedo: false,
      isDirty: true,
    });
    markAuthSyncLocalDraft();
    scheduleAutosave(get().flushPendingSave);
  },

  updatePublishedTargets: async (patch) => {
    const state = get();
    if (!state.workspace) return;
    const now = new Date().toISOString();
    const mergedTargets = {
      ...(state.workspace.publishedTargets || {}),
      ...patch,
    };
    set({
      workspace: {
        ...state.workspace,
        publishedTargets: mergedTargets,
        sync: {
          ...state.workspace.sync,
          updatedAt: now,
          localRevision: state.workspace.sync.localRevision + 1,
          syncStatus: nextDirtySyncStatus(state.workspace.sync.syncStatus),
        },
      },
      isDirty: true,
    });
    await get().flushPendingSave();
  },

  refreshActiveWorkspaceFromStorage: async (options) => {
    const activeId = get().activeWorkspaceId;
    if (!activeId) return;
    if (options?.force) {
      clearAutosaveTimer();
      if (activeFlushPromise) {
        try {
          await activeFlushPromise;
        } catch {
          /* ignore flush error before forced reload */
        }
      }
      if (get().activeWorkspaceId !== activeId) return;
    }

    const bundle = await loadWorkspaceBundle(activeId);
    if (!bundle) return;

    const current = get();
    if (current.activeWorkspaceId !== activeId) return;

    if (!options?.force && (current.isDirty || current.isSaving)) {
      if (!current.workspace) return;
      const { sync: mergedSync, changed } = reconcilePersistedSyncMetadata(
        current.workspace.sync,
        bundle.workspace.sync,
        { isDirty: current.isDirty }
      );
      if (changed) {
        set({
          workspace: {
            ...current.workspace,
            sync: mergedSync,
          },
        });
        if (mergedSync.syncStatus === 'conflict') {
          useAuthSyncStore.getState().setSyncStatus('conflict');
        } else if (current.workspace.sync.syncStatus === 'conflict') {
          useAuthSyncStore.getState().setSyncStatus(mergedSync.syncStatus);
        }
      }
      return;
    }

    if (options?.force) {
      workspaceSwitchEpoch += 1;
    }

    set({
      ...applyBundleState(bundle),
      ...(options?.force
        ? {
            undoStack: [],
            redoStack: [],
            canUndo: false,
            canRedo: false,
            isSaving: false,
            saveError: null,
          }
        : {}),
      isDirty: false,
      lastSavedAt: bundle.workspace.sync.updatedAt,
    });
    useAuthSyncStore.getState().setSyncStatus(bundle.workspace.sync.syncStatus);
  },

  undo: () => {
    const state = get();
    if (
      state.undoStack.length === 0 ||
      !state.legacyDeck ||
      !state.legacyDocument ||
      !state.workspace
    ) {
      return false;
    }

    const previous = state.undoStack[state.undoStack.length - 1];
    const nextUndo = state.undoStack.slice(0, -1);
    const redoEntry: WorkspaceHistoryEntry = {
      label: previous.label,
      timestamp: Date.now(),
      legacyDeck: cloneValue(state.legacyDeck),
      legacyDocument: cloneValue(state.legacyDocument),
      workspace: cloneValue(state.workspace),
      decks: cloneValue(state.decks),
      activeDeckId: state.activeDeckId,
    };
    const nextRedo = [...state.redoStack, redoEntry].slice(-MAX_UNDO_STEPS);

    workspaceSwitchEpoch += 1;
    lastHistoryCoalesceKey = undefined;
    set({
      legacyDeck: cloneValue(previous.legacyDeck),
      legacyDocument: cloneValue(previous.legacyDocument),
      decks: cloneValue(previous.decks),
      activeDeckId: previous.activeDeckId,
      workspace: restoreWorkspaceWithLiveMeta(previous.workspace, state.workspace),
      undoStack: nextUndo,
      redoStack: nextRedo,
      canUndo: nextUndo.length > 0,
      canRedo: nextRedo.length > 0,
      isDirty: true,
    });
    markAuthSyncLocalDraft();
    scheduleAutosave(get().flushPendingSave);
    return true;
  },

  redo: () => {
    const state = get();
    if (
      state.redoStack.length === 0 ||
      !state.legacyDeck ||
      !state.legacyDocument ||
      !state.workspace
    ) {
      return false;
    }

    const nextEntry = state.redoStack[state.redoStack.length - 1];
    const nextRedo = state.redoStack.slice(0, -1);
    const undoEntry: WorkspaceHistoryEntry = {
      label: nextEntry.label,
      timestamp: Date.now(),
      legacyDeck: cloneValue(state.legacyDeck),
      legacyDocument: cloneValue(state.legacyDocument),
      workspace: cloneValue(state.workspace),
      decks: cloneValue(state.decks),
      activeDeckId: state.activeDeckId,
    };
    const nextUndo = [...state.undoStack, undoEntry].slice(-MAX_UNDO_STEPS);

    workspaceSwitchEpoch += 1;
    lastHistoryCoalesceKey = undefined;
    set({
      legacyDeck: cloneValue(nextEntry.legacyDeck),
      legacyDocument: cloneValue(nextEntry.legacyDocument),
      decks: cloneValue(nextEntry.decks),
      activeDeckId: nextEntry.activeDeckId,
      workspace: restoreWorkspaceWithLiveMeta(nextEntry.workspace, state.workspace),
      undoStack: nextUndo,
      redoStack: nextRedo,
      canUndo: nextUndo.length > 0,
      canRedo: nextRedo.length > 0,
      isDirty: true,
    });
    markAuthSyncLocalDraft();
    scheduleAutosave(get().flushPendingSave);
    return true;
  },

  flushPendingSave: async () => {
    clearAutosaveTimer();
    if (activeFlushPromise) {
      flushRequestedAgain = true;
      return activeFlushPromise;
    }

    const startResetGen = resetGeneration;
    let selfPromise: Promise<void> | undefined = undefined;
    let loopFinished = false;
    const runFlushLoop = async () => {
      try {
        while (true) {
          flushRequestedAgain = false;
          if (resetGeneration !== startResetGen) return;

          const state = get();
          if (
            !state.activeWorkspaceId ||
            !state.workspace ||
            !state.legacyDeck ||
            !state.legacyDocument
          ) {
            return;
          }
          if (!state.isDirty && state.lastSavedAt) {
            return;
          }

          const capturedWorkspaceId = state.activeWorkspaceId;
          const capturedRevision = state.workspace.sync.localRevision;
          const capturedTitle = state.workspace.title;
          const capturedDeck = cloneValue(state.legacyDeck);
          const capturedDocument = cloneValue(state.legacyDocument);
          const capturedWorkspace = cloneValue(state.workspace);
          const capturedDecks = cloneValue(state.decks);
          const capturedActiveDeckId = state.activeDeckId;
          const capturedCanonicalDoc = state.document ? cloneValue(state.document) : null;
          const capturedQuizBank = state.quizBank ? cloneValue(state.quizBank) : null;
          const capturedSourceMaterial = state.sourceMaterial
            ? cloneValue(state.sourceMaterial)
            : null;

          set({ isSaving: true, saveError: null });
          const now = new Date().toISOString();

          const lockResult = await withWorkspaceStorageLock(
            capturedWorkspaceId,
            async () => {
              if (resetGeneration !== startResetGen) {
                return { aborted: true as const };
              }

              const latestPersisted = await loadWorkspaceBundle(capturedWorkspaceId);
              if (resetGeneration !== startResetGen) {
                return { aborted: true as const };
              }

              const { sync: reconciledSync } = reconcilePersistedSyncMetadata(
                capturedWorkspace.sync,
                latestPersisted?.workspace.sync,
                { isDirty: true }
              );
              const workspaceForBundle: ProjectWorkspace = {
                ...capturedWorkspace,
                sync: reconciledSync,
              };

              const canonicalBundle = legacyBundleToCanonical({
                id: capturedWorkspaceId,
                title: capturedTitle,
                deck: capturedDeck,
                document: capturedDocument,
                existingWorkspace: workspaceForBundle,
                existingDecks: capturedDecks,
                activeDeckId: capturedActiveDeckId,
                existingDocument: capturedCanonicalDoc,
                existingQuizBank: capturedQuizBank,
                sourceMaterial: capturedSourceMaterial,
                curriculumRefs: capturedWorkspace.curriculumRefs,
                updatedAt: now,
                localRevision: capturedRevision,
              });
              canonicalBundle.workspace.sync.contentHash =
                computeBundleContentHash(canonicalBundle);

              await saveWorkspaceBundle(canonicalBundle);
              if (resetGeneration !== startResetGen) {
                return { aborted: true as const };
              }

              const authState = useAuthSyncStore.getState();
              const shouldScheduleDrain =
                authState.authStatus === 'authenticated' &&
                authState.isTeacherVerified &&
                Boolean(authState.user) &&
                canonicalBundle.workspace.sync.syncStatus !== 'conflict';

              if (shouldScheduleDrain) {
                await upsertCoalescedOutboxItem({
                  id: createUuid(),
                  entityType: 'workspace',
                  entityId: canonicalBundle.workspace.id,
                  workspaceId: canonicalBundle.workspace.id,
                  operation: 'UPSERT',
                  payload: {
                    workspaceId: canonicalBundle.workspace.id,
                    expectedBaseRevision: canonicalBundle.workspace.sync.baseRevision,
                    localRevision: canonicalBundle.workspace.sync.localRevision,
                    contentHash: canonicalBundle.workspace.sync.contentHash,
                  },
                  createdAt: now,
                  retryCount: 0,
                });
              }

              return {
                aborted: false as const,
                canonicalBundle,
                shouldScheduleDrain,
              };
            }
          );

          if (lockResult.aborted || resetGeneration !== startResetGen) return;
          const { canonicalBundle, shouldScheduleDrain } = lockResult;

          if (shouldScheduleDrain) {
            await useAuthSyncStore.getState().refreshOutboxCount();
            getOutboxProcessorInstance().scheduleDrain();
          }

          if (get().activeWorkspaceId === capturedWorkspaceId) {
            await ensureMetaWithLastOpened(canonicalBundle.workspace.id);
            if (resetGeneration !== startResetGen) return;
          }
          useLibraryStore.getState().upsertSummaryFromBundle(canonicalBundle);

          const latest = get();
          const sameWorkspace = latest.activeWorkspaceId === capturedWorkspaceId;
          const sameRevision =
            latest.workspace?.sync.localRevision === capturedRevision;

          if (sameWorkspace && sameRevision) {
            if (canonicalBundle.workspace.sync.syncStatus === 'conflict') {
              useAuthSyncStore.getState().setSyncStatus('conflict');
            } else if (useAuthSyncStore.getState().syncStatus === 'conflict') {
              useAuthSyncStore
                .getState()
                .setSyncStatus(canonicalBundle.workspace.sync.syncStatus);
            }
            useAuthSyncStore.getState().markSavedOffline(now);
            set({
              workspace: canonicalBundle.workspace,
              document: canonicalBundle.document,
              decks: canonicalBundle.decks,
              quizBank: canonicalBundle.quizBank || null,
              sourceMaterial: canonicalBundle.sourceMaterial || null,
              isDirty: false,
              isSaving: false,
              lastSavedAt: now,
              saveError: null,
            });
            if (!flushRequestedAgain) {
              return;
            }
          } else {
            if (sameWorkspace && latest.workspace) {
              const { sync: mergedLatestSync, changed } = reconcilePersistedSyncMetadata(
                latest.workspace.sync,
                canonicalBundle.workspace.sync,
                { isDirty: latest.isDirty }
              );
              if (changed && mergedLatestSync.syncStatus === 'conflict') {
                useAuthSyncStore.getState().setSyncStatus('conflict');
              } else if (
                changed &&
                latest.workspace.sync.syncStatus === 'conflict'
              ) {
                useAuthSyncStore.getState().setSyncStatus(mergedLatestSync.syncStatus);
              }
              set({
                ...(changed
                  ? {
                      workspace: {
                        ...latest.workspace,
                        sync: mergedLatestSync,
                      },
                    }
                  : {}),
                isSaving: false,
                lastSavedAt: now,
                saveError: null,
              });
            } else {
              set({
                isSaving: false,
                lastSavedAt: latest.lastSavedAt,
                saveError: null,
              });
            }
            if (sameWorkspace && latest.isDirty) {
              clearAutosaveTimer();
              continue;
            }
            return;
          }
        }
      } catch (err) {
        if (resetGeneration === startResetGen) {
          set({
            isSaving: false,
            saveError: err instanceof Error ? err.message : String(err),
          });
        }
      } finally {
        loopFinished = true;
        if (selfPromise && activeFlushPromise === selfPromise) {
          activeFlushPromise = null;
        }
      }
    };

    selfPromise = runFlushLoop();
    if (!loopFinished) {
      activeFlushPromise = selfPromise;
    }
    return selfPromise;
  },

  discardPendingSave: async () => {
    clearAutosaveTimer();
    flushRequestedAgain = false;
    set((state) => ({
      isDirty: false,
      lastSavedAt:
        state.lastSavedAt ?? state.workspace?.sync.updatedAt ?? new Date().toISOString(),
    }));
    if (activeFlushPromise) {
      try {
        await activeFlushPromise;
      } catch {
        /* ignore error from discarded pending flush */
      }
    }
    clearAutosaveTimer();
    flushRequestedAgain = false;
    set((state) => ({
      isDirty: false,
      lastSavedAt:
        state.lastSavedAt ?? state.workspace?.sync.updatedAt ?? new Date().toISOString(),
    }));
  },

  initWorkspaceLifecycleFlush: () => {
    if (lifecycleCleanup) {
      return lifecycleCleanup;
    }
    if (typeof window === 'undefined' || typeof window.document === 'undefined') {
      return () => {};
    }

    const handleVisibilityChange = () => {
      if (window.document.visibilityState === 'hidden') {
        void get().flushPendingSave();
      }
    };

    const handlePageHide = () => {
      void get().flushPendingSave();
    };

    const handleBeforeUnload = () => {
      if (get().isDirty) {
        void get().flushPendingSave();
      }
    };

    window.document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handleBeforeUnload);

    lifecycleCleanup = () => {
      window.document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      lifecycleCleanup = null;
    };

    return lifecycleCleanup;
  },

  disposeLifecycleListeners: () => {
    clearAutosaveTimer();
    if (lifecycleCleanup) {
      lifecycleCleanup();
      lifecycleCleanup = null;
    }
  },

  resetForTests: () => {
    clearAutosaveTimer();
    resetGeneration += 1;
    workspaceSwitchEpoch = 0;
    pendingOpenCount = 0;
    activeFlushPromise = null;
    flushRequestedAgain = false;
    lastHistoryTimestamp = 0;
    lastHistoryCoalesceKey = undefined;
    if (lifecycleCleanup) {
      lifecycleCleanup();
      lifecycleCleanup = null;
    }
    set({
      activeWorkspaceId: null,
      workspace: null,
      document: null,
      decks: [],
      activeDeckId: null,
      quizBank: null,
      sourceMaterial: null,
      legacyDeck: null,
      legacyDocument: null,
      undoStack: [],
      redoStack: [],
      canUndo: false,
      canRedo: false,
      isDirty: false,
      isSaving: false,
      lastSavedAt: null,
      saveError: null,
      isHydrated: false,
    });
  },
}));
