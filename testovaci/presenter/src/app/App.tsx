import React, { useState, useEffect, useCallback, useRef, Suspense, lazy } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import {
  Presentation,
  FileText,
  CheckCircle2,
  Play,
  ArrowRight,
  Sparkles,
  Bot,
  BookOpen,
  Terminal,
  RotateCcw,
  RotateCw,
  Share2,
  Save,
} from 'lucide-react';
import type { AppPrimaryMode, AppViewMode } from './Header';
import {
  MaterialHeader,
  MaterialSlideEditor,
  MaterialPresentationViewer,
  MaterialDocumentEditor,
  MaterialDocumentViewer,
  MaterialTestEditor,
  MaterialTestViewer,
  MaterialExportScreen,
  MaterialExportModal,
} from '../features/studio/MaterialPanels';
import { MaterialProvider } from '../core/state/MaterialProvider';
import { useDeck, useStudyDocument, useMaterialActions } from '../core/state/materialContext';
import { useWorkspaceStore } from '../core/store/useWorkspaceStore';
import { prepareMaterialImport } from '../features/ingest/prepareMaterialImport';
import { NotificationProvider } from '../shared/ui/notifications/NotificationProvider';
import { useNotifications } from '../shared/ui/notifications';
import { isEditableEventTarget } from '../shared/a11y/keyboardGuard';
import type { CurriculumClassInfo } from '../features/curriculum/thematicPlans';
import {
  type CurriculumClassId,
  getDefaultCmdLabPackForClass,
  resolveCmdLabPackFromSearch,
} from '../features/cmdlab/packCatalog';
import { fireConfetti } from '../shared/ui/confetti';
import {
  pushHistorySnapshot,
  undoHistory,
  redoHistory,
  canUndoHistory,
  canRedoHistory,
} from '../services/storage/historyStorage';

const UniversalIngestHub = lazy(() =>
  import('../features/ingest/UniversalIngestHub').then((m) => ({ default: m.UniversalIngestHub }))
);
const StudentQuizRunner = lazy(() =>
  import('../features/quiz/StudentQuizRunner').then((m) => ({ default: m.StudentQuizRunner }))
);
const AiStudio = lazy(() =>
  import('../features/ai/AiStudio').then((m) => ({ default: m.AiStudio }))
);
const CurriculumSelectorModal = lazy(() =>
  import('../features/curriculum/CurriculumSelectorModal').then((m) => ({ default: m.CurriculumSelectorModal }))
);
const GeneratorModal = lazy(() =>
  import('../features/ai/GeneratorModal').then((m) => ({ default: m.GeneratorModal }))
);
const ProjectStorageModal = lazy(() =>
  import('../features/library/ProjectStorageModal').then((m) => ({ default: m.ProjectStorageModal }))
);
const AiAssistantDrawer = lazy(() =>
  import('../features/ai/AiAssistantDrawer').then((m) => ({ default: m.AiAssistantDrawer }))
);
const CmdLabWorkspace = lazy(() =>
  import('../features/cmdlab/CmdLabWorkspace').then((m) => ({ default: m.CmdLabWorkspace }))
);

function ModuleLoader({ label = 'Načítání modulu...' }: { label?: string }) {
  return (
    <div className="flex-1 flex items-center justify-center p-12 text-sm text-[var(--text-secondary)]">
      <div className="animate-pulse">{label}</div>
    </div>
  );
}

export interface AppProps {
  hideHeader?: boolean;
  initialLessonId?: string;
}

export const App: React.FC<AppProps> = ({ hideHeader = false, initialLessonId }) => {
  const inner = (
    <MaterialProvider>
      <StudioWorkspace
        key={initialLessonId ?? 'standalone'}
        hideHeader={hideHeader}
        initialLessonId={initialLessonId}
      />
    </MaterialProvider>
  );

  if (hideHeader) {
    return inner;
  }

  return <NotificationProvider>{inner}</NotificationProvider>;
};

const EMPTY_CURRICULUM_REFS: import('../core/types/curriculum').CurriculumRef[] = [];

const StudioWorkspace: React.FC<AppProps> = ({ hideHeader = false, initialLessonId }) => {
  const inRouter = useInRouterContext();
  const deck = useDeck();
  const document = useStudyDocument();
  const { updateDocument, replaceMaterial } = useMaterialActions();

  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const activeCurriculumRefs = useWorkspaceStore(
    (s) => s.workspace?.curriculumRefs ?? EMPTY_CURRICULUM_REFS
  );
  const updateCurriculumRefs = useWorkspaceStore((s) => s.updateCurriculumRefs);
  const workspaceCanUndo = useWorkspaceStore((s) => s.canUndo);
  const workspaceCanRedo = useWorkspaceStore((s) => s.canRedo);
  const workspaceUndo = useWorkspaceStore((s) => s.undo);
  const workspaceRedo = useWorkspaceStore((s) => s.redo);
  const openWorkspace = useWorkspaceStore((s) => s.openWorkspace);
  const isWorkspaceHydrated = useWorkspaceStore((s) => s.isHydrated);
  const isDirty = useWorkspaceStore((s) => s.isDirty);
  const isSaving = useWorkspaceStore((s) => s.isSaving);
  const flushPendingSave = useWorkspaceStore((s) => s.flushPendingSave);
  const notifications = useNotifications();
  const [justSavedManual, setJustSavedManual] = useState(false);

  const handleManualSave = useCallback(async () => {
    await flushPendingSave();
    setJustSavedManual(true);
    notifications.success('Všechny změny jsou uložené v prohlížeči (auto-save běží průběžně).');
    window.setTimeout(() => setJustSavedManual(false), 2000);
  }, [flushPendingSave, notifications]);

  const [lookupResult, setLookupResult] = useState<{ id: string; found: boolean } | null>(null);

  const needsLessonLoad = Boolean(
    initialLessonId &&
      initialLessonId !== 'current' &&
      activeWorkspaceId !== initialLessonId &&
      lookupResult?.id !== initialLessonId
  );

  const lessonLoadState: 'ready' | 'loading' | 'not_found' =
    !initialLessonId || initialLessonId === 'current' || activeWorkspaceId === initialLessonId
      ? 'ready'
      : lookupResult?.id === initialLessonId && !lookupResult.found
        ? 'not_found'
        : 'loading';

  useEffect(() => {
    if (!needsLessonLoad || !initialLessonId) return;
    let cancelled = false;
    void openWorkspace(initialLessonId).then((loaded) => {
      if (cancelled) return;
      setLookupResult({ id: initialLessonId, found: Boolean(loaded) });
    });
    return () => {
      cancelled = true;
    };
  }, [needsLessonLoad, initialLessonId, openWorkspace]);

  const [initialUrlPack] = useState(() =>
    typeof window !== 'undefined' ? resolveCmdLabPackFromSearch(window.location.search) : null
  );
  const [activeMode, setActiveMode] = useState<AppPrimaryMode>(() =>
    initialUrlPack ? 'cmdlab' : 'studio'
  );
  const [cmdlabInitialPackId, setCmdlabInitialPackId] = useState<string | null>(initialUrlPack);
  const [selectedClass, setSelectedClass] = useState<CurriculumClassId>('2Op');
  const lastCmdLabClassRef = useRef(selectedClass);
  const [isCurriculumModalOpen, setIsCurriculumModalOpen] = useState(false);

  const [activeViewMode, setActiveViewMode] = useState<AppViewMode>('presentation');
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isGeneratorOpen, setIsGeneratorOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [exportInitialTab, setExportInitialTab] = useState<
    'slides' | 'document' | 'classroom' | 'tests' | undefined
  >(undefined);
  const [isStorageOpen, setIsStorageOpen] = useState(false);
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);
  const [fallbackCanUndo, setFallbackCanUndo] = useState(() => canUndoHistory());
  const [fallbackCanRedo, setFallbackCanRedo] = useState(() => canRedoHistory());
  const toggleFullscreen = useCallback(() => setIsFullscreen((previous) => !previous), []);

  const hasWorkspaceBridge = activeWorkspaceId !== null;
  const canUndo = hasWorkspaceBridge ? workspaceCanUndo : fallbackCanUndo;
  const canRedo = hasWorkspaceBridge ? workspaceCanRedo : fallbackCanRedo;

  const refreshHistoryState = useCallback(() => {
    setFallbackCanUndo(canUndoHistory());
    setFallbackCanRedo(canRedoHistory());
  }, []);

  const handleBeforeChange = useCallback(
    (description?: string) => {
      if (hasWorkspaceBridge) return;
      pushHistorySnapshot(deck, document, description);
      refreshHistoryState();
    },
    [hasWorkspaceBridge, deck, document, refreshHistoryState]
  );

  const handleUndo = useCallback(() => {
    if (hasWorkspaceBridge) {
      workspaceUndo();
      return;
    }
    const snapshot = undoHistory(deck, document);
    if (!snapshot) return;
    replaceMaterial({ deck: snapshot.deck, document: snapshot.document });
    if (activeSlideIndex >= snapshot.deck.slides.length) {
      setActiveSlideIndex(Math.max(0, snapshot.deck.slides.length - 1));
    }
    refreshHistoryState();
  }, [hasWorkspaceBridge, workspaceUndo, deck, document, activeSlideIndex, replaceMaterial, refreshHistoryState]);

  const handleRedo = useCallback(() => {
    if (hasWorkspaceBridge) {
      workspaceRedo();
      return;
    }
    const snapshot = redoHistory(deck, document);
    if (!snapshot) return;
    replaceMaterial({ deck: snapshot.deck, document: snapshot.document });
    if (activeSlideIndex >= snapshot.deck.slides.length) {
      setActiveSlideIndex(Math.max(0, snapshot.deck.slides.length - 1));
    }
    refreshHistoryState();
  }, [hasWorkspaceBridge, workspaceRedo, deck, document, activeSlideIndex, replaceMaterial, refreshHistoryState]);

  const handleStudioKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleManualSave();
        return;
      }
      if (isEditableEventTarget(e.target)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    },
    [handleUndo, handleRedo, handleManualSave]
  );

  const handleLoadJson = (parsed: unknown): { ok: boolean; error?: string; info?: string } => {
    const result = prepareMaterialImport(parsed, { deck, document });
    if (!result.ok) return result;
    replaceMaterial(result.material);
    if (result.resetSlideIndex) setActiveSlideIndex(0);
    fireConfetti({ particleCount: 60, spread: 65, origin: { y: 0.7 } });

    return {
      ok: true,
      info: result.info,
    };
  };

  const handleOpenExportDialog = (tab: 'slides' | 'document' | 'classroom' | 'tests') => {
    if (tab === 'slides') setActiveViewMode('presentation');
    else if (tab === 'document') setActiveViewMode('document');
    else if (tab === 'tests') setActiveViewMode('test');
    setExportInitialTab(tab);
    setIsExportOpen(true);
  };

  const handleSelectTopic = (topic: string, classInfo: CurriculumClassInfo) => {
    setSelectedClass(classInfo.code);
    updateDocument((prev) => ({
      ...prev,
      title: topic,
      subject: classInfo.subjectTitle,
      targetClass: classInfo.label,
    }));
  };

  const handleModeChange = useCallback(
    (nextMode: AppPrimaryMode) => {
      if (nextMode === 'cmdlab') {
        if (lastCmdLabClassRef.current !== selectedClass) {
          lastCmdLabClassRef.current = selectedClass;
          setCmdlabInitialPackId(document.cmdlabPackId || getDefaultCmdLabPackForClass(selectedClass));
        } else if (document.cmdlabPackId) {
          setCmdlabInitialPackId(document.cmdlabPackId);
        }
      } else {
        setCmdlabInitialPackId(null);
      }
      setActiveMode(nextMode);
    },
    [document.cmdlabPackId, selectedClass]
  );

  if (hideHeader && initialLessonId && initialLessonId !== 'current' && lessonLoadState === 'loading') {
    return <ModuleLoader label="Otevírám lekci…" />;
  }

  if (
    hideHeader &&
    inRouter &&
    isWorkspaceHydrated &&
    ((initialLessonId && initialLessonId !== 'current' && lessonLoadState === 'not_found') ||
      (initialLessonId === 'current' && activeWorkspaceId === null))
  ) {
    return (
      <div className="max-w-xl mx-auto my-12 p-8 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] text-center space-y-4">
        <h2 className="text-lg font-bold text-[var(--text-primary)]">
          Lekce nebyla nalezena ani otevřena
        </h2>
        <p className="text-xs text-[var(--text-secondary)]">
          Vyberte existující lekci v Knihovně nebo naimportujte nový materiál.
        </p>
        <div className="flex justify-center gap-3">
          <Link to="/library" className="btn-primary px-4 py-2 text-xs font-bold">
            Zpět do Knihovny
          </Link>
          <Link to="/create" className="btn-secondary px-4 py-2 text-xs font-bold">
            Importovat & vytvořit
          </Link>
        </div>
      </div>
    );
  }

  const studioToolbar = (
    <div className="flex flex-wrap items-center justify-between gap-2.5">
      <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
        <SubTabButton
          active={activeViewMode === 'presentation'}
          onClick={() => setActiveViewMode('presentation')}
          icon={<Presentation className="w-3.5 h-3.5" />}
          label="Prezentace (Snímky)"
        />
        <SubTabButton
          active={activeViewMode === 'document'}
          onClick={() => setActiveViewMode('document')}
          icon={<FileText className="w-3.5 h-3.5" />}
          label="Výpisky (Dokument)"
        />
        <SubTabButton
          active={activeViewMode === 'test'}
          onClick={() => setActiveViewMode('test')}
          icon={<CheckCircle2 className="w-3.5 h-3.5" />}
          label="Návrhář testů"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="Nástroje lekce"
          className="inline-flex flex-wrap items-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] divide-x divide-[var(--border-subtle)] overflow-hidden shadow-[var(--shadow-sm)]"
        >
          <button
            type="button"
            onClick={() => setIsCurriculumModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer tabular-nums"
          >
            <BookOpen className="w-3.5 h-3.5 text-[var(--primary)]" />
            {selectedClass}: ŠVP Témata
          </button>
          <button
            type="button"
            onClick={() => handleModeChange('quiz')}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--primary)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-[var(--primary)]" />
            Spustit testovač
          </button>
          <button
            type="button"
            onClick={() => {
              lastCmdLabClassRef.current = selectedClass;
              setCmdlabInitialPackId(
                document.cmdlabPackId || getDefaultCmdLabPackForClass(selectedClass)
              );
              handleModeChange('cmdlab');
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--success)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer"
          >
            <Terminal className="w-3.5 h-3.5 text-[var(--success)]" />
            Praktická cvičení
          </button>
          <button
            type="button"
            onClick={() => handleModeChange('ai')}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--primary)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--primary)]" />
            AI Studio
          </button>
          <button
            type="button"
            onClick={() => handleModeChange('export')}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer"
          >
            Export <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setIsAssistantOpen((v) => !v)}
          aria-expanded={isAssistantOpen}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
            isAssistantOpen
              ? 'border-[var(--primary)] bg-[var(--primary-highlight)] text-[var(--primary)]'
              : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)]'
          }`}
        >
          <Bot className="w-3.5 h-3.5" />
          AI Asistent
        </button>

        {activeViewMode === 'presentation' && (
          <button
            type="button"
            onClick={toggleFullscreen}
            className="btn-secondary flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            {isFullscreen ? 'Ukončit' : 'Promítat (F)'}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div
      onKeyDown={handleStudioKeyDown}
      className="min-h-screen flex flex-col bg-[var(--bg-main)] text-[var(--text-primary)] [font-family:var(--font-body)]"
    >
      {!hideHeader && (
        <MaterialHeader
          activeMode={activeMode}
          onModeChange={handleModeChange}
          selectedClass={selectedClass}
          onClassChange={setSelectedClass}
          onOpenCurriculumModal={() => setIsCurriculumModalOpen(true)}
          onOpenStorageModal={() => setIsStorageOpen(true)}
          onUndo={handleUndo}
          onRedo={handleRedo}
          canUndo={canUndo}
          canRedo={canRedo}
        />
      )}

      {hideHeader && inRouter && (
        <div className="bg-[var(--bg-surface)] border-b border-[var(--border-subtle)]">
          <div className="max-w-[1920px] w-full mx-auto px-4 md:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <Link
                to="/library"
                className="text-[var(--primary)] hover:text-[var(--primary-hover)] font-semibold hover:underline shrink-0"
              >
                ← Knihovna
              </Link>
              <span className="text-[var(--text-muted)]">/</span>
              <span className="font-bold text-[var(--text-primary)] truncate max-w-[280px] sm:max-w-md">
                {document.title || deck.title}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleManualSave()}
                title="Změny se ukládají automaticky (400 ms). Kliknutím nebo Ctrl+S vynutíte okamžité uložení."
                className={`px-2.5 py-1 text-xs flex items-center gap-1.5 rounded-lg font-semibold transition-colors cursor-pointer tabular-nums ${
                  isDirty || isSaving
                    ? 'bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--primary-text-on)] shadow-[var(--shadow-sm)]'
                    : 'border border-[var(--success)]/35 bg-[var(--success-highlight)] text-[var(--success)]'
                }`}
              >
                <Save className="w-3.5 h-3.5" />
                {isSaving
                  ? 'Ukládám…'
                  : isDirty
                    ? 'Uložit hned'
                    : justSavedManual
                      ? 'Uloženo ✓'
                      : 'Auto-uloženo ✓'}
              </button>
              <div className="inline-flex items-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-2)] divide-x divide-[var(--border-subtle)] overflow-hidden">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={!canUndo}
                  title="Zpět (Ctrl+Z)"
                  className="px-2.5 py-1 text-xs flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Zpět
                </button>
                <button
                  type="button"
                  onClick={handleRedo}
                  disabled={!canRedo}
                  title="Vpřed (Ctrl+Y)"
                  className="px-2.5 py-1 text-xs flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5" /> Vpřed
                </button>
              </div>
              <Link
                to={`/lessons/${activeWorkspaceId || initialLessonId || 'current'}/present`}
                className="btn-secondary px-2.5 py-1 text-xs flex items-center gap-1 rounded-lg"
              >
                <Play className="w-3.5 h-3.5" /> Výuka
              </Link>
              <Link
                to={`/lessons/${activeWorkspaceId || initialLessonId || 'current'}/share`}
                className="btn-primary px-2.5 py-1 text-xs flex items-center gap-1 rounded-lg"
              >
                <Share2 className="w-3.5 h-3.5" /> Sdílet
              </Link>
            </div>
          </div>

          {activeMode === 'studio' && (
            <div className="max-w-[1920px] w-full mx-auto px-4 md:px-6 py-2 border-t border-[var(--border-subtle)] bg-[var(--bg-inset)]">
              {studioToolbar}
            </div>
          )}
        </div>
      )}

      {activeMode === 'studio' && (
        <main className="flex-1 flex flex-col p-4 max-w-[1920px] w-full mx-auto">
          {!(hideHeader && inRouter) && <div className="mb-4">{studioToolbar}</div>}

          <div className="flex flex-col xl:flex-row gap-4 flex-1 min-w-0">
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 flex-1 min-w-0">
              {activeViewMode === 'presentation' && (
                <>
                  <MaterialSlideEditor
                    activeSlideIndex={activeSlideIndex}
                    onSelectSlide={setActiveSlideIndex}
                    onBeforeChange={handleBeforeChange}
                    onUndo={handleUndo}
                    onRedo={handleRedo}
                    canUndo={canUndo}
                    canRedo={canRedo}
                  />
                  <MaterialPresentationViewer
                    activeSlideIndex={activeSlideIndex}
                    onSlideChange={setActiveSlideIndex}
                    isFullscreen={isFullscreen}
                    onToggleFullscreen={toggleFullscreen}
                  />
                </>
              )}

              {activeViewMode === 'document' && (
                <>
                  <MaterialDocumentEditor />
                  <MaterialDocumentViewer />
                </>
              )}

              {activeViewMode === 'test' && (
                <>
                  <MaterialTestEditor />
                  <MaterialTestViewer />
                </>
              )}
            </div>

            {isAssistantOpen && (
              <Suspense fallback={null}>
                <AiAssistantDrawer
                  isOpen={isAssistantOpen}
                  onClose={() => setIsAssistantOpen(false)}
                  activeSlideIndex={activeSlideIndex}
                  activeSlide={deck.slides[activeSlideIndex]}
                />
              </Suspense>
            )}
          </div>
        </main>
      )}

      {activeMode === 'ingest' && (
        <Suspense fallback={<ModuleLoader label="Načítání Ingest Hubu..." />}>
          <UniversalIngestHub onMaterialsCreated={() => handleModeChange('studio')} />
        </Suspense>
      )}

      {activeMode === 'quiz' && (
        <Suspense fallback={<ModuleLoader label="Načítání studentského testovače..." />}>
          <StudentQuizRunner document={document} onExit={() => handleModeChange('studio')} />
        </Suspense>
      )}

      {activeMode === 'cmdlab' && (
        <Suspense fallback={<ModuleLoader label="Načítání simulátoru CmdLab..." />}>
          <CmdLabWorkspace
            initialPackId={cmdlabInitialPackId}
            selectedClass={selectedClass}
            onClose={() => {
              setCmdlabInitialPackId(null);
              handleModeChange('studio');
            }}
          />
        </Suspense>
      )}

      {activeMode === 'ai' && (
        <Suspense fallback={<ModuleLoader label="Načítání AI Studia..." />}>
          <AiStudio onMaterialsGenerated={() => handleModeChange('studio')} />
        </Suspense>
      )}

      {activeMode === 'export' && (
        <MaterialExportScreen
          onBack={() => handleModeChange('studio')}
          onOpenExportDialog={handleOpenExportDialog}
        />
      )}

      <Suspense fallback={null}>
        {isGeneratorOpen && (
          <GeneratorModal
            isOpen={isGeneratorOpen}
            onClose={() => setIsGeneratorOpen(false)}
            onLoadJson={handleLoadJson}
            onTopicChosen={(topicNumber) =>
              updateDocument((prev) => ({ ...prev, maturitaTopic: topicNumber }))
            }
          />
        )}

        {isStorageOpen && (
          <ProjectStorageModal
            isOpen={isStorageOpen}
            onClose={() => setIsStorageOpen(false)}
            deck={deck}
            document={document}
            onLoadProject={(loadedDeck, loadedDoc) => {
              handleBeforeChange('Před načtením projektu');
              replaceMaterial({ deck: loadedDeck, document: loadedDoc });
              setActiveSlideIndex(0);
              setIsStorageOpen(false);
              fireConfetti({ particleCount: 60, spread: 65, origin: { y: 0.7 } });
            }}
          />
        )}

        {isExportOpen && (
          <MaterialExportModal
            isOpen={isExportOpen}
            onClose={() => {
              setIsExportOpen(false);
              setExportInitialTab(undefined);
            }}
            activeViewMode={activeViewMode}
            initialTab={exportInitialTab}
            onRequestTestPrint={() => {
              setActiveViewMode('test');
              handleModeChange('studio');
              window.setTimeout(() => window.print(), 450);
            }}
          />
        )}

        {isCurriculumModalOpen && (
          <CurriculumSelectorModal
            isOpen={isCurriculumModalOpen}
            onClose={() => setIsCurriculumModalOpen(false)}
            selectedClass={selectedClass}
            mode={activeWorkspaceId ? 'bind_workspace' : 'pick_topic'}
            selectedRefs={activeCurriculumRefs}
            onSaveRefs={(refs) => {
              void updateCurriculumRefs(refs);
            }}
            onSelectTopic={handleSelectTopic}
          />
        )}
      </Suspense>
    </div>
  );
};

function SubTabButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
        active
          ? 'bg-[var(--primary)] text-[var(--primary-text-on)] shadow-[var(--shadow-sm)]'
          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

export default App;
