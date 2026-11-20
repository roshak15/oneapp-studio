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
} from '../../services/storage/idbClient';
import { useLibraryStore } from './useLibraryStore';
import { useAuthSyncStore } from './useAuthSyncStore';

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
  undo: () => boolean;
  redo: () => boolean;
  flushPendingSave: () => Promise<void>;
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

      const bundle = await loadWorkspaceBundle(id);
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
    await saveWorkspaceBundle(bundle);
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
    useAuthSyncStore.getState().setSyncBadge('local_draft');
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
    useAuthSyncStore.getState().setSyncBadge('local_draft');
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
    useAuthSyncStore.getState().setSyncBadge('local_draft');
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
        },
      },
      undoStack: nextUndo,
      redoStack: [],
      canUndo: nextUndo.length > 0,
      canRedo: false,
      isDirty: true,
    });
    useAuthSyncStore.getState().setSyncBadge('local_draft');
    scheduleAutosave(get().flushPendingSave);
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
      workspace: {
        ...cloneValue(previous.workspace),
        sync: {
          ...previous.workspace.sync,
          updatedAt: new Date().toISOString(),
          localRevision: state.workspace.sync.localRevision + 1,
        },
      },
      undoStack: nextUndo,
      redoStack: nextRedo,
      canUndo: nextUndo.length > 0,
      canRedo: nextRedo.length > 0,
      isDirty: true,
    });
    useAuthSyncStore.getState().setSyncBadge('local_draft');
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
      workspace: {
        ...cloneValue(nextEntry.workspace),
        sync: {
          ...nextEntry.workspace.sync,
          updatedAt: new Date().toISOString(),
          localRevision: state.workspace.sync.localRevision + 1,
        },
      },
      undoStack: nextUndo,
      redoStack: nextRedo,
      canUndo: nextUndo.length > 0,
      canRedo: nextRedo.length > 0,
      isDirty: true,
    });
    useAuthSyncStore.getState().setSyncBadge('local_draft');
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
          const canonicalBundle = legacyBundleToCanonical({
            id: capturedWorkspaceId,
            title: capturedTitle,
            deck: capturedDeck,
            document: capturedDocument,
            existingWorkspace: capturedWorkspace,
            existingDecks: capturedDecks,
            activeDeckId: capturedActiveDeckId,
            existingDocument: capturedCanonicalDoc,
            existingQuizBank: capturedQuizBank,
            sourceMaterial: capturedSourceMaterial,
            curriculumRefs: capturedWorkspace.curriculumRefs,
            updatedAt: now,
            localRevision: capturedRevision,
          });

          await saveWorkspaceBundle(canonicalBundle);
          if (resetGeneration !== startResetGen) return;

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
            set({
              isSaving: false,
              lastSavedAt: sameWorkspace ? now : latest.lastSavedAt,
              saveError: null,
            });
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
