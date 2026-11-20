import React, { useState, useEffect, useCallback, useRef, Suspense, lazy } from 'react';
import {
  Presentation,
  FileText,
  CheckCircle2,
  Play,
  ArrowRight,
  Sparkles,
  BookOpen,
  Terminal,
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
import { prepareMaterialImport } from '../features/ingest/prepareMaterialImport';
import { NotificationProvider } from '../shared/ui/notifications/NotificationProvider';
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
const GeminiAssistant = lazy(() =>
  import('../features/ai/GeminiAssistant').then((m) => ({ default: m.GeminiAssistant }))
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

export const App: React.FC = () => (
  <NotificationProvider>
    <MaterialProvider>
      <StudioWorkspace />
    </MaterialProvider>
  </NotificationProvider>
);

const StudioWorkspace: React.FC = () => {
  const deck = useDeck();
  const document = useStudyDocument();
  const { updateDocument, replaceMaterial } = useMaterialActions();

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
  const [canUndo, setCanUndo] = useState(() => canUndoHistory());
  const [canRedo, setCanRedo] = useState(() => canRedoHistory());
  const toggleFullscreen = useCallback(() => setIsFullscreen((previous) => !previous), []);

  const refreshHistoryState = useCallback(() => {
    setCanUndo(canUndoHistory());
    setCanRedo(canRedoHistory());
  }, []);

  const handleBeforeChange = useCallback(
    (description?: string) => {
      pushHistorySnapshot(deck, document, description);
      refreshHistoryState();
    },
    [deck, document, refreshHistoryState]
  );

  const handleUndo = useCallback(() => {
    const snapshot = undoHistory(deck, document);
    if (!snapshot) return;
    replaceMaterial({ deck: snapshot.deck, document: snapshot.document });
    if (activeSlideIndex >= snapshot.deck.slides.length) {
      setActiveSlideIndex(Math.max(0, snapshot.deck.slides.length - 1));
    }
    refreshHistoryState();
  }, [deck, document, activeSlideIndex, replaceMaterial, refreshHistoryState]);

  const handleRedo = useCallback(() => {
    const snapshot = redoHistory(deck, document);
    if (!snapshot) return;
    replaceMaterial({ deck: snapshot.deck, document: snapshot.document });
    if (activeSlideIndex >= snapshot.deck.slides.length) {
      setActiveSlideIndex(Math.max(0, snapshot.deck.slides.length - 1));
    }
    refreshHistoryState();
  }, [deck, document, activeSlideIndex, replaceMaterial, refreshHistoryState]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }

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
        return;
      }

      if (activeMode === 'studio' && activeViewMode === 'presentation') {
        if (isFullscreen) {
          if (e.key === 'Escape') {
            setIsFullscreen(false);
          } else if (e.key.toLowerCase() === 'f') {
            e.preventDefault();
            setIsFullscreen(false);
          }
          return;
        }

        if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
          e.preventDefault();
          setActiveSlideIndex((prev) => Math.min(deck.slides.length - 1, prev + 1));
        } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
          e.preventDefault();
          setActiveSlideIndex((prev) => Math.max(0, prev - 1));
        } else if (e.key.toLowerCase() === 'f') {
          e.preventDefault();
          setIsFullscreen((prev) => !prev);
        } else if (e.key === 'Escape' && isFullscreen) {
          setIsFullscreen(false);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [deck.slides.length, isFullscreen, activeViewMode, activeMode, handleUndo, handleRedo]);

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

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-main)] text-[var(--text-primary)] [font-family:var(--font-body)]">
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

      {activeMode === 'studio' && (
        <main className="flex-1 flex flex-col p-4 max-w-[1920px] w-full mx-auto overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-1 p-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-sm)]">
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
              <button
                onClick={() => setIsCurriculumModalOpen(true)}
                className="btn-secondary flex items-center gap-1.5 px-3 py-2 text-xs"
              >
                <BookOpen className="w-3.5 h-3.5 text-[#1674bb]" />
                {selectedClass}: ŠVP Témata
              </button>
              <button
                onClick={() => handleModeChange('quiz')}
                className="btn-secondary flex items-center gap-1.5 px-3.5 py-2 text-xs border-[#1674bb] text-[#1674bb]"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Spustit testovač
              </button>
              <button
                onClick={() => {
                  lastCmdLabClassRef.current = selectedClass;
                  setCmdlabInitialPackId(
                    document.cmdlabPackId || getDefaultCmdLabPackForClass(selectedClass)
                  );
                  handleModeChange('cmdlab');
                }}
                className="btn-secondary flex items-center gap-1.5 px-3.5 py-2 text-xs border-emerald-600/40 text-emerald-700 dark:text-emerald-400"
              >
                <Terminal className="w-3.5 h-3.5" />
                Praktická cvičení
              </button>
              <button
                onClick={() => handleModeChange('ai')}
                className="btn-primary flex items-center gap-1.5 px-3.5 py-2 text-xs"
              >
                <Sparkles className="w-3.5 h-3.5" />
                AI Studio
              </button>
              {activeViewMode === 'presentation' && (
                <button
                  onClick={toggleFullscreen}
                  className="btn-secondary flex items-center gap-1.5 px-3.5 py-2 text-xs"
                >
                  <Play className="w-3.5 h-3.5" />
                  {isFullscreen ? 'Ukončit' : 'Promítat (F)'}
                </button>
              )}
              <button
                onClick={() => handleModeChange('export')}
                className="btn-secondary flex items-center gap-1.5 px-3.5 py-2 text-xs"
              >
                Export <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 flex-1 overflow-hidden">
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
            onSelectTopic={handleSelectTopic}
          />
        )}
      </Suspense>

      <Suspense fallback={null}>
        <GeminiAssistant
          activeSlideIndex={activeSlideIndex}
          activeSlide={deck.slides[activeSlideIndex]}
        />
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
      onClick={onClick}
      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
        active
          ? 'bg-[#1674bb] text-white shadow-sm'
          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

export default App;
