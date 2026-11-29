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
  type CurriculumClassId,
} from '../features/cmdlab/packCatalog';
import { SAMPLE_DECKS } from '../services/storage/sampleDecks';
import { SAMPLE_DOCUMENTS } from '../services/storage/sampleDocuments';
import { useAuthSyncStore } from '../core/store/useAuthSyncStore';
import { isVerifiedSchoolEmail } from '../services/auth/authService';
import {
  lookupQuizByPinOrId,
  normalizePin,
  submitQuizAttemptClient,
  type QuizLookupResult,
} from '../features/quiz/quizGradingService';
import {
  buildStudentQuizShareUrl,
  lookupSharedDocument,
  type SharedDocumentRecord,
} from '../features/publish/studentShareService';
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
const StudentSharePanel = lazy(() =>
  import('../features/publish/StudentSharePanel').then((m) => ({
    default: m.StudentSharePanel,
  }))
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
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                tab === 'markdown'
                  ? 'bg-[var(--primary)] text-[var(--primary-text-on)]'
                  : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Markdown / AI Chat
            </button>
            <button
              type="button"
              onClick={() => setTab('docx')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                tab === 'docx'
                  ? 'bg-[var(--primary)] text-[var(--primary-text-on)]'
                  : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Tematický plán .docx
            </button>
            <button
              type="button"
              onClick={() => setTab('ai')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                tab === 'ai'
                  ? 'bg-[var(--primary)] text-[var(--primary-text-on)]'
                  : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              AI Generátor
            </button>
            <button
              type="button"
              onClick={() => setTab('json')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                tab === 'json'
                  ? 'bg-[var(--primary)] text-[var(--primary-text-on)]'
                  : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              JSON / PDF / GitHub
            </button>
          </div>
          <span className="text-xs text-[var(--text-secondary)]">
            Vytvoří novou samostatnou lekci bez přepsání rozpracované práce.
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
                const sampleId =
                  key === 'ps_sockets'
                    ? 'ps_sockets'
                    : key === 'www_servers_v2'
                      ? 'www_servers_v2'
                      : key === 'www_servers'
                        ? 'www_servers'
                        : 'os_processes';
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
  const workspace = useWorkspaceStore((s) => s.workspace);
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
  const [showPresentPin, setShowPresentPin] = useState(false);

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
      <div className="max-w-lg mx-auto my-12 p-8 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] text-center space-y-4">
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

  const studentPin = workspace?.publishedTargets?.studentQuizPin;
  const studentShareId = workspace?.publishedTargets?.studentShareId;

  return (
    <div className="flex-1 flex flex-col p-4 max-w-[1600px] w-full mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <Link
          to={`/lessons/${activeWorkspaceId || 'current'}/edit`}
          className="text-xs font-bold text-[var(--primary-hover)] hover:underline"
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
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[var(--primary)] text-[var(--primary-text-on)]'
                      : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Hodina {d.lessonPartIndex || idx + 1}/{d.lessonPartTotal || decks.length}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex items-center gap-2">
          {(studentPin || studentShareId) && (
            <button
              type="button"
              onClick={() => setShowPresentPin((v) => !v)}
              className="px-2.5 py-1 rounded-lg border border-[var(--primary)]/35 bg-[var(--primary-highlight)] text-[var(--primary-hover)] text-xs font-bold cursor-pointer"
            >
              {studentPin ? `PIN pro třídu: ${studentPin}` : 'Odkaz pro studenty'}
            </button>
          )}
          <span className="text-xs font-semibold text-[var(--text-secondary)]">{deck.title}</span>
        </div>
      </div>

      {showPresentPin && (studentPin || studentShareId) && (
        <div className="mb-3 p-3.5 rounded-xl border border-[var(--primary)]/30 bg-[var(--primary-highlight)] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            {studentPin && (
              <div>
                <span className="text-[var(--text-secondary)] mr-1.5">PIN kvízu (/play):</span>
                <strong className="font-mono [font-variant-numeric:tabular-nums] text-base text-[var(--primary-hover)]">{studentPin}</strong>
              </div>
            )}
            {studentShareId && (
              <div>
                <span className="text-[var(--text-secondary)] mr-1.5">Výpisky:</span>
                <code className="font-mono text-[var(--primary-hover)]">/play/read/{studentShareId}</code>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowPresentPin(false)}
            className="btn-ghost px-2.5 py-1 text-xs cursor-pointer"
          >
            Skrýt
          </button>
        </div>
      )}

      <div className="flex-1 h-[calc(100vh-140px)] min-h-[600px] flex flex-col">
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
  const workspace = useWorkspaceStore((s) => s.workspace);
  const quizBank = useWorkspaceStore((s) => s.quizBank);
  const updatePublishedTargets = useWorkspaceStore((s) => s.updatePublishedTargets);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [exportTab, setExportTab] = useState<'slides' | 'document' | 'classroom' | 'tests'>('slides');

  if (isMissing) {
    return (
      <div className="max-w-lg mx-auto my-12 p-8 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] text-center space-y-4">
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
      {workspace && (
        <Suspense fallback={null}>
          <StudentSharePanel key={workspace.id} workspace={workspace} quizBank={quizBank} document={document} />
        </Suspense>
      )}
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
            onPublished={(info) => {
              const prevUrls = workspace?.publishedTargets?.githubPagesUrls || [];
              const nextUrls = prevUrls.includes(info.publicUrl)
                ? prevUrls
                : [info.publicUrl, ...prevUrls];
              void updatePublishedTargets({
                githubPagesUrls: nextUrls,
                classroomLastSharedAt: new Date().toISOString(),
              });
            }}
          />
        </Suspense>
      )}
    </div>
  );
}

export function StudentPlayLanding() {
  const navigate = useNavigate();
  const [pinInput, setPinInput] = useState('');
  const [readInput, setReadInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const activeDoc = useWorkspaceStore((s) => s.legacyDocument);

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = pinInput.trim();
    setPinError(null);
    if (!clean) return;

    if (clean === 'current') {
      navigate('/play/quiz/current');
      return;
    }

    if (clean.startsWith('read:')) {
      const shareId = clean.slice(5).trim();
      if (shareId) navigate(`/play/read/${encodeURIComponent(shareId)}`);
      return;
    }

    const pin = normalizePin(clean);
    if (!pin) {
      setPinError('Zadejte platný 6místný číselný PIN kód (např. 482910).');
      return;
    }

    setIsLookingUp(true);
    try {
      const res = await lookupQuizByPinOrId(pin);
      if (res.status === 'found') {
        navigate(`/play/quiz/${encodeURIComponent(pin)}`);
      } else {
        setPinError(res.message);
      }
    } finally {
      setIsLookingUp(false);
    }
  };

  const handleReadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = readInput.trim();
    if (!clean) return;
    navigate(`/play/read/${encodeURIComponent(clean)}`);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 md:px-6 py-10 space-y-8 w-full">
      <div className="p-8 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] text-center space-y-4 shadow-sm">
        <h1 className="text-2xl font-extrabold text-[var(--text-primary)]">Vstup pro studenty</h1>
        <p className="text-sm text-[var(--text-secondary)] max-w-lg mx-auto">
          Zadejte 6místný PIN kód z tabule nebo spusťte praktický trenažér CmdLab bez nutnosti přihlášení.
        </p>

        <form onSubmit={(e) => void handlePinSubmit(e)} className="flex flex-wrap justify-center gap-2 max-w-md mx-auto pt-2">
          <input
            type="text"
            inputMode="numeric"
            value={pinInput}
            onChange={(e) => {
              setPinInput(e.target.value);
              if (pinError) setPinError(null);
            }}
            placeholder="6místný PIN kvízu (např. 482910)"
            className="input-field flex-1 min-w-[200px] px-4 py-2.5 text-sm font-mono rounded-lg"
          />
          <button
            type="submit"
            disabled={isLookingUp}
            className="btn-primary px-5 py-2.5 text-sm font-bold cursor-pointer disabled:opacity-50"
          >
            {isLookingUp ? 'Ověřuji PIN...' : 'Spustit kvíz'}
          </button>
        </form>

        {pinError && (
          <div role="alert" className="max-w-md mx-auto p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300 font-semibold">
            {pinError}
          </div>
        )}

        <form onSubmit={handleReadSubmit} className="flex flex-wrap justify-center gap-2 max-w-md mx-auto pt-1">
          <input
            type="text"
            value={readInput}
            onChange={(e) => setReadInput(e.target.value)}
            placeholder="Nebo ID sdílených studijních výpisků..."
            className="input-field flex-1 min-w-[200px] px-3.5 py-2 text-xs font-mono rounded-lg"
          />
          <button type="submit" className="btn-secondary px-4 py-2 text-xs font-bold cursor-pointer">
            Otevřít výpisky
          </button>
        </form>

        {activeDoc && (activeDoc.quiz_bank?.length || 0) > 0 && (
          <div className="pt-2">
            <Link to="/play/quiz/current" className="text-xs font-bold text-[var(--primary-hover)] hover:underline">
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
              className="p-4 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-[var(--primary)] transition-colors space-y-1"
            >
              <div className="text-xs font-bold text-[var(--primary-hover)]">{packId}</div>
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
  const user = useAuthSyncStore((s) => s.user);
  const authStatus = useAuthSyncStore((s) => s.authStatus);
  const studentUser = useAuthSyncStore((s) => s.studentUser);
  const studentAuthError = useAuthSyncStore((s) => s.studentAuthError);
  const isStudentSigningIn = useAuthSyncStore((s) => s.isStudentSigningIn);
  const signInStudentSchoolGoogle = useAuthSyncStore((s) => s.signInStudentSchoolGoogle);
  const dismissStudentAuthError = useAuthSyncStore((s) => s.dismissStudentAuthError);
  const [lookupState, setLookupState] = useState<{
    id: string;
    result: QuizLookupResult;
  } | null>(null);

  const isLoading = Boolean(quizIdOrPin && lookupState?.id !== quizIdOrPin);

  useEffect(() => {
    if (!quizIdOrPin) return;
    let cancelled = false;
    void lookupQuizByPinOrId(quizIdOrPin).then((result) => {
      if (!cancelled) {
        setLookupState({ id: quizIdOrPin, result });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [quizIdOrPin]);

  if (!quizIdOrPin || isLoading || !lookupState) {
    return <RouteLoader label="Načítám studentský kvíz..." />;
  }

  const res = lookupState.result;
  if (res.status !== 'found') {
    return (
      <div className="max-w-lg mx-auto my-12 p-8 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] text-center space-y-4">
        <h2 className="text-lg font-bold text-[var(--text-primary)]">
          {res.status === 'closed' ? 'Test je uzavřen' : `Kvíz „${quizIdOrPin}“ nebyl nalezen`}
        </h2>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{res.message}</p>
        <Link to="/play" className="btn-primary inline-block px-4 py-2 text-xs font-bold">
          Zpět na Studentský portál
        </Link>
      </div>
    );
  }

  const requiresSchool = Boolean(res.payload.requireSchoolAuth);
  const verifiedStudentUser =
    studentUser && isVerifiedSchoolEmail(studentUser.email, studentUser.emailVerified)
      ? studentUser
      : null;
  const verifiedTeacherUser =
    authStatus === 'authenticated' &&
    user &&
    isVerifiedSchoolEmail(user.email, user.emailVerified)
      ? user
      : null;
  const activeSchoolUser = verifiedStudentUser || verifiedTeacherUser;
  const hasSchoolSession = Boolean(activeSchoolUser);

  if (requiresSchool && res.source === 'cloud_graded' && !hasSchoolSession) {
    return (
      <div className="max-w-lg mx-auto my-12 p-8 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] text-center space-y-4">
        <h2 className="text-lg font-bold text-[var(--text-primary)]">
          Zkouškový test vyžaduje školní účet
        </h2>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          Učitel nastavil tento test jako hodnocenou zkoušku. Přihlaste se prosím svým školním účtem{' '}
          <strong>@skolakrizik.cz</strong>.
        </p>
        {studentAuthError && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300 font-semibold flex items-center justify-between gap-2 text-left"
          >
            <span>{studentAuthError}</span>
            <button
              type="button"
              onClick={() => dismissStudentAuthError()}
              className="underline text-xs shrink-0 cursor-pointer"
            >
              Zavřít
            </button>
          </div>
        )}
        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            disabled={isStudentSigningIn}
            onClick={() => void signInStudentSchoolGoogle()}
            className="btn-primary px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            {isStudentSigningIn ? 'Přihlašuji...' : 'Přihlásit se @skolakrizik.cz'}
          </button>
          <Link to="/play" className="btn-secondary px-4 py-2 text-xs font-bold">
            Zpět na portál
          </Link>
        </div>
      </div>
    );
  }

  return (
    <Suspense fallback={<RouteLoader label="Spouštím kvíz..." />}>
      <StudentQuizRunner
        document={res.localDocument}
        quizPayload={res.payload}
        gradedMode={res.source === 'cloud_graded'}
        initialStudentName={activeSchoolUser?.displayName || ''}
        onSubmitAttempt={(submission) =>
          submitQuizAttemptClient({
            source: res.source,
            submission,
            localQuestions: res.canonicalQuestions,
            localSettings: res.payload.settings,
          })
        }
        onExit={() => navigate('/play')}
      />
    </Suspense>
  );
}

const VALID_LAB_CLASSES = new Set<CurriculumClassId>(['2Op', '3Op', '4Op', '4Ky']);

export function StudentLabPage() {
  const { packId } = useParams<{ packId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const resolvedPack = packId || resolveCmdLabPackFromSearch(location.search);
  const classParam = new URLSearchParams(location.search).get('class') || '';
  const selectedClass = VALID_LAB_CLASSES.has(classParam as CurriculumClassId)
    ? (classParam as CurriculumClassId)
    : undefined;

  return (
    <Suspense fallback={<RouteLoader label="Načítání simulátoru CmdLab..." />}>
      <CmdLabWorkspace
        initialPackId={resolvedPack}
        selectedClass={selectedClass}
        onClose={() => navigate('/play')}
      />
    </Suspense>
  );
}

export function StudentReadPage() {
  const { shareId } = useParams<{ shareId: string }>();
  const [lookupState, setLookupState] = useState<{
    id: string;
    record: SharedDocumentRecord | null;
  } | null>(null);

  const isLoading = Boolean(shareId && lookupState?.id !== shareId);

  useEffect(() => {
    if (!shareId) return;
    let cancelled = false;
    void lookupSharedDocument(shareId).then(async (record) => {
      if (cancelled) return;
      if (record?.workspaceId) {
        await useWorkspaceStore.getState().openWorkspace(record.workspaceId).catch(() => null);
      }
      if (!cancelled) {
        setLookupState({ id: shareId, record });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [shareId]);

  if (!shareId || isLoading || !lookupState) {
    return <RouteLoader label="Načítám studijní výpisky..." />;
  }

  if (!lookupState.record) {
    return (
      <div className="max-w-lg mx-auto my-12 p-8 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] text-center space-y-4">
        <h2 className="text-lg font-bold">Studijní výpisky nebyly nalezeny</h2>
        <p className="text-xs text-[var(--text-secondary)]">
          Zkontrolujte zadaný odkaz nebo požádejte učitele o aktuální odkaz ke sdílení.
        </p>
        <Link to="/play" className="btn-primary inline-block px-4 py-2 text-xs font-bold">
          Zpět na Studentský portál
        </Link>
      </div>
    );
  }

  const { document: sharedDoc, quizPin } = lookupState.record;

  return (
    <div className="max-w-5xl mx-auto w-full p-4 md:p-6 space-y-4">
      {quizPin && (
        <div className="p-3.5 rounded-xl border border-[var(--primary)]/30 bg-[var(--primary-highlight)] flex flex-wrap items-center justify-between gap-3 text-xs">
          <span>
            K těmto výpiskům je připojen interaktivní kvíz (PIN{' '}
            <strong className="font-mono">{quizPin}</strong>).
          </span>
          <a
            href={buildStudentQuizShareUrl(quizPin)}
            className="btn-primary px-3.5 py-1.5 text-xs font-bold"
          >
            Spustit kvíz →
          </a>
        </div>
      )}
      <Suspense fallback={<RouteLoader label="Načítání výpisků..." />}>
        <DocumentViewer document={sharedDoc} />
      </Suspense>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="min-h-[65vh] flex items-center justify-center p-6">
      <div className="max-w-md w-full p-8 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] text-center space-y-4">
        <div className="inline-flex px-3 py-1 rounded-md text-xs font-bold bg-[var(--primary-highlight)] text-[var(--primary-hover)] border border-[var(--primary)]/20">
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
