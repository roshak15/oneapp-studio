import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import { SettingsScreen } from '../features/settings/SettingsScreen';
import { ExportModal } from '../features/publish/ExportModal';
import { LessonSharePage } from '../app/RoutePages';
import { NotificationProvider } from '../shared/ui/notifications';
import { useSettingsStore } from '../core/store/useSettingsStore';
import { useAuthSyncStore } from '../core/store/useAuthSyncStore';
import { useWorkspaceStore } from '../core/store/useWorkspaceStore';
import { useLibraryStore } from '../core/store/useLibraryStore';
import {
  createInMemoryStorageDriver,
  resetStorageClientForTests,
  setStorageDriverForTests,
} from '../services/storage/idbClient';
import { createDefaultAppSettings } from '../services/storage/localMigration';
import type { LectureDeck } from '../core/types/presentation';
import type { StudyDocument } from '../core/types/document';
import { renderClientToHtml } from './testDomHelper';

const sampleDeck: LectureDeck = {
  title: 'Bash prezentace',
  subject: 'Operační systémy',
  author: 'Učitel',
  slides: [{ id: 's1', title: 'Úvod', type: 'theory', content: { bullet_points: ['Bod'] } }],
};

const sampleDoc: StudyDocument = {
  id: 'doc-1',
  title: 'Bash výpisky',
  subject: 'Operační systémy',
  author: 'Učitel',
  school: 'SPŠE',
  date: '2026-11-20',
  tags: [],
  summary: 'Shrnutí',
  learning_objectives: [],
  sections: [],
  review_questions: [],
};

describe('Phase 3 Track C — Settings Fallback, ExportModal & LessonSharePage', () => {
  beforeEach(() => {
    useSettingsStore.getState().resetSettingsForTests();
    useWorkspaceStore.getState().resetForTests();
    useLibraryStore.getState().resetForTests();
    useAuthSyncStore.setState({
      authStatus: 'guest',
      user: null,
      isTeacherVerified: false,
    });
    setStorageDriverForTests(createInMemoryStorageDriver());
  });

  afterEach(() => {
    resetStorageClientForTests();
  });

  it('createDefaultAppSettings defaults to school_proxy and SettingsScreen removes (Fáze 3) label', async () => {
    const def = createDefaultAppSettings();
    expect(def.publish.mode).toBe('school_proxy');

    await useSettingsStore.getState().hydrateSettings();
    const html = await renderClientToHtml(
      createElement(NotificationProvider, null, createElement(SettingsScreen))
    );

    expect(html).toContain('Školní proxy (@skolakrizik.cz)');
    expect(html).not.toContain('(Fáze 3)');
    expect(html).toContain('Školní publikační proxy vyžaduje přihlášení @skolakrizik.cz');
    expect(html).toContain('Záložní vlastní PAT');
  });

  it('ExportModal Classroom tab in school_proxy mode as guest does not force-open PAT input box', async () => {
    useSettingsStore.setState({
      isHydrated: true,
      settings: {
        ...createDefaultAppSettings(),
        publish: {
          mode: 'school_proxy',
          githubOwner: 'filiphanel-art',
          githubRepo: 'spse-materialy',
          githubBranch: 'main',
        },
      },
    });

    const guestHtml = await renderClientToHtml(
      createElement(
        NotificationProvider,
        null,
        createElement(ExportModal, {
          isOpen: true,
          onClose: () => {},
          deck: sampleDeck,
          document: sampleDoc,
          initialTab: 'classroom',
        })
      )
    );

    expect(guestHtml).toContain('Školní proxy: vyžaduje @skolakrizik.cz přihlášení');
    expect(guestHtml).toContain('Použít vlastní PAT');
    expect(guestHtml).not.toContain('Vložte svůj GitHub Personal Access Token');

    // Authenticated teacher in school_proxy shows email ready badge
    useAuthSyncStore.setState({
      authStatus: 'authenticated',
      isTeacherVerified: true,
      user: {
        uid: 'u-1',
        email: 'adam.ryba@skolakrizik.cz',
        displayName: 'Bc. Adam Ryba',
        emailVerified: true,
        role: 'teacher',
      },
    });

    const authedHtml = await renderClientToHtml(
      createElement(
        NotificationProvider,
        null,
        createElement(ExportModal, {
          isOpen: true,
          onClose: () => {},
          deck: sampleDeck,
          document: sampleDoc,
          initialTab: 'classroom',
        })
      )
    );
    expect(authedHtml).toContain('Školní proxy: adam.ryba@skolakrizik.cz');
  });

  it('ExportModal in personal_pat mode renders PAT config when no PAT is set', async () => {
    useSettingsStore.setState({
      isHydrated: true,
      settings: {
        ...createDefaultAppSettings(),
        publish: {
          mode: 'personal_pat',
          githubOwner: 'filiphanel-art',
          githubRepo: 'spse-materialy',
          githubBranch: 'main',
        },
      },
    });

    const html = await renderClientToHtml(
      createElement(
        NotificationProvider,
        null,
        createElement(ExportModal, {
          isOpen: true,
          onClose: () => {},
          deck: sampleDeck,
          document: sampleDoc,
          initialTab: 'classroom',
        })
      )
    );

    expect(html).toContain('Vložte svůj GitHub Personal Access Token');
  });

  it('LessonSharePage mounts cleanly and updatePublishedTargets persists githubPagesUrls', async () => {
    const bundle = await useLibraryStore.getState().createEmptyLesson({ title: 'Sdílená lekce' });
    await useWorkspaceStore.getState().openWorkspace(bundle.workspace.id);

    await useWorkspaceStore.getState().updatePublishedTargets({
      githubPagesUrls: ['https://filiphanel-art.github.io/spse-materialy/3OP/bash.html'],
      classroomLastSharedAt: '2026-11-20T12:00:00Z',
    });

    const updated = useWorkspaceStore.getState().workspace;
    expect(updated?.publishedTargets?.githubPagesUrls).toContain(
      'https://filiphanel-art.github.io/spse-materialy/3OP/bash.html'
    );

    const html = await renderClientToHtml(
      createElement(
        NotificationProvider,
        null,
        createElement(
          MemoryRouter,
          { initialEntries: [`/lessons/${bundle.workspace.id}/share`] },
          createElement(
            Routes,
            null,
            createElement(Route, {
              path: '/lessons/:lessonId/share',
              element: createElement(LessonSharePage),
            })
          )
        )
      )
    );

    expect(html.length).toBeGreaterThan(0);
  });
});
