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
} from '../../services/storage/idbClient';
import { createWorkspaceFromSample } from '../../services/storage/sampleGallery';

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

    await saveWorkspaceBundle(bundle);
    get().upsertSummaryFromBundle(bundle);
    return bundle;
  },

  createWorkspaceFromCanonicalBundle: async (bundle) => {
    await saveWorkspaceBundle(bundle);
    get().upsertSummaryFromBundle(bundle);
    return bundle;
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

    await saveWorkspaceBundle(bundle);
    get().upsertSummaryFromBundle(bundle);
    return bundle;
  },

  cloneFromSample: async (sampleId, teacherName) => {
    const bundle = createWorkspaceFromSample(sampleId, {
      teacherName,
      ownerUid: 'guest',
    });
    await saveWorkspaceBundle(bundle);
    get().upsertSummaryFromBundle(bundle);
    return bundle;
  },

  duplicateLesson: async (id) => {
    const source = await loadWorkspaceBundle(id);
    if (!source) return null;

    const legacy = canonicalToLegacyBundle(source);
    const clonedTitle = `${source.workspace.title} (kopie)`;
    legacy.deck.title = clonedTitle;
    legacy.document.title = clonedTitle;
    legacy.document.id = createUuid();

    const duplicated = legacyBundleToCanonical({
      id: createUuid(),
      title: clonedTitle,
      deck: legacy.deck,
      document: legacy.document,
      curriculumRefs: [...source.workspace.curriculumRefs],
      ownerUid: 'guest',
      syncStatus: 'local',
      baseRevision: 0,
      localRevision: 1,
    });

    await saveWorkspaceBundle(duplicated);
    get().upsertSummaryFromBundle(duplicated);
    return duplicated;
  },

  deleteLesson: async (id) => {
    await deleteWorkspace(id);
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
    });

    await saveWorkspaceBundle(updated);
    get().upsertSummaryFromBundle(updated);
    return updated;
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
