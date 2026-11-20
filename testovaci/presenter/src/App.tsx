import React, { useState, useEffect, useCallback, Suspense, lazy } from 'react';
import { Presentation, FileText, CheckCircle2, Play, ArrowRight, ArrowLeft, Sparkles } from 'lucide-react';
import type { AppViewMode } from './components/Header';
import { WorkflowStep } from './components/WorkflowStepper';
import { JsonInputScreen } from './components/JsonInputScreen';
import {
  MaterialHeader, MaterialSlideEditor, MaterialPresentationViewer,
  MaterialDocumentEditor, MaterialDocumentViewer, MaterialTestEditor, MaterialTestViewer,
  MaterialExportScreen, MaterialExportModal,
} from './components/MaterialPanels';
import { MaterialProvider } from './state/MaterialProvider';
import { useDeck, useStudyDocument, useMaterialActions } from './state/materialContext';
import { prepareMaterialImport } from './state/prepareMaterialImport';
import { NotificationProvider } from './components/notifications/NotificationProvider';

// Modály se načítají jako samostatné chunky – nejsou potřeba pro první vykreslení
const GeneratorModal = lazy(() =>
  import('./components/GeneratorModal').then((m) => ({ default: m.GeneratorModal }))
);
const ProjectStorageModal = lazy(() =>
  import('./components/ProjectStorageModal').then((m) => ({ default: m.ProjectStorageModal }))
);
import { SAMPLE_DECKS } from './data/sampleDecks';
import { SAMPLE_DOCUMENTS } from './data/sampleDocuments';
import { fireConfetti } from './utils/confetti';
import { GeminiAssistant } from './components/GeminiAssistant';
import {
  pushHistorySnapshot,
  undoHistory,
  redoHistory,
  canUndoHistory,
  canRedoHistory,
} from './utils/historyStorage';

export const App: React.FC = () => (
  <NotificationProvider><MaterialProvider><StudioWorkspace /></MaterialProvider></NotificationProvider>
);

const StudioWorkspace: React.FC = () => {
  const deck = useDeck();
  const document = useStudyDocument();
  const { updateDocument, replaceMaterial } = useMaterialActions();
  const [activeViewMode, setActiveViewMode] = useState<AppViewMode>('presentation');
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isGeneratorOpen, setIsGeneratorOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [exportInitialTab, setExportInitialTab] = useState<'slides' | 'document' | 'classroom' | 'tests' | undefined>(undefined);
  const [isStorageOpen, setIsStorageOpen] = useState(false);
  const [canUndo, setCanUndo] = useState(() => canUndoHistory());
  const [canRedo, setCanRedo] = useState(() => canRedoHistory());
  // Workflow — 3-krokový flow z Varianty 3
  const [workflowStep, setWorkflowStep] = useState<WorkflowStep>('edit');
  const [hasLoadedInput, setHasLoadedInput] = useState(true); // Sample data je předvyplněné
  const toggleFullscreen = useCallback(() => setIsFullscreen((previous) => !previous), []);

  const refreshHistoryState = useCallback(() => {
    setCanUndo(canUndoHistory());
    setCanRedo(canRedoHistory());
  }, []);

  const handleBeforeChange = useCallback((description?: string) => {
    pushHistorySnapshot(deck, document, description);
    refreshHistoryState();
  }, [deck, document, refreshHistoryState]);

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

  // Keyboard Navigation Shortcuts (for Presentation Mode)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }

      // Klávesové zkratky pro krok zpět / vpřed (Ctrl+Z, Cmd+Z, Ctrl+Y, Cmd+Shift+Z)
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

      if (workflowStep === 'edit' && activeViewMode === 'presentation') {
        // V celoobrazovkovém režimu řídí posun přímo PresentationViewer, zamezíme dvojitému skoku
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
  }, [deck.slides.length, isFullscreen, activeViewMode, workflowStep, handleUndo, handleRedo]);

  const handleSelectPreset = (presetKey: string) => {
    replaceMaterial({
      deck: SAMPLE_DECKS[presetKey] ?? deck,
      document: SAMPLE_DOCUMENTS[presetKey] ?? document,
    });
    if (SAMPLE_DECKS[presetKey]) {
      setActiveSlideIndex(0);
    }
    setHasLoadedInput(true);
    setWorkflowStep('edit');
  };

  const handleLoadJson = (parsed: unknown): { ok: boolean; error?: string; info?: string } => {
    const result = prepareMaterialImport(parsed, { deck, document });
    if (!result.ok) return result;
    replaceMaterial(result.material);
    if (result.resetSlideIndex) setActiveSlideIndex(0);
    setHasLoadedInput(true);
    fireConfetti({ particleCount: 60, spread: 65, origin: { y: 0.7 } });

    return {
      ok: true,
      info: result.info,
    };
  };

  const handleOpenExportDialog = (
    tab: 'slides' | 'document' | 'classroom' | 'tests'
  ) => {
    // Nastavíme viewMode i initialTab tak, aby ExportModal otevřel přesně zvolenou záložku
    if (tab === 'slides') setActiveViewMode('presentation');
    else if (tab === 'document') setActiveViewMode('document');
    else if (tab === 'tests') setActiveViewMode('test');
    setExportInitialTab(tab);
    setIsExportOpen(true);
  };

  return (
    <div
      className="min-h-screen flex flex-col bg-[var(--bg-main)] text-[var(--text-primary)] [font-family:var(--font-body)]"
    >
      <MaterialHeader
        workflowStep={workflowStep}
        onWorkflowStepChange={setWorkflowStep}
        canProceedToEdit={hasLoadedInput}
        onOpenStorageModal={() => setIsStorageOpen(true)}
        onUndo={handleUndo}
        onRedo={handleRedo}
        canUndo={canUndo}
        canRedo={canRedo}
      />

      {/* ===== KROK 1 — Vstup JSON ===== */}
      {workflowStep === 'input' && (
        <JsonInputScreen
          sampleDecks={SAMPLE_DECKS}
          sampleDocuments={SAMPLE_DOCUMENTS}
          onLoadPreset={handleSelectPreset}
          onLoadJson={handleLoadJson}
          onOpenStorageModal={() => setIsStorageOpen(true)}
          onLoadProject={(loadedDeck, loadedDoc) => {
            replaceMaterial({ deck: loadedDeck, document: loadedDoc });
            setActiveSlideIndex(0);
            setHasLoadedInput(true);
            setWorkflowStep('edit');
            fireConfetti({ particleCount: 60, spread: 65, origin: { y: 0.7 } });
          }}
          onProceed={() => setWorkflowStep('edit')}
          onOpenGenerator={() => setIsGeneratorOpen(true)}
          hasContent={hasLoadedInput}
        />
      )}

      {/* ===== KROK 2 — Editor prezentace/výpisků/testů ===== */}
      {workflowStep === 'edit' && (
        <main className="flex-1 flex flex-col p-4 max-w-[1920px] w-full mx-auto overflow-hidden">
          {/* Sub-tab bar pro tři editorské režimy + akce */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div
              className="flex items-center gap-1 p-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-sm)]"
            >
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
                onClick={() => setIsGeneratorOpen(true)}
                className="btn-primary flex items-center gap-1.5 px-3.5 py-2 text-xs"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Generovat materiály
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
                onClick={() => setWorkflowStep('input')}
                className="btn-ghost flex items-center gap-1.5 px-3 py-2 text-xs"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Vstup
              </button>
              <button
                onClick={() => setWorkflowStep('export')}
                className="btn-secondary flex items-center gap-1.5 px-3.5 py-2 text-xs border-[var(--primary)]! text-[var(--primary)]!"
              >
                Krok 3: Export <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Dvousloupcový editor */}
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

      {/* ===== KROK 3 — Export ===== */}
      {workflowStep === 'export' && (
        <MaterialExportScreen
          onBack={() => setWorkflowStep('edit')}
          onOpenExportDialog={handleOpenExportDialog}
        />
      )}

      {/* Studio promptů pro NotebookLM */}
      <Suspense fallback={null}>
        <GeneratorModal
          isOpen={isGeneratorOpen}
          onClose={() => setIsGeneratorOpen(false)}
          onLoadJson={handleLoadJson}
          onTopicChosen={(topicNumber) =>
            updateDocument((prev) => ({ ...prev, maturitaTopic: topicNumber }))
          }
        />

        {/* Project Storage Modal (Uložené projekty v prohlížeči) */}
        <ProjectStorageModal
          isOpen={isStorageOpen}
          onClose={() => setIsStorageOpen(false)}
          deck={deck}
          document={document}
          onLoadProject={(loadedDeck, loadedDoc) => {
            handleBeforeChange('Před načtením projektu');
            replaceMaterial({ deck: loadedDeck, document: loadedDoc });
            setActiveSlideIndex(0);
            setHasLoadedInput(true);
            setIsStorageOpen(false);
            fireConfetti({ particleCount: 60, spread: 65, origin: { y: 0.7 } });
          }}
        />

        {/* Export & Publication Modal */}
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
            if (workflowStep !== 'edit') setWorkflowStep('edit');
            // Necháme testový list vykreslit, teprve pak otevřeme dialog tisku.
            window.setTimeout(() => window.print(), 450);
          }}
        />
      </Suspense>

      <GeminiAssistant activeSlideIndex={activeSlideIndex} activeSlide={deck.slides[activeSlideIndex]} />
    </div>
  );
};

// Helper components for sub-tabs in Editor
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
      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
        active
          ? 'bg-[var(--primary)] text-white shadow-sm'
          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

export default App;
