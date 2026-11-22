import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  createInMemoryStorageDriver,
  resetStorageClientForTests,
  setStorageDriverForTests,
} from '../services/storage/idbClient';
import { createDefaultAppSettings } from '../services/storage/localMigration';
import { useLibraryStore } from '../core/store/useLibraryStore';
import { createUuid } from '../core/utils/ids';
import {
  exportAllWorkspacesToPortablePackage,
  exportWorkspaceToPortablePackage,
  parsePortablePackage,
} from '../services/sync/portablePackage';
import { importPortablePackage } from '../services/sync/mergeEngine';
import type { TeacherUser } from '../services/auth/authService';
import type { WorkspaceBundle } from '../core/types/workspace';

describe('Phase 3 Track A — Portable .oneapp.json Package (Case 3)', () => {
  beforeEach(() => {
    useLibraryStore.getState().resetForTests();
    setStorageDriverForTests(createInMemoryStorageDriver());
  });

  afterEach(() => {
    resetStorageClientForTests();
  });

  it('preserves workspace ID, localDraftId, contentHash, revisions, multi-deck (3x45m), quizBank, curriculumRefs, and sourceMaterial', async () => {
    const driver = createInMemoryStorageDriver();
    setStorageDriverForTests(driver);

    // Seed AppSettings with secrets that MUST NEVER be exported
    const settings = createDefaultAppSettings();
    settings.ai.providers.gemini.apiKey = 'AIza_SUPER_SECRET_KEY';
    settings.publish.personalPat = 'ghp_SUPER_SECRET_PAT';
    await driver.saveSettings(settings);

    const wsId = createUuid();
    const draftId = createUuid();
    const docId = createUuid();
    const qbId = createUuid();
    const srcId = createUuid();
    const syncBase = {
      localDraftId: draftId,
      deviceId: 'webview-dev-1',
      ownerUid: 'guest' as const,
      visibility: 'private' as const,
      contentHash: 'initial-hash',
      baseRevision: 0,
      localRevision: 4,
      updatedAt: '2026-11-20T12:00:00.000Z',
      syncStatus: 'local' as const,
    };

    const bundle: WorkspaceBundle = {
      workspace: {
        id: wsId,
        title: 'Bash a shell v Linuxu',
        subjectTheme: 'os',
        authors: ['Mgr. Filip Hanel'],
        tags: ['bash', 'linux'],
        curriculumRefs: [{ planId: 'plan_3op', classCode: '3Op', unitId: 'u4', labId: 'lab5' }],
        sourceIds: [srcId],
        documentIds: [docId],
        deckIds: ['d1', 'd2', 'd3'],
        quizBankId: qbId,
        cmdLabAssignments: [],
        sync: syncBase,
      },
      sourceMaterial: {
        id: srcId,
        projectId: wsId,
        originType: 'markdown',
        fileName: 'bash_zdroj.md',
        rawText: '# Bash a shell\n**Rozsah:** 3 × 45 minut',
        citations: [{ id: 'c1', label: 'GNU Bash', url: 'https://gnu.org', kind: 'docs' }],
        sync: syncBase,
      },
      document: {
        id: docId,
        projectId: wsId,
        sourceId: srcId,
        title: 'Bash a shell v Linuxu',
        summary: 'Shrnutí',
        learningObjectives: ['Ovládat shell'],
        sections: [{ id: 's1', title: 'Úvod', level: 2, blocks: [], children: [] }],
        citationIds: ['c1'],
        sync: syncBase,
      },
      decks: [1, 2, 3].map((part) => ({
        id: `d${part}`,
        projectId: wsId,
        title: `Bash (${part}/3)`,
        lessonPartIndex: part,
        lessonPartTotal: 3,
        durationMinutes: 45,
        template: 'op2',
        slides: [{ id: `sl-${part}`, order: 0, title: `Slide ${part}`, layout: 'single_column', primaryBlocks: [] }],
        sync: syncBase,
      })),
      quizBank: {
        id: qbId,
        projectId: wsId,
        title: 'Test Bash',
        settings: {
          shuffleQuestions: true,
          shuffleOptions: true,
          antiCheatMode: 'warn_threshold',
          maxBlurWarnings: 3,
          passingScorePercent: 60,
        },
        questions: [
          {
            id: 'q1',
            order: 0,
            type: 'short_answer',
            prompt: 'Který příkaz vypíše aktuální adresář?',
            points: 1,
            difficulty: 'easy',
            answerKey: { expectedText: 'pwd' },
          },
        ],
        sync: syncBase,
      },
    };

    await driver.saveWorkspaceBundle(bundle);
    const pkg = await exportWorkspaceToPortablePackage(wsId, driver);
    const serialized = JSON.stringify(pkg);

    // Must never contain AI keys or personal PAT
    expect(serialized).not.toContain('AIza_SUPER_SECRET_KEY');
    expect(serialized).not.toContain('ghp_SUPER_SECRET_PAT');

    const parsed = parsePortablePackage(serialized);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const exported = parsed.pkg.workspaces[0];
    expect(exported.workspace.id).toBe(wsId);
    expect(exported.workspace.sync.localDraftId).toBe(draftId);
    expect(exported.workspace.sync.localRevision).toBe(4);
    expect(exported.workspace.sync.baseRevision).toBe(0);
    expect(exported.workspace.sync.contentHash).toMatch(/^[a-f0-9]{64}$/);
    expect(exported.decks).toHaveLength(3);
    expect(exported.quizBank?.questions).toHaveLength(1);
    expect(exported.sourceMaterial?.fileName).toBe('bash_zdroj.md');
    expect(exported.workspace.curriculumRefs[0]?.labId).toBe('lab5');

    // Case 3 round-trip import into authenticated Chrome without duplicates
    const chromeDriver = createInMemoryStorageDriver();
    const user: TeacherUser = {
      uid: 'uid-teacher-1',
      email: 'adam.ryba@skolakrizik.cz',
      displayName: 'Bc. Adam Ryba',
      emailVerified: true,
      role: 'teacher',
    };
    const firstImport = await importPortablePackage(parsed.pkg, {
      currentUser: user,
      storage: chromeDriver,
    });
    expect(firstImport.importedWorkspaceIds).toEqual([wsId]);
    expect(firstImport.conflictsCount).toBe(0);

    // Re-importing same package is idempotent (no duplicate workspace created)
    const secondImport = await importPortablePackage(parsed.pkg, {
      currentUser: user,
      storage: chromeDriver,
    });
    expect(secondImport.conflictsCount).toBe(0);
    const allInChrome = await chromeDriver.listWorkspaces();
    expect(allInChrome).toHaveLength(1);
    expect(allInChrome[0].sync.ownerUid).toBe('uid-teacher-1');
  });

  it('rejects corrupted or invalid .oneapp.json payloads with Czech error messages', async () => {
    expect(parsePortablePackage('')).toEqual({
      ok: false,
      error: 'Soubor .oneapp.json je prázdný.',
    });
    expect(parsePortablePackage('{bad json').ok).toBe(false);

    const wrongFormat = parsePortablePackage({
      format: 'legacy-unknown',
      schemaVersion: 1,
      exportedAt: '2026-11-20T12:00:00Z',
      exportedFromDeviceId: 'dev-1',
      workspaces: [],
    });
    expect(wrongFormat.ok).toBe(false);
    if (!wrongFormat.ok) {
      expect(wrongFormat.error).toContain('Neplatná struktura balíčku .oneapp.json');
    }

    const driver = createInMemoryStorageDriver();
    await expect(exportAllWorkspacesToPortablePackage(driver)).rejects.toThrow(
      'V lokální knihovně nejsou žádné lekce k exportu.'
    );
  });
});
