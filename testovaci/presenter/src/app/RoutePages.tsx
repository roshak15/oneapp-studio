import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import type { MaterialState } from '../core/state/materialReducer';
import type { WorkspaceBundle } from '../core/types/workspace';
import { useLibraryStore } from '../core/store/useLibraryStore';
import { useWorkspaceStore } from '../core/store/useWorkspaceStore';
import { useSettingsStore } from '../core/store/useSettingsStore';
import { prepareMaterialImport } from '../features/ingest/prepareMaterialImport';
import {
  resolveCmdLabPackFromSearch,
  CMDLAB_PACK_IDS,
  CMDLAB_PACK_LABELS,
} from '../features/cmdlab/packCatalog';
import { SAMPLE_DECKS } from '../services/storage/sampleDecks';
import { SAMPLE_DOCUMENTS } from '../services/storage/sampleDocuments';
import { useNotifications } from '../shared/ui/notifications';

const App = lazy(() => import('./App').then((m) => ({ default: m.App })));
const LibraryDashboard = lazy(() =>
  import('../features/library/LibraryDashboard').then((m) => ({ default: m.LibraryDashboard }))
);
const SettingsScreen = lazy(() =>
  import('../features/settings/SettingsScreen').then((m) => ({ default: m.SettingsScreen }))
);
const UniversalIngestHub = lazy(() =>
  import('../features/ingest/UniversalIngestHub').then((m) => ({ default: m.UniversalIngestHub }))
);
const JsonInputScreen = lazy(() =>
  import('../features/ingest/JsonInputScreen').then((m) => ({ default: m.JsonInputScreen }))
);
const AiStudio = lazy(() =>
  import('../features/ai/AiStudio').then((m) => ({ default: m.AiStudio }))
);
const GeneratorModal = lazy(() =>
  import('../features/ai/GeneratorModal').then((m) => ({ default: m.GeneratorModal }))
);
const PresentationViewer = lazy(() =>
  import('../features/presenter/PresentationViewer').then((m) => ({ default: m.PresentationViewer }))
);
const DocumentViewer = lazy(() =>
  import('../features/presenter/DocumentViewer').then((m) => ({ default: m.DocumentViewer }))
);
const ExportScreen = lazy(() =>
  import('../features/publish/ExportScreen').then((m) => ({ default: m.ExportScreen }))
);
const ExportModal = lazy(() =>
  import('../features/publish/ExportModal').then((m) => ({ default: m.ExportModal }))
);
const StudentQuizRunner = lazy(() =>
  import('../features/quiz/StudentQuizRunner').then((m) => ({ default: m.StudentQuizRunner }))
);
const CmdLabWorkspace = lazy(() =>
  import('../features/cmdlab/CmdLabWorkspace').then((m) => ({ default: m.CmdLabWorkspace }))
);
const DocxPlanImportPanel = lazy(() =>
  import('../features/curriculum/DocxPlanImportPanel').then((m) => ({
    default: m.DocxPlanImportPanel,
  }))
);

function RouteLoader({ label = 'Načítání...' }: { label?: string }) {
  return (
    <div className="flex-1 flex items-center justify-center p-12 text-sm text-[var(--text-secondary)]">
      <div className="animate-pulse">{label}</div>
    </div>
  );
}

export function LibraryLessonsPage() {
  return (
    <Suspense fallback={<RouteLoader label="Načítání knihovny..." />}>
      <LibraryDashboard initialTab="lessons" />
    </Suspense>
  );
}

export function LibraryMatrixPage() {
  return (
    <Suspense fallback={<RouteLoader label="Načítání matice ŠVP..." />}>
      <LibraryDashboard initialTab="matrix" />
    </Suspense>
  );
}

export function SettingsRoutePage() {
  return (
    <Suspense fallback={<RouteLoader label="Načítání nastavení..." />}>
      <SettingsScreen />
    </Suspense>
  );
}

export function RootRedirect() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const packId = params.get('pack')?.trim();
  if (packId) {
    return <Navigate to={`/play/lab/${encodeURIComponent(packId)}`} replace />;
  }
  const quizId = params.get('quiz')?.trim();
  if (quizId) {
    return <Navigate to={`/play/quiz/${encodeURIComponent(quizId)}`} replace />;
  }
  return <Navigate to="/library" replace />;
}

export function CreateWorkspacePage() {
  const navigate = useNavigate();
  const notifications = useNotifications();
  const createWorkspaceFromImport = useLibraryStore((s) => s.createWorkspaceFromImport);
  const createWorkspaceFromCanonicalBundle = useLibraryStore(
    (s) => s.createWorkspaceFromCanonicalBundle
  );
  const cloneFromSample = useLibraryStore((s) => s.cloneFromSample);
  const openWorkspace = useWorkspaceStore((s) => s.openWorkspace);
  const teacherName = useSettingsStore((s) => s.settings.teacherProfile.displayName || '');

  const [tab, setTab] = useState<'markdown' | 'docx' | 'ai' | 'json'>('markdown');
  const [isGeneratorOpen, setIsGeneratorOpen] = useState(false);

  const handlePersistNewWorkspace = async (material: MaterialState) => {
    const bundle = await createWorkspaceFromImport({
      title: material.document.title || material.deck.title,
      deck: material.deck,
      document: material.document,
      teacherName: teacherName || undefined,
    });
    await openWorkspace(bundle.workspace.id);
    navigate(`/lessons/${bundle.workspace.id}/edit`);
  };

  const handlePersistCanonicalBundle = async (bundle: WorkspaceBundle) => {
    const withAuthor: WorkspaceBundle =
      teacherName && !bundle.workspace.authors.includes(teacherName)
        ? {
            ...bundle,
            workspace: {
              ...bundle.workspace,
              authors: [teacherName, ...bundle.workspace.authors.filter(Boolean)],
            },
          }
        : bundle;
    await createWorkspaceFromCanonicalBundle(withAuthor);
    await openWorkspace(withAuthor.workspace.id);
    navigate(`/lessons/${withAuthor.workspace.id}/edit`);
  };

  return (
    <div className="flex-1 flex flex-col">
      <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 md:px-6 py-3">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('markdown')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                tab === 'markdown'
                  ? 'bg-[#1674bb] text-white'
                  : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)]'
              }`}
            >
              Markdown / AI Chat
            </button>
            <button
              type="button"
              onClick={() => setTab('docx')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                tab === 'docx'
                  ? 'bg-[#1674bb] text-white'
                  : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)]'
              }`}
            >
              Tematický plán .docx
            </button>
            <button
              type="button"
              onClick={() => setTab('ai')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                tab === 'ai'
                  ? 'bg-[#1674bb] text-white'
                  : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)]'
              }`}
            >
              AI Generátor (BYOK)
            </button>
            <button
              type="button"
              onClick={() => setTab('json')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                tab === 'json'
                  ? 'bg-[#1674bb] text-white'
                  : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)]'
              }`}
            >
              JSON / PDF / GitHub
            </button>
          </div>
          <span className="text-[11px] text-[var(--text-muted)]">
            Vytvoří novou samostatnou lekci v IndexedDB (nepřepíše rozpracované projekty).
          </span>
        </div>
      </div>

      {tab === 'markdown' && (
        <Suspense fallback={<RouteLoader label="Načítání importu Markdown..." />}>
          <UniversalIngestHub
            defaultEmpty={true}
            onCreateWorkspace={handlePersistNewWorkspace}
            onCreateCanonicalWorkspace={handlePersistCanonicalBundle}
            onMaterialsCreated={() => {}}
          />
        </Suspense>
      )}

      {tab === 'docx' && (
        <Suspense fallback={<RouteLoader label="Načítání importu .docx plánů..." />}>
          <DocxPlanImportPanel
            onCommitted={() => {
              navigate('/curriculum');
            }}
          />
        </Suspense>
      )}

      {tab === 'ai' && (
        <Suspense fallback={<RouteLoader label="Načítání AI Generátoru..." />}>
          <AiStudio
            onCreateWorkspace={handlePersistNewWorkspace}
            onMaterialsGenerated={() => {}}
          />
        </Suspense>
      )}

      {tab === 'json' && (
        <Suspense fallback={<RouteLoader label="Načítání importu JSON / PDF..." />}>
          <JsonInputScreen
            sampleDecks={SAMPLE_DECKS}
            sampleDocuments={SAMPLE_DOCUMENTS}
            hasContent={false}
            onLoadPreset={(key) => {
              void (async () => {
                const sampleId = key === 'ps_sockets' ? 'ps_sockets' : 'os_processes';
                const bundle = await cloneFromSample(sampleId, teacherName || undefined);
                await openWorkspace(bundle.workspace.id);
                notifications.success(`Šablona „${bundle.workspace.title}“ byla zkopírována.`);
                navigate(`/lessons/${bundle.workspace.id}/edit`);
              })();
            }}
            onLoadJson={(parsed) => {
              const res = prepareMaterialImport(parsed);
              if (!res.ok) return res;
              void handlePersistNewWorkspace(res.material);
              return { ok: true, info: res.info };
            }}
            onLoadProject={(loadedDeck, loadedDoc) => {
              void handlePersistNewWorkspace({ deck: loadedDeck, document: loadedDoc });
            }}
            onProceed={() => navigate('/library')}
            onOpenGenerator={() => setIsGeneratorOpen(true)}
          />
        </Suspense>
      )}

      {isGeneratorOpen && (
        <Suspense fallback={null}>
          <GeneratorModal
            isOpen={isGeneratorOpen}
            onClose={() => setIsGeneratorOpen(false)}
            onLoadJson={(parsed) => {
              const res = prepareMaterialImport(parsed);
              if (!res.ok) return res;
              void handlePersistNewWorkspace(res.material);
              return { ok: true, info: res.info };
            }}
          />
        </Suspense>
      )}
    </div>
  );
}

export function LessonEditPage() {
  const { lessonId } = useParams<{ lessonId: string }>();
  return (
    <Suspense fallback={<RouteLoader label="Načítání editoru lekce..." />}>
      <App hideHeader={true} initialLessonId={lessonId} />
    </Suspense>
  );
}

function useLoadedLessonForRoute() {
  const { lessonId } = useParams<{ lessonId: string }>();
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const legacyDeck = useWorkspaceStore((s) => s.legacyDeck);
  const legacyDocument = useWorkspaceStore((s) => s.legacyDocument);
  const openWorkspace = useWorkspaceStore((s) => s.openWorkspace);
  const isHydrated = useWorkspaceStore((s) => s.isHydrated);
  const [lookupResult, setLookupResult] = useState<{ id: string; found: boolean } | null>(null);

  const needsLoad = Boolean(
    lessonId &&
      lessonId !== 'current' &&
      activeWorkspaceId !== lessonId &&
      lookupResult?.id !== lessonId
  );

  useEffect(() => {
    if (!needsLoad || !lessonId) return;
    let cancelled = false;
    void openWorkspace(lessonId).then((loaded) => {
      if (cancelled) return;
      setLookupResult({ id: lessonId, found: Boolean(loaded) });
    });
    return () => {
      cancelled = true;
    };
  }, [needsLoad, lessonId, openWorkspace]);

  const isMissing =
    (Boolean(lessonId && lessonId !== 'current') &&
      lookupResult !== null &&
      lookupResult.id === lessonId &&
      !lookupResult.found) ||
    (isHydrated && lessonId === 'current' && activeWorkspaceId === null);

  return {
    lessonId,
    deck: legacyDeck,
    document: legacyDocument,
    isReady:
      !isMissing &&
      isHydrated &&
      legacyDeck !== null &&
      legacyDocument !== null &&
      (lessonId === 'current' || activeWorkspaceId === lessonId),
    isMissing,
  };
}

export function LessonPresentPage() {
  const { deck, isReady, isMissing } = useLoadedLessonForRoute();
  const [searchParams, setSearchParams] = useSearchParams();
  const decks = useWorkspaceStore((s) => s.decks);
  const activeDeckId = useWorkspaceStore((s) => s.activeDeckId);
  const selectActiveDeck = useWorkspaceStore((s) => s.selectActiveDeck);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const [slideState, setSlideState] = useState<{ deckId: string | null; index: number }>({
    deckId: activeDeckId,
    index: 0,
  });
  const activeSlideIndex = slideState.deckId === activeDeckId ? slideState.index : 0;
  const setActiveSlideIndex = (index: number) =>
    setSlideState({ deckId: activeDeckId, index });
  const [isFullscreen, setIsFullscreen] = useState(false);

  const requestedDeckId = searchParams.get('deckId');
  useEffect(() => {
    if (
      requestedDeckId &&
      requestedDeckId !== activeDeckId &&
      decks.some((d) => d.id === requestedDeckId)
    ) {
      selectActiveDeck(requestedDeckId);
    }
  }, [requestedDeckId, activeDeckId, decks, selectActiveDeck]);

  const handleSelectDeck = (deckId: string) => {
    selectActiveDeck(deckId);
    setSlideState({ deckId, index: 0 });
    setSearchParams({ deckId }, { replace: true });
  };

  if (isMissing) {
    return (
      <div className="max-w-lg mx-auto my-12 p-8 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] text-center space-y-4">
        <h2 className="text-lg font-bold">Žádná aktivní lekce k promítání</h2>
        <p className="text-xs text-[var(--text-secondary)]">
          Vyberte lekci v Knihovně a spusťte projekci.
        </p>
        <Link to="/library" className="btn-primary inline-block px-4 py-2 text-xs font-bold">
          Zpět do Knihovny
        </Link>
      </div>
    );
  }

  if (!isReady || !deck) {
    return <RouteLoader label="Připravuji projekci..." />;
  }

  return (
    <div className="flex-1 flex flex-col p-4 max-w-[1600px] w-full mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <Link
          to={`/lessons/${activeWorkspaceId || 'current'}/edit`}
          className="text-xs font-bold text-[#1674bb] hover:underline"
        >
          ← Zpět do editoru
        </Link>

        {decks.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto" role="tablist" aria-label="Části lekce">
            {decks.map((d, idx) => {
              const selected = d.id === activeDeckId;
              return (
                <button
                  key={d.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => handleSelectDeck(d.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold shrink-0 transition-colors ${
                    selected
                      ? 'bg-[#1674bb] text-white'
                      : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:bg-slate-700'
                  }`}
                >
                  Hodina {d.lessonPartIndex || idx + 1}/{d.lessonPartTotal || decks.length}
                </button>
              );
            })}
          </div>
        )}

        <span className="text-xs font-semibold text-[var(--text-secondary)]">{deck.title}</span>
      </div>
      <div className="flex-1 min-h-[600px]">
        <Suspense fallback={<RouteLoader label="Načítání projekce..." />}>
          <PresentationViewer
            deck={deck}
            activeSlideIndex={activeSlideIndex}
            onSlideChange={setActiveSlideIndex}
            isFullscreen={isFullscreen}
            onToggleFullscreen={() => setIsFullscreen((prev) => !prev)}
          />
        </Suspense>
      </div>
    </div>
  );
}

export function LessonSharePage() {
  const navigate = useNavigate();
  const { deck, document, isReady, isMissing } = useLoadedLessonForRoute();
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [exportTab, setExportTab] = useState<'slides' | 'document' | 'classroom' | 'tests'>('slides');

  if (isMissing) {
    return (
      <div className="max-w-lg mx-auto my-12 p-8 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] text-center space-y-4">
        <h2 className="text-lg font-bold">Žádná aktivní lekce ke sdílení</h2>
        <Link to="/library" className="btn-primary inline-block px-4 py-2 text-xs font-bold">
          Zpět do Knihovny
        </Link>
      </div>
    );
  }

  if (!isReady || !deck || !document) {
    return <RouteLoader label="Načítání sdílení a exportů..." />;
  }

  return (
    <div className="flex-1 flex flex-col">
      <Suspense fallback={<RouteLoader label="Načítání exportního centra..." />}>
        <ExportScreen
          deck={deck}
          document={document}
          onBack={() => navigate(`/lessons/${activeWorkspaceId || 'current'}/edit`)}
          onOpenExportDialog={(tab) => {
            setExportTab(tab);
            setIsExportOpen(true);
          }}
        />
      </Suspense>
      {isExportOpen && (
        <Suspense fallback={null}>
          <ExportModal
            isOpen={isExportOpen}
            onClose={() => setIsExportOpen(false)}
            deck={deck}
            document={document}
            initialTab={exportTab}
          />
        </Suspense>
      )}
    </div>
  );
}

export function StudentPlayLanding() {
  const navigate = useNavigate();
  const [pinInput, setPinInput] = useState('');
  const activeDoc = useWorkspaceStore((s) => s.legacyDocument);

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = pinInput.trim();
    if (!clean) return;
    navigate(`/play/quiz/${encodeURIComponent(clean)}`);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 md:px-6 py-10 space-y-8 w-full">
      <div className="p-8 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] text-center space-y-4 shadow-sm">
        <h1 className="text-2xl font-extrabold text-[var(--text-primary)]">Vstup pro studenty</h1>
        <p className="text-sm text-[var(--text-secondary)] max-w-lg mx-auto">
          Zadejte 6místný PIN kód z tabule nebo spusťte praktický trenažér CmdLab bez nutnosti přihlášení.
        </p>

        <form onSubmit={handlePinSubmit} className="flex flex-wrap justify-center gap-2 max-w-md mx-auto pt-2">
          <input
            type="text"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            placeholder="PIN kvízu (např. 482910) nebo 'current'"
            className="input-field flex-1 min-w-[200px] px-4 py-2.5 text-sm font-mono rounded-xl"
          />
          <button type="submit" className="btn-primary px-5 py-2.5 text-sm font-bold cursor-pointer">
            Spustit kvíz
          </button>
        </form>

        {activeDoc && (activeDoc.quiz_bank?.length || 0) > 0 && (
          <div className="pt-2">
            <Link to="/play/quiz/current" className="text-xs font-bold text-[#1674bb] hover:underline">
              Spustit aktivní lokální kvíz ({activeDoc.title}) →
            </Link>
          </div>
        )}
      </div>

      <div className="space-y-3">
        <h2 className="text-sm font-bold text-[var(--text-primary)]">Praktické laboratoře CmdLab</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {CMDLAB_PACK_IDS.map((packId) => (
            <Link
              key={packId}
              to={`/play/lab/${encodeURIComponent(packId)}`}
              className="p-4 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-[#1674bb] transition-colors space-y-1"
            >
              <div className="text-xs font-bold text-[#1674bb]">{packId}</div>
              <div className="text-sm font-bold text-[var(--text-primary)]">
                {CMDLAB_PACK_LABELS[packId]}
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

export function StudentQuizPage() {
  const { quizIdOrPin } = useParams<{ quizIdOrPin: string }>();
  const navigate = useNavigate();
  const activeDoc = useWorkspaceStore((s) => s.legacyDocument);
  const activeId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const openWorkspace = useWorkspaceStore((s) => s.openWorkspace);
  const [loadedForId, setLoadedForId] = useState<string | null>(null);

  const needsLoad = Boolean(
    quizIdOrPin &&
      quizIdOrPin !== 'current' &&
      activeId !== quizIdOrPin &&
      loadedForId !== quizIdOrPin
  );

  useEffect(() => {
    if (!needsLoad || !quizIdOrPin) return;
    let cancelled = false;
    void openWorkspace(quizIdOrPin).finally(() => {
      if (!cancelled) setLoadedForId(quizIdOrPin);
    });
    return () => {
      cancelled = true;
    };
  }, [needsLoad, quizIdOrPin, openWorkspace]);

  if (needsLoad) {
    return <RouteLoader label="Načítám studentský kvíz..." />;
  }

  if (!activeDoc || (quizIdOrPin !== 'current' && activeId !== quizIdOrPin)) {
    return (
      <div className="max-w-lg mx-auto my-12 p-8 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] text-center space-y-4">
        <h2 className="text-lg font-bold text-[var(--text-primary)]">
          Kvíz „{quizIdOrPin}“ není v lokálním prohlížeči
        </h2>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          Vyhledávání sdílených cloudových PIN kódů mezi zařízeními bude dostupné ve Fázi 3 (Firestore + Cloud Functions).
        </p>
        <Link to="/play" className="btn-primary inline-block px-4 py-2 text-xs font-bold">
          Zpět na Studentský portál
        </Link>
      </div>
    );
  }

  return (
    <Suspense fallback={<RouteLoader label="Spouštím kvíz..." />}>
      <StudentQuizRunner document={activeDoc} onExit={() => navigate('/play')} />
    </Suspense>
  );
}

export function StudentLabPage() {
  const { packId } = useParams<{ packId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const resolvedPack = packId || resolveCmdLabPackFromSearch(location.search);

  return (
    <Suspense fallback={<RouteLoader label="Načítání simulátoru CmdLab..." />}>
      <CmdLabWorkspace initialPackId={resolvedPack} onClose={() => navigate('/play')} />
    </Suspense>
  );
}

export function StudentReadPage() {
  const { shareId } = useParams<{ shareId: string }>();
  const activeDoc = useWorkspaceStore((s) => s.legacyDocument);
  const activeId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const openWorkspace = useWorkspaceStore((s) => s.openWorkspace);
  const [loadedForId, setLoadedForId] = useState<string | null>(null);

  const needsLoad = Boolean(
    shareId &&
      shareId !== 'current' &&
      activeId !== shareId &&
      loadedForId !== shareId
  );

  useEffect(() => {
    if (!needsLoad || !shareId) return;
    let cancelled = false;
    void openWorkspace(shareId).finally(() => {
      if (!cancelled) setLoadedForId(shareId);
    });
    return () => {
      cancelled = true;
    };
  }, [needsLoad, shareId, openWorkspace]);

  if (needsLoad) {
    return <RouteLoader label="Načítám studijní výpisky..." />;
  }

  if (!activeDoc || (shareId !== 'current' && activeId !== shareId)) {
    return (
      <div className="max-w-lg mx-auto my-12 p-8 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] text-center space-y-4">
        <h2 className="text-lg font-bold">Studijní výpisky nejsou lokálně načteny</h2>
        <p className="text-xs text-[var(--text-secondary)]">
          Veřejné sdílené odkazy přes cloud budou dostupné ve Fázi 3.
        </p>
        <Link to="/play" className="btn-primary inline-block px-4 py-2 text-xs font-bold">
          Zpět na Studentský portál
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto w-full p-4 md:p-6">
      <Suspense fallback={<RouteLoader label="Načítání výpisků..." />}>
        <DocumentViewer document={activeDoc} />
      </Suspense>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="min-h-[65vh] flex items-center justify-center p-6">
      <div className="max-w-md w-full p-8 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] text-center space-y-4">
        <div className="inline-flex px-3 py-1 rounded-full text-xs font-bold bg-[#1674bb]/10 text-[#1674bb]">
          404
        </div>
        <h1 className="text-xl font-extrabold text-[var(--text-primary)]">Stránka nenalezena</h1>
        <p className="text-xs text-[var(--text-secondary)]">
          Požadovaná adresa neexistuje. Vraťte se do knihovny učitele nebo na studentský portál.
        </p>
        <div className="flex justify-center gap-3">
          <Link to="/library" className="btn-primary px-4 py-2 text-xs font-bold">
            Knihovna
          </Link>
          <Link to="/play" className="btn-secondary px-4 py-2 text-xs font-bold">
            Studentský portál
          </Link>
        </div>
      </div>
    </div>
  );
}
