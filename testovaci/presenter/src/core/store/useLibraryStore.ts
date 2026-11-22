import { create } from 'zustand';
import type { ClassCode, CurriculumRef } from '../types/curriculum';
import type { StudyDocument } from '../types/document';
import type { LectureDeck } from '../types/presentation';
import { canonicalToLegacyBundle, legacyBundleToCanonical } from '../types/legacy';
import type { WorkspaceBundle, WorkspaceSummary } from '../types/workspace';
import { createId, createUuid } from '../utils/ids';
import {
  deleteWorkspace,
  getWorkspaceMeta,
  listWorkspaces,
  loadWorkspaceBundle,
  saveWorkspaceBundle,
  saveWorkspaceMeta,
  upsertCoalescedOutboxItem,
} from '../../services/storage/idbClient';
import { createWorkspaceFromSample } from '../../services/storage/sampleGallery';
import { withWorkspaceStorageLock } from '../../services/storage/workspaceLock';
import { computeBundleContentHash } from '../../services/sync/bundleHash';
import { getOutboxProcessorInstance, useAuthSyncStore } from './useAuthSyncStore';

async function prepareAndSaveBundleUnlocked(
  bundle: WorkspaceBundle
): Promise<{ nextBundle: WorkspaceBundle; enqueued: boolean }> {
  const authState = useAuthSyncStore.getState();
  const isAuthedTeacher =
    authState.authStatus === 'authenticated' &&
    authState.isTeacherVerified &&
    Boolean(authState.user);

  const hash = computeBundleContentHash(bundle);
  const nextBundle: WorkspaceBundle = {
    ...bundle,
    workspace: {
      ...bundle.workspace,
      sync: {
        ...bundle.workspace.sync,
        contentHash: hash,
        ...(isAuthedTeacher && authState.user && bundle.workspace.sync.ownerUid === 'guest'
          ? { ownerUid: authState.user.uid }
          : {}),
      },
    },
  };

  await saveWorkspaceBundle(nextBundle);

  let enqueued = false;
  if (isAuthedTeacher && nextBundle.workspace.sync.syncStatus !== 'conflict') {
    await upsertCoalescedOutboxItem({
      id: createUuid(),
      entityType: 'workspace',
      entityId: nextBundle.workspace.id,
      workspaceId: nextBundle.workspace.id,
      operation: 'UPSERT',
      payload: {
        workspaceId: nextBundle.workspace.id,
        expectedBaseRevision: nextBundle.workspace.sync.baseRevision,
        contentHash: hash,
      },
      createdAt: nextBundle.workspace.sync.updatedAt,
      retryCount: 0,
    });
    enqueued = true;
  }

  return { nextBundle, enqueued };
}

async function prepareAndMaybeEnqueueUpsert(bundle: WorkspaceBundle): Promise<WorkspaceBundle> {
  const { nextBundle, enqueued } = await withWorkspaceStorageLock(bundle.workspace.id, () =>
    prepareAndSaveBundleUnlocked(bundle)
  );
  if (enqueued) {
    await useAuthSyncStore.getState().refreshOutboxCount();
    getOutboxProcessorInstance().scheduleDrain();
  }
  return nextBundle;
}

interface LibraryState {
  items: WorkspaceSummary[];
  isLoading: boolean;
  error: string | null;
  filterClass: ClassCode | 'all';
  setFilterClass: (cls: ClassCode | 'all') => void;
  loadLibrary: () => Promise<WorkspaceSummary[]>;
  createEmptyLesson: (options?: {
    title?: string;
    subjectTheme?: 'os' | 'net' | 'cyber';
    teacherName?: string;
    curriculumRefs?: CurriculumRef[];
  }) => Promise<WorkspaceBundle>;
  createWorkspaceFromImport: (input: {
    title?: string;
    deck: LectureDeck;
    document: StudyDocument;
    teacherName?: string;
    curriculumRefs?: CurriculumRef[];
  }) => Promise<WorkspaceBundle>;
  createWorkspaceFromCanonicalBundle: (bundle: WorkspaceBundle) => Promise<WorkspaceBundle>;
  cloneFromSample: (sampleId: string, teacherName?: string) => Promise<WorkspaceBundle>;
  duplicateLesson: (id: string) => Promise<WorkspaceBundle | null>;
  deleteLesson: (id: string) => Promise<void>;
  renameLesson: (id: string, title: string) => Promise<WorkspaceBundle | null>;
  upsertSummaryFromBundle: (bundle: WorkspaceBundle) => void;
  resetForTests: () => void;
}

function subjectNameFromTheme(theme: 'os' | 'net' | 'cyber'): string {
  if (theme === 'net') return 'Počítačové sítě';
  if (theme === 'cyber') return 'Kybernetická bezpečnost';
  return 'Operační systémy';
}

function summaryFromBundle(bundle: WorkspaceBundle): WorkspaceSummary {
  const legacySlides = bundle.workspace.legacySnapshot?.deck.slides.length;
  const legacySections = bundle.workspace.legacySnapshot?.document.sections.length;
  const legacyQuestions = bundle.workspace.legacySnapshot?.document.quiz_bank?.length;

  return {
    id: bundle.workspace.id,
    title: bundle.workspace.title,
    subjectTheme: bundle.workspace.subjectTheme,
    authors: [...bundle.workspace.authors],
    tags: [...bundle.workspace.tags],
    curriculumRefs: [...bundle.workspace.curriculumRefs],
    slidesCount:
      bundle.decks.length > 0
        ? bundle.decks.reduce((sum, d) => sum + d.slides.length, 0)
        : (legacySlides ?? 0),
    sectionsCount: legacySections ?? bundle.document.sections.length,
    questionsCount: legacyQuestions ?? bundle.quizBank?.questions.length ?? 0,
    sync: { ...bundle.workspace.sync },
  };
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  items: [],
  isLoading: false,
  error: null,
  filterClass: 'all',

  setFilterClass: (filterClass) => set({ filterClass }),

  loadLibrary: async () => {
    set({ isLoading: true, error: null });
    try {
      const items = await listWorkspaces();
      set({ items, isLoading: false });
      return items;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      set({ error: message, isLoading: false });
      return [];
    }
  },

  createEmptyLesson: async (options) => {
    const title = (options?.title || 'Nová lekce').trim() || 'Nová lekce';
    const subjectTheme = options?.subjectTheme || 'os';
    const subject = subjectNameFromTheme(subjectTheme);
    const author = (options?.teacherName || '').trim() || 'Učitel';
    const today = new Date().toISOString().slice(0, 10);

    const deck: LectureDeck = {
      title,
      subject,
      author,
      slides: [
        {
          id: createId('slide'),
          title,
          type: 'theory',
          content: {
            bullet_points: ['Hlavní cíle hodiny', 'Klíčové pojmy k procvičení'],
          },
        },
      ],
    };

    const document: StudyDocument = {
      id: createUuid(),
      title,
      subject,
      author,
      school: 'VOŠ a SPŠE Františka Křižíka',
      date: today,
      tags: [],
      summary: `Studijní podklady k tématu ${title}.`,
      learning_objectives: ['Definovat základní pojmy tématu a použít je v praxi.'],
      sections: [
        {
          id: createId('sec'),
          title: 'Úvod do tématu',
          level: 2,
          content: 'Sem doplňte výkladový text nebo naimportujte Markdown.',
        },
      ],
      review_questions: [],
      quiz_bank: [],
    };

    const bundle = legacyBundleToCanonical({
      id: createUuid(),
      title,
      deck,
      document,
      curriculumRefs: options?.curriculumRefs,
      ownerUid: 'guest',
      syncStatus: 'local',
      baseRevision: 0,
      localRevision: 1,
    });

    const prepared = await prepareAndMaybeEnqueueUpsert(bundle);
    get().upsertSummaryFromBundle(prepared);
    return prepared;
  },

  createWorkspaceFromCanonicalBundle: async (bundle) => {
    const prepared = await prepareAndMaybeEnqueueUpsert(bundle);
    get().upsertSummaryFromBundle(prepared);
    return prepared;
  },

  createWorkspaceFromImport: async (input) => {
    const author = (input.teacherName || '').trim();
    const deck = {
      ...input.deck,
      author: input.deck.author || author || 'Učitel',
    };
    const document = {
      ...input.document,
      author: input.document.author || author || 'Učitel',
    };

    const bundle = legacyBundleToCanonical({
      id: createUuid(),
      title: input.title || document.title || deck.title,
      deck,
      document,
      curriculumRefs: input.curriculumRefs,
      ownerUid: 'guest',
      syncStatus: 'local',
      baseRevision: 0,
      localRevision: 1,
    });

    const prepared = await prepareAndMaybeEnqueueUpsert(bundle);
    get().upsertSummaryFromBundle(prepared);
    return prepared;
  },

  cloneFromSample: async (sampleId, teacherName) => {
    const bundle = createWorkspaceFromSample(sampleId, {
      teacherName,
      ownerUid: 'guest',
    });
    const prepared = await prepareAndMaybeEnqueueUpsert(bundle);
    get().upsertSummaryFromBundle(prepared);
    return prepared;
  },

  duplicateLesson: async (id) => {
    const source = await withWorkspaceStorageLock(id, () => loadWorkspaceBundle(id));
    if (!source) return null;

    const legacy = canonicalToLegacyBundle(source);
    const clonedTitle = `${source.workspace.title} (kopie)`;
    legacy.deck.title = clonedTitle;
    legacy.document.title = clonedTitle;
    const newWorkspaceId = createUuid();
    const newDocId = createUuid();
    legacy.document.id = newDocId;

    const newSourceId = source.sourceMaterial ? createUuid() : undefined;
    const clonedSourceMaterial = source.sourceMaterial
      ? {
          ...structuredClone(source.sourceMaterial),
          id: newSourceId!,
          projectId: newWorkspaceId,
        }
      : null;

    const clonedDocument = {
      ...structuredClone(source.document),
      id: newDocId,
      projectId: newWorkspaceId,
      ...(newSourceId ? { sourceId: newSourceId } : {}),
      title: clonedTitle,
    };

    const clonedDecks = source.decks.map((d, idx) => ({
      ...structuredClone(d),
      id: createUuid(),
      projectId: newWorkspaceId,
      ...(newSourceId && d.sourceId ? { sourceId: newSourceId } : {}),
      ...(idx === 0 ? { title: clonedTitle } : {}),
    }));

    const clonedQuizBank = source.quizBank
      ? {
          ...structuredClone(source.quizBank),
          id: createUuid(),
          projectId: newWorkspaceId,
          title: `Test: ${clonedTitle}`,
        }
      : null;

    const duplicated = legacyBundleToCanonical({
      id: newWorkspaceId,
      title: clonedTitle,
      deck: legacy.deck,
      document: legacy.document,
      existingDecks: clonedDecks,
      existingDocument: clonedDocument,
      existingQuizBank: clonedQuizBank,
      sourceMaterial: clonedSourceMaterial,
      curriculumRefs: [...source.workspace.curriculumRefs],
      ownerUid: 'guest',
      syncStatus: 'local',
      baseRevision: 0,
      localRevision: 1,
    });

    const prepared = await prepareAndMaybeEnqueueUpsert(duplicated);
    get().upsertSummaryFromBundle(prepared);
    return prepared;
  },

  deleteLesson: async (id) => {
    const authState = useAuthSyncStore.getState();
    const isAuthedTeacher =
      authState.authStatus === 'authenticated' &&
      authState.isTeacherVerified &&
      Boolean(authState.user);

    const shouldSyncDelete = await withWorkspaceStorageLock(id, async () => {
      const existing = await loadWorkspaceBundle(id);
      const syncDelete =
        isAuthedTeacher && Boolean(existing && existing.workspace.sync.baseRevision > 0);
      await deleteWorkspace(
        id,
        syncDelete ? { soft: true, enqueueOutbox: true } : undefined
      );
      return syncDelete;
    });

    if (shouldSyncDelete) {
      await authState.refreshOutboxCount();
      getOutboxProcessorInstance().scheduleDrain();
    }
    const meta = await getWorkspaceMeta();
    if (meta && meta.lastOpenedProjectId === id) {
      await saveWorkspaceMeta({
        ...meta,
        lastOpenedProjectId: null,
      });
    }
    set((state) => ({
      items: state.items.filter((item) => item.id !== id),
    }));
  },

  renameLesson: async (id, title) => {
    const cleanTitle = title.trim();
    if (!cleanTitle) return null;

    const result = await withWorkspaceStorageLock(id, async () => {
      const existing = await loadWorkspaceBundle(id);
      if (!existing) return null;

      const legacy = canonicalToLegacyBundle(existing);
      legacy.deck.title = cleanTitle;
      legacy.document.title = cleanTitle;

      const updated = legacyBundleToCanonical({
        id,
        title: cleanTitle,
        deck: legacy.deck,
        document: legacy.document,
        existingWorkspace: existing.workspace,
        existingDecks: existing.decks,
        existingDocument: existing.document,
        existingQuizBank: existing.quizBank || null,
        sourceMaterial: existing.sourceMaterial || null,
        curriculumRefs: [...existing.workspace.curriculumRefs],
      });

      return prepareAndSaveBundleUnlocked(updated);
    });

    if (!result) return null;
    if (result.enqueued) {
      await useAuthSyncStore.getState().refreshOutboxCount();
      getOutboxProcessorInstance().scheduleDrain();
    }
    get().upsertSummaryFromBundle(result.nextBundle);
    return result.nextBundle;
  },

  upsertSummaryFromBundle: (bundle) => {
    if (bundle.workspace.sync.deletedAt) return;
    const summary = summaryFromBundle(bundle);
    set((state) => {
      const rest = state.items.filter((item) => item.id !== summary.id);
      return {
        items: [summary, ...rest].sort((a, b) =>
          b.sync.updatedAt.localeCompare(a.sync.updatedAt)
        ),
      };
    });
  },

  resetForTests: () =>
    set({
      items: [],
      isLoading: false,
      error: null,
      filterClass: 'all',
    }),
}));
