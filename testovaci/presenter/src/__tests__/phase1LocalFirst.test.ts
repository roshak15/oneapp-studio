import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes, useRoutes } from 'react-router-dom';

import { createUuid } from '../core/utils/ids';
import {
  canonicalStringify,
  computeContentHashSync,
  sha256Hex,
  sha256HexSync,
} from '../core/utils/hash';
import { isEmbeddedBrowser, isIndexedDbAvailable } from '../core/utils/browserEnv';
import {
  canonicalToLegacyBundle,
  legacyBundleToCanonical,
} from '../core/types/legacy';
import {
  createInMemoryStorageDriver,
  getStorageBackendKind,
  getStorageClient,
  resetStorageClientForTests,
  setStorageDriverForTests,
  type StorageClient,
} from '../services/storage/idbClient';
import {
  createDefaultAppSettings,
  resetMigrationForTests,
  runLocalMigration,
} from '../services/storage/localMigration';
import {
  SAMPLE_TEMPLATES,
  createWorkspaceFromSample,
  getSampleTemplatePreview,
} from '../services/storage/sampleGallery';
import { SAMPLE_DECKS } from '../services/storage/sampleDecks';
import { SAMPLE_DOCUMENTS } from '../services/storage/sampleDocuments';
import { useWorkspaceStore } from '../core/store/useWorkspaceStore';
import { useLibraryStore } from '../core/store/useLibraryStore';
import { useSettingsStore } from '../core/store/useSettingsStore';
import { useAuthSyncStore } from '../core/store/useAuthSyncStore';
import { loadGeminiSettings, saveGeminiSettings } from '../features/ai/geminiBridge';
import { aiManager } from '../features/ai/AiManager';
import {
  getGitHubTokenSource,
  getStoredGitHubToken,
  saveGitHubPat,
} from '../features/publish/githubPublisher';
import { getProfileInitials, logoutSessionOnly } from '../services/auth/authService';
import { generateGasScript } from '../features/publish/exporters/gasExport';
import { generateMoodleGift } from '../features/publish/exporters/moodleExport';
import { StatusBadge } from '../shared/ui/StatusBadge';
import { LibraryDashboard } from '../features/library/LibraryDashboard';
import { SettingsScreen } from '../features/settings/SettingsScreen';
import { NotificationProvider } from '../shared/ui/notifications/NotificationProvider';
import { createAppRoutes } from '../app/routes';
import { CreateWorkspacePage, StudentReadPage } from '../app/RoutePages';
import { MaterialProvider } from '../core/state/MaterialProvider';
import { useMaterialActions } from '../core/state/materialContext';

const PRESENTER_ROOT = resolve(__dirname, '../..');

function createMockLocalStorage(initial?: Record<string, string>) {
  const map = new Map<string, string>(Object.entries(initial || {}));
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => map.clear(),
    get length() {
      return map.size;
    },
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    _map: map,
  };
}

function createFakeBrowserEnv(initialStorage?: Record<string, string>) {
  const localStorage = createMockLocalStorage(initialStorage);
  const docListeners = new Map<string, Array<() => void>>();
  const winListeners = new Map<string, Array<() => void>>();
  let visibilityState: 'visible' | 'hidden' = 'visible';

  const fakeDoc = {
    get visibilityState() {
      return visibilityState;
    },
    documentElement: {
      setAttribute: vi.fn(),
      getAttribute: vi.fn(() => null),
    },
    addEventListener: (type: string, fn: () => void) => {
      const list = docListeners.get(type) || [];
      list.push(fn);
      docListeners.set(type, list);
    },
    removeEventListener: (type: string, fn: () => void) => {
      docListeners.set(
        type,
        (docListeners.get(type) || []).filter((f) => f !== fn)
      );
    },
  };

  const reloadSpy = vi.fn();
  const fakeWin = {
    self: null as unknown,
    top: null as unknown,
    document: fakeDoc,
    localStorage,
    location: {
      search: '',
      href: 'http://localhost/',
      reload: reloadSpy,
    },
    matchMedia: () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
    addEventListener: (type: string, fn: () => void) => {
      const list = winListeners.get(type) || [];
      list.push(fn);
      winListeners.set(type, list);
    },
    removeEventListener: (type: string, fn: () => void) => {
      winListeners.set(
        type,
        (winListeners.get(type) || []).filter((f) => f !== fn)
      );
    },
  };
  fakeWin.self = fakeWin;
  fakeWin.top = fakeWin;

  vi.stubGlobal('window', fakeWin);
  vi.stubGlobal('document', fakeDoc);
  vi.stubGlobal('localStorage', localStorage);

  return {
    localStorage,
    reloadSpy,
    triggerVisibilityHidden: () => {
      visibilityState = 'hidden';
      for (const fn of docListeners.get('visibilitychange') || []) fn();
    },
    triggerPageHide: () => {
      for (const fn of winListeners.get('pagehide') || []) fn();
    },
    setFrameMismatch: () => {
      fakeWin.top = {};
    },
  };
}

describe('Phase 1: Local-First Core, Storage, Migration, Stores, Routing & UI', () => {
  beforeEach(() => {
    resetStorageClientForTests();
    resetMigrationForTests();
    useWorkspaceStore.getState().resetForTests();
    useLibraryStore.getState().resetForTests();
    useSettingsStore.getState().resetSettingsForTests();
    useAuthSyncStore.setState({
      authStatus: 'guest',
      user: null,
      syncBadge: 'local_draft',
      syncStatus: 'local',
      lastSavedAt: null,
      lastSyncedAt: null,
      pendingOutboxCount: 0,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    useWorkspaceStore.getState().disposeLifecycleListeners();
    resetStorageClientForTests();
    resetMigrationForTests();
  });

  describe('Core Utils & Legacy Bridge', () => {
    it('createUuid generates unique RFC 4122 v4 UUIDs', () => {
      const a = createUuid();
      const b = createUuid();
      expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      expect(b).not.toBe(a);
    });

    it('canonicalStringify and sha256Hex produce deterministic SHA-256 hashes', async () => {
      expect(sha256HexSync('abc')).toBe(
        'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
      );
      expect(await sha256Hex('abc')).toBe(
        'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
      );

      const s1 = canonicalStringify({ b: 2, a: 1, unused: undefined });
      const s2 = canonicalStringify({ a: 1, b: 2 });
      expect(s1).toBe(s2);

      const h1 = computeContentHashSync({ title: 'Test', sync: { updatedAt: 't1' } });
      const h2 = computeContentHashSync({ title: 'Test', sync: { updatedAt: 't2' } });
      expect(h1).toBe(h2);
    });

    it('detects embedded browser frames and WebView user agents', () => {
      const env = createFakeBrowserEnv();
      expect(isEmbeddedBrowser()).toBe(false);
      env.setFrameMismatch();
      expect(isEmbeddedBrowser()).toBe(true);

      vi.stubGlobal('window', {
        self: {},
        top: undefined,
      });
      const sameObj = {};
      vi.stubGlobal('window', { self: sameObj, top: sameObj });
      vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 Antigravity/1.0 Electron/31.0' });
      expect(isEmbeddedBrowser()).toBe(true);
    });

    it('round-trips legacy LectureDeck & StudyDocument losslessly through canonical bundle', () => {
      const bundle = legacyBundleToCanonical({
        id: 'ws-roundtrip',
        deck: SAMPLE_DECKS.os_processes,
        document: {
          ...SAMPLE_DOCUMENTS.os_processes,
          cmdlabPackId: 'processes-services',
          maturitaTopic: 7,
        },
      });
      const restored = canonicalToLegacyBundle(bundle);
      expect(restored.deck.title).toBe(SAMPLE_DECKS.os_processes.title);
      expect(restored.deck.slides).toHaveLength(SAMPLE_DECKS.os_processes.slides.length);
      expect(restored.document.sections).toHaveLength(SAMPLE_DOCUMENTS.os_processes.sections.length);
      expect(restored.document.cmdlabPackId).toBe('processes-services');
      expect(restored.document.maturitaTopic).toBe(7);
    });
  });

  describe('Storage Driver, Migration & Sample Gallery', () => {
    it('falls back transparently to InMemoryStorageDriver when indexedDB is unavailable', async () => {
      expect(isIndexedDbAvailable()).toBe(false);
      const client = await getStorageClient();
      expect(client.kind).toBe('memory');
      expect(getStorageBackendKind()).toBe('memory');

      const bundle = createWorkspaceFromSample('ps_sockets');
      await client.saveWorkspaceBundle(bundle);
      const loaded = await client.loadWorkspaceBundle(bundle.workspace.id);
      expect(loaded?.workspace.id).toBe(bundle.workspace.id);

      const list = await client.listWorkspaces();
      expect(list.map((w) => w.id)).toContain(bundle.workspace.id);

      // Local-only workspace (baseRevision: 0) is hard-deleted
      await client.deleteWorkspace(bundle.workspace.id);
      expect(await client.loadWorkspaceBundle(bundle.workspace.id)).toBeNull();
    });

    it('migrates legacy AI keys, theme, PAT, and project slots idempotently without seeding os_processes', async () => {
      const driver = createInMemoryStorageDriver();
      setStorageDriverForTests(driver);

      const legacyDeck = {
        ...SAMPLE_DECKS.ps_sockets,
        title: 'Moje síťová lekce',
      };
      const legacyDoc = {
        ...SAMPLE_DOCUMENTS.ps_sockets,
        title: 'Moje síťová lekce',
      };

      createFakeBrowserEnv({
        'krizikprez.gemini.v1': JSON.stringify({ apiKey: 'gemini-legacy-key', model: 'gemini-2.0-flash' }),
        spse_byok_ai_settings: JSON.stringify({
          activeProvider: 'openai',
          keys: { openai: 'openai-key-999' },
          ollamaBaseUrl: 'http://localhost:11435',
          models: { openai: 'gpt-4o' },
        }),
        theme: 'dark',
        'subject-theme': 'net',
        spse_github_pat: 'ghp_legacy_pat_abc',
        spse_project_slots_index: JSON.stringify([
          { id: 'slot-1', name: 'Moje síťová lekce', updatedAt: 1700000000000 },
          { id: 'slot-corrupt', name: 'Rozbitý slot', updatedAt: 1700000000001 },
        ]),
        'spse_project_slot_slot-1': JSON.stringify({
          id: 'slot-1',
          name: 'Moje síťová lekce',
          deck: legacyDeck,
          document: legacyDoc,
          updatedAt: 1700000000000,
        }),
        'spse_project_slot_slot-corrupt': '{broken json',
      });

      const report = await runLocalMigration(driver);
      expect(report.aiMigrated).toBe(true);
      expect(report.projectsMigratedCount).toBe(1);
      expect(report.lastOpenedProjectId).toBe('migrated-slot-slot-1');

      const settings = await driver.getSettings();
      expect(settings?.colorScheme).toBe('dark');
      expect(settings?.defaultSubjectTheme).toBe('net');
      expect(settings?.ai.activeProvider).toBe('openai');
      expect(settings?.ai.providers.gemini.apiKey).toBe('gemini-legacy-key');
      expect(settings?.ai.providers.gemini.model).toBe('gemini-2.0-flash');
      expect(settings?.ai.providers.openai.apiKey).toBe('openai-key-999');
      expect(settings?.publish.personalPat).toBe('ghp_legacy_pat_abc');
      expect(settings?.migratedLegacyFlags).toEqual({
        aiUnifiedV2: true,
        localProjectsV2: true,
      });

      // Delete migrated project and re-run migration -> must NOT reappear
      await driver.deleteWorkspace('migrated-slot-slot-1');
      const report2 = await runLocalMigration(driver);
      expect(report2.projectsMigratedCount).toBe(0);
      expect(await driver.listWorkspaces()).toHaveLength(0);
    });

    it('keeps Sample Gallery isolated and creates fresh UUID copies', () => {
      expect(SAMPLE_TEMPLATES.map((t) => t.id)).toEqual([
        'os_processes',
        'ps_sockets',
        'www_servers',
        'www_servers_v2',
      ]);
      const originalTitle = SAMPLE_DECKS.os_processes.title;
      const preview = getSampleTemplatePreview('os_processes');
      expect(preview).not.toBeNull();
      preview!.deck.title = 'Mutated Preview';
      expect(SAMPLE_DECKS.os_processes.title).toBe(originalTitle);

      const copy = createWorkspaceFromSample('os_processes', {
        teacherName: 'Mgr. Jan Novák',
      });
      expect(copy.workspace.sync.ownerUid).toBe('guest');
      expect(copy.workspace.sync.syncStatus).toBe('local');
      expect(copy.workspace.authors).toContain('Mgr. Jan Novák');
      expect(copy.workspace.legacySnapshot?.deck.slides[0].id).not.toBe(
        SAMPLE_DECKS.os_processes.slides[0].id
      );
    });
  });

  describe('Zustand Stores: Autosave, Flush, Undo/Redo, Unified AI & Logout', () => {
    it('never loads os_processes on clean startup and autosaves with 400ms debounce + lifecycle flush', async () => {
      vi.useFakeTimers();
      const driver = createInMemoryStorageDriver();
      setStorageDriverForTests(driver);
      const env = createFakeBrowserEnv();

      const startupBundle = await useWorkspaceStore.getState().hydrateStartupWorkspace();
      expect(startupBundle).toBeNull();
      expect(useWorkspaceStore.getState().activeWorkspaceId).toBeNull();

      // Create empty lesson via library store and open it
      const created = await useLibraryStore.getState().createEmptyLesson({
        title: 'Bash lekce',
        subjectTheme: 'os',
      });
      await useWorkspaceStore.getState().openWorkspace(created.workspace.id);

      // Edit deck -> dirty, not flushed before 400ms
      useWorkspaceStore.getState().updateDeck((prev) => ({
        ...prev,
        title: 'Bash lekce — upraveno',
      }));
      expect(useWorkspaceStore.getState().isDirty).toBe(true);

      await vi.advanceTimersByTimeAsync(350);
      expect(useWorkspaceStore.getState().isDirty).toBe(true);

      await vi.advanceTimersByTimeAsync(100);
      expect(useWorkspaceStore.getState().isDirty).toBe(false);
      const savedAfterDebounce = await driver.loadWorkspaceBundle(created.workspace.id);
      expect(savedAfterDebounce?.workspace.title).toBe('Bash lekce — upraveno');

      // Test visibilitychange hidden immediate flush before 400ms
      const cleanupLifecycle = useWorkspaceStore.getState().initWorkspaceLifecycleFlush();
      useWorkspaceStore.getState().updateDocument((prev) => ({
        ...prev,
        summary: 'Okamžitý flush při skrytí záložky',
      }));
      expect(useWorkspaceStore.getState().isDirty).toBe(true);
      env.triggerVisibilityHidden();
      await vi.advanceTimersByTimeAsync(10);

      expect(useWorkspaceStore.getState().isDirty).toBe(false);
      const savedAfterVisibility = await driver.loadWorkspaceBundle(created.workspace.id);
      expect(savedAfterVisibility?.workspace.legacySnapshot?.document.summary).toBe(
        'Okamžitý flush při skrytí záložky'
      );

      // Test Undo & Redo across document and deck
      expect(useWorkspaceStore.getState().canUndo).toBe(true);
      expect(useWorkspaceStore.getState().undo()).toBe(true);
      expect(useWorkspaceStore.getState().legacyDocument?.summary).not.toBe(
        'Okamžitý flush při skrytí záložky'
      );
      expect(useWorkspaceStore.getState().redo()).toBe(true);
      expect(useWorkspaceStore.getState().legacyDocument?.summary).toBe(
        'Okamžitý flush při skrytí záložky'
      );

      // Simulate reload -> hydrateStartupWorkspace restores lastOpenedProjectId
      await useWorkspaceStore.getState().flushPendingSave();
      cleanupLifecycle();
      useWorkspaceStore.getState().resetForTests();
      const restored = await useWorkspaceStore.getState().hydrateStartupWorkspace();
      expect(restored?.workspace.id).toBe(created.workspace.id);
      expect(restored?.workspace.title).toBe('Bash lekce — upraveno');
    });

    it('unifies GeminiBridge, AiManager, and GitHub PAT through useSettingsStore when hydrated', async () => {
      const driver = createInMemoryStorageDriver();
      setStorageDriverForTests(driver);
      await useSettingsStore.getState().hydrateSettings();

      saveGeminiSettings({ apiKey: 'unified-gem-key', model: 'gemini-2.5-pro' });
      expect(useSettingsStore.getState().settings.ai.providers.gemini).toEqual({
        apiKey: 'unified-gem-key',
        model: 'gemini-2.5-pro',
      });
      expect(aiManager.getKeyForProvider('gemini')).toBe('unified-gem-key');
      expect(aiManager.getModelForProvider('gemini')).toBe('gemini-2.5-pro');

      aiManager.saveSettings({
        activeProvider: 'claude',
        keys: { claude: 'unified-claude-key' },
      });
      expect(useSettingsStore.getState().settings.ai.activeProvider).toBe('claude');
      expect(loadGeminiSettings().apiKey).toBe('unified-gem-key');

      saveGitHubPat('ghp_unified_idb_pat');
      expect(useSettingsStore.getState().settings.publish.personalPat).toBe('ghp_unified_idb_pat');
      expect(getStoredGitHubToken()).toBe('ghp_unified_idb_pat');
      expect(getGitHubTokenSource()).toBe('pat');
    });

    it('logoutSessionOnly never calls window.location.reload and preserves IDB workspaces & PAT', async () => {
      const driver = createInMemoryStorageDriver();
      setStorageDriverForTests(driver);
      const env = createFakeBrowserEnv({
        GITHUB_OAUTH_TOKEN: 'transient_oauth_123',
      });
      await useSettingsStore.getState().hydrateSettings();
      await useSettingsStore.getState().updatePublishConfig({ personalPat: 'ghp_keep_me' });
      const created = await useLibraryStore.getState().createEmptyLesson({ title: 'Důležitá lekce' });

      useAuthSyncStore.getState().setAuthSession(
        { uid: 'u1', email: 'ucitel@skolakrizik.cz', displayName: 'Bc. Adam Ryba' },
        'authenticated'
      );

      await useAuthSyncStore.getState().logout();
      expect(env.reloadSpy).not.toHaveBeenCalled();
      expect(env.localStorage.getItem('GITHUB_OAUTH_TOKEN')).toBeNull();
      expect(useAuthSyncStore.getState().authStatus).toBe('guest');
      expect(await driver.loadWorkspaceBundle(created.workspace.id)).not.toBeNull();
      expect(useSettingsStore.getState().settings.publish.personalPat).toBe('ghp_keep_me');

      await logoutSessionOnly();
      expect(env.reloadSpy).not.toHaveBeenCalled();
      expect(getProfileInitials('Bc. Adam Ryba')).toBe('AR');
      expect(getProfileInitials(undefined, 'zbynek.suchy@skolakrizik.cz')).toBe('ZS');
    });
  });

  describe('AuthGate Removal, Routing, Library Empty-State & Exporter Fixes', () => {
    it('removes AuthGate from main.tsx and hardcoded identity from AppShell/Header', () => {
      const mainSrc = readFileSync(resolve(PRESENTER_ROOT, 'src/app/main.tsx'), 'utf-8');
      const shellSrc = readFileSync(resolve(PRESENTER_ROOT, 'src/app/AppShell.tsx'), 'utf-8');
      const headerSrc = readFileSync(resolve(PRESENTER_ROOT, 'src/app/Header.tsx'), 'utf-8');

      expect(mainSrc).not.toContain('AuthGate');
      expect(shellSrc).not.toContain('"FH"');
      expect(shellSrc).not.toContain('Filip Hanel');
      expect(shellSrc).not.toContain('filiphanel-art');
      expect(shellSrc).not.toContain('window.location.reload');
      expect(headerSrc).not.toContain('"FH"');
      expect(headerSrc).not.toContain('Filip Hanel');
      expect(headerSrc).not.toContain('filiphanel-art');
      expect(headerSrc).not.toContain('window.location.reload');
    });

    it('renders StatusBadge labels and LibraryDashboard empty-state without loading os_processes', () => {
      expect(renderToStaticMarkup(createElement(StatusBadge, { variant: 'draft_unlinked' }))).toContain(
        'Lokální koncept'
      );
      expect(renderToStaticMarkup(createElement(StatusBadge, { variant: 'offline_saved' }))).toContain(
        'Uloženo offline'
      );
      expect(renderToStaticMarkup(createElement(StatusBadge, { variant: 'synced' }))).toContain(
        'Synchronizováno'
      );
      expect(renderToStaticMarkup(createElement(StatusBadge, { variant: 'guest_mode' }))).toContain(
        'Nepřihlášený režim'
      );

      const html = renderToStaticMarkup(
        createElement(
          NotificationProvider,
          null,
          createElement(
            MemoryRouter,
            { initialEntries: ['/library'] },
            createElement(LibraryDashboard, { initialTab: 'lessons' })
          )
        )
      );
      expect(html).toContain('Zatím nemáte žádné vlastní lekce');
      expect(html).not.toContain('Volání fork()');
    });

    it('routes teacher & student paths without AuthGate and redirects legacy ?pack= / ?quiz=', () => {
      function RouteHarness() {
        return useRoutes(createAppRoutes());
      }

      const renderRoute = (initialEntry: string) =>
        renderToStaticMarkup(
          createElement(
            NotificationProvider,
            null,
            createElement(
              MemoryRouter,
              { initialEntries: [initialEntry] },
              createElement(RouteHarness)
            )
          )
        );

      const playHtml = renderRoute('/play');
      expect(playHtml).toContain('Studentský portál');
      expect(playHtml).toContain('Vstup pro studenty');
      expect(playHtml).not.toContain('Přihlásit se přes GitHub');

      const settingsRouteHtml = renderRoute('/settings');
      expect(settingsRouteHtml).toContain('OneAPP Studio');
      expect(settingsRouteHtml).toContain('Nepřihlášený režim');
      expect(settingsRouteHtml).not.toContain('Přihlásit se přes GitHub');

      const settingsScreenHtml = renderToStaticMarkup(
        createElement(NotificationProvider, null, createElement(SettingsScreen))
      );
      expect(settingsScreenHtml).toContain('Nastavení aplikace');
      expect(settingsScreenHtml).toContain('Sjednocené nastavení AI poskytovatelů');
      expect(settingsScreenHtml).toContain('Nepřihlášený režim');

      // Legacy ?pack= redirect target mounts StudentShell + CmdLab route cleanly
      const labHtml = renderRoute('/play/lab/firewall-ufw');
      expect(labHtml).toContain('Studentský portál');
    });

    it('sanitizes standalone CR, LS, and PS characters in gasExport and moodleExport comments', () => {
      const evilDoc = {
        ...SAMPLE_DOCUMENTS.os_processes,
        title: 'Lekce\r// injected\u2028line\u2029break',
        subject: 'OS\rSubject\u2028Test',
        quiz_bank: [
          {
            id: 'q1',
            text: 'Otázka?',
            type: 'true_false' as const,
            correct_index: 0,
            points: 1,
          },
        ],
      };

      const gas = generateGasScript(evilDoc);
      const gasHeaderLines = gas.split('\n').slice(0, 5).join('\n');
      expect(gasHeaderLines).not.toContain('\r');
      expect(gasHeaderLines).not.toContain('\u2028');
      expect(gasHeaderLines).not.toContain('\u2029');
      expect(gas).toContain('// Dokument: Lekce // injected line break');
      expect(gas).toContain('// Předmět: OS Subject Test');

      const moodle = generateMoodleGift(evilDoc);
      const moodleHeaderLines = moodle.split('\n').slice(0, 3).join('\n');
      expect(moodleHeaderLines).not.toContain('\r');
      expect(moodleHeaderLines).not.toContain('\u2028');
      expect(moodleHeaderLines).not.toContain('\u2029');
      expect(moodle).toContain('// Kurz: OS Subject Test');
      expect(moodle).toContain('// Téma: Lekce // injected line break');
    });
  });

  describe('Phase 1 Iteration 2 Remediation Regressions', () => {
    let activeRoots: Root[] = [];

    function createMiniDom(initialStorage?: Record<string, string>) {
      type ListenerEntry = { listener: (ev: unknown) => void; capture: boolean };
      const localStorage = createMockLocalStorage(initialStorage);

      class MiniEvent {
        type: string;
        bubbles: boolean;
        cancelable: boolean;
        defaultPrevented = false;
        propagationStopped = false;
        target: MiniNode | null = null;
        currentTarget: MiniNode | null = null;

        constructor(type: string, init?: { bubbles?: boolean; cancelable?: boolean }) {
          this.type = type;
          this.bubbles = Boolean(init?.bubbles);
          this.cancelable = Boolean(init?.cancelable);
        }
        preventDefault() {
          if (this.cancelable) this.defaultPrevented = true;
        }
        stopPropagation() {
          this.propagationStopped = true;
        }
        stopImmediatePropagation() {
          this.propagationStopped = true;
        }
      }

      class MiniNode {
        nodeType: number;
        nodeName: string;
        parentNode: MiniNode | null = null;
        childNodes: MiniNode[] = [];
        ownerDocument: MiniDocument | null = null;
        private listeners = new Map<string, ListenerEntry[]>();

        constructor(nodeType: number, nodeName: string, ownerDocument: MiniDocument | null = null) {
          this.nodeType = nodeType;
          this.nodeName = nodeName;
          this.ownerDocument = ownerDocument;
        }
        get firstChild(): MiniNode | null {
          return this.childNodes[0] ?? null;
        }
        get lastChild(): MiniNode | null {
          return this.childNodes[this.childNodes.length - 1] ?? null;
        }
        get nextSibling(): MiniNode | null {
          if (!this.parentNode) return null;
          const idx = this.parentNode.childNodes.indexOf(this);
          return idx >= 0 ? this.parentNode.childNodes[idx + 1] ?? null : null;
        }
        get previousSibling(): MiniNode | null {
          if (!this.parentNode) return null;
          const idx = this.parentNode.childNodes.indexOf(this);
          return idx > 0 ? this.parentNode.childNodes[idx - 1] ?? null : null;
        }
        get textContent(): string {
          return this.childNodes.map((c) => c.textContent).join('');
        }
        set textContent(value: string) {
          for (const child of [...this.childNodes]) this.removeChild(child);
          if (value) this.appendChild(new MiniText(String(value), this.ownerDocument));
        }
        appendChild(child: MiniNode): MiniNode {
          if (child.nodeType === 11) {
            for (const fragChild of [...child.childNodes]) this.appendChild(fragChild);
            return child;
          }
          if (child.parentNode) child.parentNode.removeChild(child);
          child.parentNode = this;
          this.childNodes.push(child);
          return child;
        }
        insertBefore(newNode: MiniNode, refNode: MiniNode | null): MiniNode {
          if (!refNode) return this.appendChild(newNode);
          if (newNode.nodeType === 11) {
            for (const fragChild of [...newNode.childNodes]) this.insertBefore(fragChild, refNode);
            return newNode;
          }
          if (newNode.parentNode) newNode.parentNode.removeChild(newNode);
          const idx = this.childNodes.indexOf(refNode);
          if (idx === -1) return this.appendChild(newNode);
          newNode.parentNode = this;
          this.childNodes.splice(idx, 0, newNode);
          return newNode;
        }
        removeChild(child: MiniNode): MiniNode {
          const idx = this.childNodes.indexOf(child);
          if (idx !== -1) {
            this.childNodes.splice(idx, 1);
            child.parentNode = null;
          }
          return child;
        }
        replaceChild(newChild: MiniNode, oldChild: MiniNode): MiniNode {
          this.insertBefore(newChild, oldChild);
          this.removeChild(oldChild);
          return oldChild;
        }
        addEventListener(type: string, listener: (ev: unknown) => void, options?: boolean | { capture?: boolean }) {
          const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
          const list = this.listeners.get(type) ?? [];
          list.push({ listener, capture });
          this.listeners.set(type, list);
        }
        removeEventListener(type: string, listener: (ev: unknown) => void, options?: boolean | { capture?: boolean }) {
          const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
          const list = this.listeners.get(type);
          if (!list) return;
          this.listeners.set(
            type,
            list.filter((entry) => entry.listener !== listener || entry.capture !== capture)
          );
        }
        dispatchEvent(event: MiniEvent): boolean {
          event.target = this;
          const chain: MiniNode[] = [this];
          let curr: MiniNode | null = this.parentNode;
          while (curr) {
            chain.push(curr);
            curr = curr.parentNode;
          }
          for (let i = chain.length - 1; i >= 0; i--) {
            if (event.propagationStopped) break;
            const node = chain[i];
            event.currentTarget = node;
            for (const entry of [...(node.listeners.get(event.type) ?? [])]) {
              if (entry.capture) entry.listener(event);
            }
          }
          for (let i = 0; i < chain.length; i++) {
            if (event.propagationStopped) break;
            if (i > 0 && !event.bubbles) break;
            const node = chain[i];
            event.currentTarget = node;
            for (const entry of [...(node.listeners.get(event.type) ?? [])]) {
              if (!entry.capture) entry.listener(event);
            }
          }
          return !event.defaultPrevented;
        }
      }

      class MiniText extends MiniNode {
        data: string;
        constructor(data: string, ownerDocument: MiniDocument | null = null) {
          super(3, '#text', ownerDocument);
          this.data = data;
        }
        get nodeValue(): string {
          return this.data;
        }
        set nodeValue(val: string) {
          this.data = val;
        }
        get textContent(): string {
          return this.data;
        }
        set textContent(val: string) {
          this.data = val;
        }
      }

      class MiniComment extends MiniNode {
        data: string;
        constructor(data: string, ownerDocument: MiniDocument | null = null) {
          super(8, '#comment', ownerDocument);
          this.data = data;
        }
      }

      class MiniFragment extends MiniNode {
        constructor(ownerDocument: MiniDocument | null = null) {
          super(11, '#document-fragment', ownerDocument);
        }
      }

      class MiniElement extends MiniNode {
        tagName: string;
        namespaceURI: string | null;
        attributes = new Map<string, string>();
        style: Record<string, unknown> = {
          setProperty(prop: string, val: string) {
            this[prop] = val;
          },
          removeProperty(prop: string) {
            delete this[prop];
          },
        };
        disabled = false;
        selected = false;
        defaultSelected = false;
        value = '';
        checked = false;
        type = '';
        get options(): MiniElement[] {
          return this.querySelectorAll('option');
        }
        classList = {
          add: (...cls: string[]) => {
            const set = new Set((this.className || '').split(/\s+/).filter(Boolean));
            cls.forEach((c) => set.add(c));
            this.className = Array.from(set).join(' ');
          },
          remove: (...cls: string[]) => {
            const removeSet = new Set(cls);
            this.className = (this.className || '')
              .split(/\s+/)
              .filter((c) => c && !removeSet.has(c))
              .join(' ');
          },
          contains: (cls: string) => (this.className || '').split(/\s+/).includes(cls),
        };

        constructor(tagName: string, ownerDocument: MiniDocument | null = null, ns: string | null = null) {
          super(1, tagName.toUpperCase(), ownerDocument);
          this.tagName = tagName.toUpperCase();
          this.namespaceURI = ns;
        }
        get className(): string {
          return this.attributes.get('class') ?? '';
        }
        set className(val: string) {
          this.attributes.set('class', val);
        }
        get id(): string {
          return this.attributes.get('id') ?? '';
        }
        set id(val: string) {
          this.attributes.set('id', val);
        }
        get innerHTML(): string {
          return this.textContent;
        }
        set innerHTML(val: string) {
          this.textContent = val;
        }
        setAttribute(name: string, value: string) {
          this.attributes.set(name, String(value));
          if (name === 'disabled') this.disabled = true;
        }
        getAttribute(name: string): string | null {
          return this.attributes.get(name) ?? null;
        }
        removeAttribute(name: string) {
          this.attributes.delete(name);
          if (name === 'disabled') this.disabled = false;
        }
        hasAttribute(name: string): boolean {
          return this.attributes.has(name);
        }
        focus() {}
        blur() {}
        scrollIntoView() {}
        getBoundingClientRect() {
          return { top: 0, left: 0, bottom: 0, right: 0, width: 0, height: 0 };
        }
        click() {
          this.dispatchEvent(new MiniEvent('click', { bubbles: true, cancelable: true }));
        }
        querySelectorAll(selector: string): MiniElement[] {
          const matches: MiniElement[] = [];
          const wantedTag = selector.toUpperCase();
          const walk = (node: MiniNode) => {
            for (const child of node.childNodes) {
              if (child instanceof MiniElement) {
                if (child.tagName === wantedTag) matches.push(child);
                walk(child);
              }
            }
          };
          walk(this);
          return matches;
        }
      }

      class MiniInputElement extends MiniElement {}
      class MiniTextAreaElement extends MiniElement {}
      class MiniIFrameElement extends MiniElement {}

      class MiniDocument extends MiniNode {
        documentElement: MiniElement;
        head: MiniElement;
        body: MiniElement;
        activeElement: MiniElement | null = null;
        defaultView: unknown = null;

        constructor() {
          super(9, '#document', null);
          this.ownerDocument = this;
          this.documentElement = new MiniElement('html', this);
          this.head = new MiniElement('head', this);
          this.body = new MiniElement('body', this);
          this.appendChild(this.documentElement);
          this.documentElement.appendChild(this.head);
          this.documentElement.appendChild(this.body);
        }
        createElement(tag: string): MiniElement {
          const lower = tag.toLowerCase();
          if (lower === 'input') return new MiniInputElement(lower, this);
          if (lower === 'textarea') return new MiniTextAreaElement(lower, this);
          return new MiniElement(lower, this);
        }
        createElementNS(ns: string, tag: string): MiniElement {
          return new MiniElement(tag, this, ns);
        }
        createTextNode(text: string): MiniText {
          return new MiniText(text, this);
        }
        createComment(data: string): MiniComment {
          return new MiniComment(data, this);
        }
        createDocumentFragment(): MiniFragment {
          return new MiniFragment(this);
        }
        querySelectorAll(selector: string): MiniElement[] {
          return this.documentElement.querySelectorAll(selector);
        }
      }

      const miniDoc = new MiniDocument();
      const winListeners = new Map<string, Array<(ev: unknown) => void>>();
      const miniWin = {
        self: null as unknown,
        top: null as unknown,
        document: miniDoc,
        localStorage,
        location: { search: '', href: 'http://localhost/' },
        HTMLElement: MiniElement,
        HTMLInputElement: MiniInputElement,
        HTMLTextAreaElement: MiniTextAreaElement,
        HTMLIFrameElement: MiniIFrameElement,
        Element: MiniElement,
        Node: MiniNode,
        matchMedia: () => ({
          matches: false,
          addEventListener: () => {},
          removeEventListener: () => {},
        }),
        addEventListener: (type: string, fn: (ev: unknown) => void) => {
          const arr = winListeners.get(type) ?? [];
          arr.push(fn);
          winListeners.set(type, arr);
        },
        removeEventListener: (type: string, fn: (ev: unknown) => void) => {
          const arr = winListeners.get(type);
          if (arr) winListeners.set(type, arr.filter((f) => f !== fn));
        },
        getComputedStyle: () => ({ getPropertyValue: () => '' }),
        setTimeout,
        clearTimeout,
      };
      miniWin.self = miniWin;
      miniWin.top = miniWin;
      miniDoc.defaultView = miniWin;

      vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
      vi.stubGlobal('window', miniWin);
      vi.stubGlobal('document', miniDoc);
      vi.stubGlobal('navigator', { onLine: true, userAgent: 'vitest-node' });
      vi.stubGlobal('localStorage', localStorage);
      vi.stubGlobal('HTMLElement', MiniElement);
      vi.stubGlobal('HTMLInputElement', MiniInputElement);
      vi.stubGlobal('HTMLTextAreaElement', MiniTextAreaElement);
      vi.stubGlobal('HTMLIFrameElement', MiniIFrameElement);
      vi.stubGlobal('Element', MiniElement);
      vi.stubGlobal('Node', MiniNode);
      vi.stubGlobal('Text', MiniText);
      vi.stubGlobal('Comment', MiniComment);
      vi.stubGlobal('DocumentFragment', MiniFragment);
      vi.stubGlobal('Event', MiniEvent);
      vi.stubGlobal('MouseEvent', MiniEvent);
      vi.stubGlobal('KeyboardEvent', MiniEvent);
      vi.stubGlobal('CustomEvent', MiniEvent);
      vi.stubGlobal('requestAnimationFrame', (cb: (t: number) => void) => setTimeout(() => cb(Date.now()), 0));
      vi.stubGlobal('cancelAnimationFrame', (id: ReturnType<typeof setTimeout>) => clearTimeout(id));
      vi.stubGlobal('getComputedStyle', miniWin.getComputedStyle);

      return { miniDoc, localStorage, MiniEvent };
    }

    afterEach(async () => {
      const rootsToUnmount = activeRoots;
      activeRoots = [];
      for (const root of rootsToUnmount) {
        await act(async () => {
          root.unmount();
        });
      }
    });

    it('SettingsScreen populates hydrated profile and PAT when hydrateSettings resolves after mount and never clobbers on save', async () => {
      const driver = createInMemoryStorageDriver();
      setStorageDriverForTests(driver);

      const persisted = createDefaultAppSettings();
      persisted.teacherProfile = {
        displayName: 'Mgr. Petr Svoboda',
        email: 'petr.svoboda@skolakrizik.cz',
        schoolName: 'SPŠE Křižíkova',
      };
      persisted.publish = {
        mode: 'personal_pat',
        githubOwner: 'spse-krizik',
        githubRepo: 'vyuka-materialy',
        githubBranch: 'main',
        personalPat: 'ghp_persisted_pat_777',
      };
      await driver.saveSettings(persisted);

      const { miniDoc } = createMiniDom();
      const container = miniDoc.createElement('div');
      miniDoc.body.appendChild(container);
      const root = createRoot(container as unknown as HTMLElement);
      activeRoots.push(root);

      vi.stubGlobal('fetch', async () => ({
        ok: true,
        statusText: 'OK',
        json: async () => ({ login: 'psvoboda', permissions: { push: true } }),
      }));

      expect(useSettingsStore.getState().isHydrated).toBe(false);

      await act(async () => {
        root.render(createElement(NotificationProvider, null, createElement(SettingsScreen)));
      });

      const readInputValues = () =>
        container.querySelectorAll('input').map((el) => el.value);

      expect(readInputValues()).not.toContain('Mgr. Petr Svoboda');

      await act(async () => {
        await useSettingsStore.getState().hydrateSettings();
      });

      const valuesAfterHydrate = readInputValues();
      expect(valuesAfterHydrate).toContain('Mgr. Petr Svoboda');
      expect(valuesAfterHydrate).toContain('petr.svoboda@skolakrizik.cz');
      expect(valuesAfterHydrate).toContain('SPŠE Křižíkova');
      expect(valuesAfterHydrate).toContain('spse-krizik');
      expect(valuesAfterHydrate).toContain('vyuka-materialy');
      expect(valuesAfterHydrate).toContain('ghp_persisted_pat_777');

      // Saving profile or repo/PAT must preserve hydrated values without clobbering
      const savePatBtn = container
        .querySelectorAll('button')
        .find((b) => b.textContent.includes('Uložit a ověřit'));
      expect(savePatBtn).toBeDefined();
      await act(async () => {
        savePatBtn!.click();
        await new Promise((r) => setTimeout(r, 10));
      });

      const afterSave = await driver.getSettings();
      expect(afterSave?.publish.personalPat).toBe('ghp_persisted_pat_777');
      expect(afterSave?.publish.githubOwner).toBe('spse-krizik');
      expect(afterSave?.teacherProfile.displayName).toBe('Mgr. Petr Svoboda');

      // Also verify migration recheck clears drafts and displays updated hydrated values
      const recheckBtn = container
        .querySelectorAll('button')
        .find((b) => b.textContent.includes('Spustit kontrolu migrace'));
      expect(recheckBtn).toBeDefined();
      await act(async () => {
        recheckBtn!.click();
        await new Promise((r) => setTimeout(r, 15));
      });
      expect(readInputValues()).toContain('Mgr. Petr Svoboda');
      expect(readInputValues()).toContain('ghp_persisted_pat_777');
    });

    it('never resurrects deleted GitHub PAT from legacy localStorage after migration and hydration', async () => {
      const driver = createInMemoryStorageDriver();
      setStorageDriverForTests(driver);
      const env = createFakeBrowserEnv({
        GITHUB_PAT: 'stale_legacy_pat_123',
        spse_github_pat: 'stale_legacy_pat_123',
      });

      await runLocalMigration(driver);
      await useSettingsStore.getState().hydrateSettings();

      expect(getStoredGitHubToken()).toBe('stale_legacy_pat_123');
      expect(getGitHubTokenSource()).toBe('pat');

      await useSettingsStore.getState().updatePublishConfig({ personalPat: undefined });
      expect(getStoredGitHubToken()).toBe('');
      expect(getGitHubTokenSource()).toBe('none');

      // Also verify saveGitHubPat('') clears legacy localStorage keys
      env.localStorage.setItem('GITHUB_PAT', 'old_key');
      env.localStorage.setItem('spse_github_pat', 'old_key');
      saveGitHubPat('');
      expect(env.localStorage.getItem('GITHUB_PAT')).toBeNull();
      expect(env.localStorage.getItem('spse_github_pat')).toBeNull();
      expect(getStoredGitHubToken()).toBe('');
      expect(getGitHubTokenSource()).toBe('none');
    });

    it('preserves concurrent edit during in-flight async flushPendingSave and updates syncBadge on undo/redo', async () => {
      const baseDriver = createInMemoryStorageDriver();
      let saveCallCount = 0;
      let releaseFirstSave: (() => void) | null = null;
      const firstSaveStarted = new Promise<void>((resolveStarted) => {
        const wrappedDriver: StorageClient = {
          ...baseDriver,
          async saveWorkspaceBundle(bundle) {
            saveCallCount += 1;
            if (saveCallCount === 2) {
              // Call 1 is createEmptyLesson; Call 2 is first flushPendingSave (Edit A)
              await new Promise<void>((resolveGate) => {
                releaseFirstSave = resolveGate;
                resolveStarted();
              });
            }
            await baseDriver.saveWorkspaceBundle(bundle);
          },
        };
        setStorageDriverForTests(wrappedDriver);
      });

      const created = await useLibraryStore.getState().createEmptyLesson({ title: 'Původní lekce' });
      await useWorkspaceStore.getState().openWorkspace(created.workspace.id);

      useWorkspaceStore.getState().updateDeck((prev) => ({ ...prev, title: 'Edit A' }));
      const flushPromise = useWorkspaceStore.getState().flushPendingSave();
      await firstSaveStarted;

      // Concurrent Edit B while Edit A is awaiting storage write
      useWorkspaceStore.getState().updateDeck((prev) => ({ ...prev, title: 'Edit B (concurrent)' }));
      expect(useWorkspaceStore.getState().isDirty).toBe(true);
      expect(useWorkspaceStore.getState().workspace?.title).toBe('Edit B (concurrent)');

      // Release Edit A write -> Edit B must remain in memory and be flushed in follow-up save
      releaseFirstSave!();
      await flushPromise;

      expect(useWorkspaceStore.getState().isDirty).toBe(false);
      expect(useWorkspaceStore.getState().workspace?.title).toBe('Edit B (concurrent)');
      const persisted = await baseDriver.loadWorkspaceBundle(created.workspace.id);
      expect(persisted?.workspace.title).toBe('Edit B (concurrent)');

      // Undo and Redo must mark syncBadge as local_draft
      useAuthSyncStore.getState().markSavedOffline(new Date().toISOString());
      expect(useAuthSyncStore.getState().syncBadge).toBe('saved_offline');
      expect(useWorkspaceStore.getState().undo()).toBe(true);
      expect(useAuthSyncStore.getState().syncBadge).toBe('local_draft');

      useAuthSyncStore.getState().markSavedOffline(new Date().toISOString());
      expect(useWorkspaceStore.getState().redo()).toBe(true);
      expect(useAuthSyncStore.getState().syncBadge).toBe('local_draft');
    });

    it('coalesces rapid MaterialProvider deck/doc edits onto a single undo step', async () => {
      const driver = createInMemoryStorageDriver();
      setStorageDriverForTests(driver);
      const created = await useLibraryStore.getState().createEmptyLesson({ title: 'Coalesce test' });
      await useWorkspaceStore.getState().openWorkspace(created.workspace.id);

      let capturedActions: ReturnType<typeof useMaterialActions> | null = null;
      function CaptureActions() {
        capturedActions = useMaterialActions();
        return null;
      }

      const { miniDoc } = createMiniDom();
      const container = miniDoc.createElement('div');
      miniDoc.body.appendChild(container);
      const root = createRoot(container as unknown as HTMLElement);
      activeRoots.push(root);

      await act(async () => {
        root.render(createElement(MaterialProvider, null, createElement(CaptureActions)));
      });

      expect(capturedActions).not.toBeNull();
      act(() => {
        for (let i = 1; i <= 15; i++) {
          capturedActions!.updateDeck((prev) => ({ ...prev, title: `Title ${i}` }));
        }
      });

      expect(useWorkspaceStore.getState().undoStack).toHaveLength(1);
      expect(useWorkspaceStore.getState().legacyDeck?.title).toBe('Title 15');

      act(() => {
        for (let i = 1; i <= 15; i++) {
          capturedActions!.updateDocument((prev) => ({ ...prev, summary: `Sum ${i}` }));
        }
      });

      expect(useWorkspaceStore.getState().undoStack).toHaveLength(2);
      expect(useWorkspaceStore.getState().legacyDocument?.summary).toBe('Sum 15');

      let undone = false;
      act(() => {
        undone = useWorkspaceStore.getState().undo();
      });
      expect(undone).toBe(true);
      expect(useWorkspaceStore.getState().legacyDocument?.summary).not.toBe('Sum 15');

      act(() => {
        undone = useWorkspaceStore.getState().undo();
      });
      expect(undone).toBe(true);
      expect(useWorkspaceStore.getState().legacyDeck?.title).toBe('Coalesce test');
    });

    it('does not allow slow hydrateStartupWorkspace(wsA) to overwrite concurrently opened wsB', async () => {
      const baseDriver = createInMemoryStorageDriver();
      let releaseWsA: (() => void) | null = null;
      let notifyWsALoadStarted: (() => void) | null = null;
      const wsALoadStarted = new Promise<void>((resolve) => {
        notifyWsALoadStarted = resolve;
      });

      const wsA = createWorkspaceFromSample('os_processes');
      const wsB = createWorkspaceFromSample('ps_sockets');
      await baseDriver.saveWorkspaceBundle(wsA);
      await baseDriver.saveWorkspaceBundle(wsB);
      await baseDriver.saveWorkspaceMeta({
        id: 'workspace_meta',
        lastOpenedProjectId: wsA.workspace.id,
        deviceId: 'dev-1',
      });

      const delayedDriver: StorageClient = {
        ...baseDriver,
        async loadWorkspaceBundle(workspaceId) {
          if (workspaceId === wsA.workspace.id) {
            await new Promise<void>((resolve) => {
              releaseWsA = resolve;
              notifyWsALoadStarted?.();
            });
          }
          return baseDriver.loadWorkspaceBundle(workspaceId);
        },
      };
      setStorageDriverForTests(delayedDriver);

      const startupPromise = useWorkspaceStore.getState().hydrateStartupWorkspace();
      await wsALoadStarted;

      await useWorkspaceStore.getState().openWorkspace(wsB.workspace.id);
      expect(useWorkspaceStore.getState().activeWorkspaceId).toBe(wsB.workspace.id);

      releaseWsA!();
      await startupPromise;

      expect(useWorkspaceStore.getState().activeWorkspaceId).toBe(wsB.workspace.id);
      expect(useWorkspaceStore.getState().workspace?.title).toBe(wsB.workspace.title);
      expect(useWorkspaceStore.getState().legacyDeck?.title).toBe(
        wsB.workspace.legacySnapshot?.deck.title
      );
    });

    it('InMemoryStorageDriver keys soft-delete outbox by item.id and keeps saveWorkspaceBundle atomic on clone failure', async () => {
      const driver = createInMemoryStorageDriver();
      const ws = createWorkspaceFromSample('ps_sockets');
      ws.workspace.sync.baseRevision = 3;
      await driver.saveWorkspaceBundle(ws);

      await driver.deleteWorkspace(ws.workspace.id, { soft: true, enqueueOutbox: true });
      const outbox = await driver.listOutbox();
      expect(outbox).toHaveLength(1);
      await driver.removeOutbox(outbox[0].id);
      expect(await driver.listOutbox()).toHaveLength(0);

      const broken = createWorkspaceFromSample('os_processes');
      (broken.decks[0] as unknown as Record<string, unknown>).nonCloneable = () => 'boom';

      await expect(driver.saveWorkspaceBundle(broken)).rejects.toThrow();
      expect(await driver.loadWorkspaceBundle(broken.workspace.id)).toBeNull();
      expect((await driver.listWorkspaces()).some((w) => w.id === broken.workspace.id)).toBe(false);
    });

    it('StudentReadPage cold-loads shareId via openWorkspace and CreateWorkspacePage preset fallback persists via cloneFromSample', async () => {
      const driver = createInMemoryStorageDriver();
      setStorageDriverForTests(driver);

      const ws = createWorkspaceFromSample('ps_sockets');
      ws.document.title = 'Výpisky ze soketů pro studenty';
      if (ws.workspace.legacySnapshot) {
        ws.workspace.legacySnapshot.document.title = 'Výpisky ze soketů pro studenty';
      }
      await driver.saveWorkspaceBundle(ws);

      const { miniDoc } = createMiniDom();
      const readContainer = miniDoc.createElement('div');
      miniDoc.body.appendChild(readContainer);
      const readRoot = createRoot(readContainer as unknown as HTMLElement);
      activeRoots.push(readRoot);

      expect(useWorkspaceStore.getState().activeWorkspaceId).toBeNull();

      await act(async () => {
        readRoot.render(
          createElement(
            MemoryRouter,
            { initialEntries: [`/play/read/${ws.workspace.id}`] },
            createElement(
              Routes,
              null,
              createElement(Route, {
                path: '/play/read/:shareId',
                element: createElement(StudentReadPage),
              })
            )
          )
        );
      });

      // Wait for openWorkspace(shareId) + lazy DocumentViewer import
      const deadline = Date.now() + 5_000;
      while (
        (useWorkspaceStore.getState().activeWorkspaceId !== ws.workspace.id ||
          !readContainer.textContent.includes('Výpisky ze soketů pro studenty')) &&
        Date.now() < deadline
      ) {
        await act(async () => {
          await new Promise((r) => setTimeout(r, 15));
        });
      }
      await act(async () => {
        await new Promise((r) => setTimeout(r, 20));
      });

      expect(useWorkspaceStore.getState().activeWorkspaceId).toBe(ws.workspace.id);
      expect(readContainer.textContent).toContain('Výpisky ze soketů pro studenty');
      expect(readContainer.textContent).not.toContain('Studijní výpisky nejsou lokálně načteny');

      // Test CreateWorkspacePage preset fallback with a non-standard preset key
      useWorkspaceStore.getState().resetForTests();
      const createContainer = miniDoc.createElement('div');
      miniDoc.body.appendChild(createContainer);
      const createRootNode = createRoot(createContainer as unknown as HTMLElement);
      activeRoots.push(createRootNode);

      SAMPLE_DECKS.extra_fallback_preset = {
        ...SAMPLE_DECKS.os_processes,
        title: 'Fallback Preset Test',
      };

      try {
        await act(async () => {
          createRootNode.render(
            createElement(
              NotificationProvider,
              null,
              createElement(
                MemoryRouter,
                { initialEntries: ['/create'] },
                createElement(
                  Routes,
                  null,
                  createElement(Route, { path: '/create', element: createElement(CreateWorkspacePage) }),
                  createElement(Route, {
                    path: '/lessons/:lessonId/edit',
                    element: createElement('div', null, 'EDITED_ROUTE_OK'),
                  })
                )
              )
            )
          );
        });

        const jsonTabBtn = createContainer
          .querySelectorAll('button')
          .find((b) => b.textContent.includes('JSON / PDF / GitHub'));
        expect(jsonTabBtn).toBeDefined();

        await act(async () => {
          jsonTabBtn!.click();
        });

        const presetWaitDeadline = Date.now() + 5_000;
        let fallbackBtn: (typeof createContainer) | undefined;
        while (!fallbackBtn && Date.now() < presetWaitDeadline) {
          fallbackBtn = createContainer
            .querySelectorAll('button')
            .find((b) => b.textContent.includes('Fallback Preset Test'));
          if (!fallbackBtn) {
            await act(async () => {
              await new Promise((r) => setTimeout(r, 15));
            });
          }
        }
        expect(fallbackBtn).toBeDefined();

        const beforeCount = (await driver.listWorkspaces()).length;
        await act(async () => {
          fallbackBtn!.click();
        });

        const navDeadline = Date.now() + 5_000;
        while (!createContainer.textContent.includes('EDITED_ROUTE_OK') && Date.now() < navDeadline) {
          await act(async () => {
            await new Promise((r) => setTimeout(r, 15));
          });
        }

        expect(createContainer.textContent).toContain('EDITED_ROUTE_OK');
        const listAfter = await driver.listWorkspaces();
        expect(listAfter.length).toBe(beforeCount + 1);
        expect(useWorkspaceStore.getState().activeWorkspaceId).toBeTruthy();
      } finally {
        delete SAMPLE_DECKS.extra_fallback_preset;
      }
    });
  });
});
