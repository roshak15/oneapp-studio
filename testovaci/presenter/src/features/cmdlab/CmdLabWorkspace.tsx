import React, { useEffect, useRef } from 'react';
import { BookOpen } from 'lucide-react';
import { useGameStore } from './store/gameStore';
import { CmdLabToolbar } from './components/layout/CmdLabToolbar';
import { BottomActionBar } from './components/layout/BottomActionBar';
import { CommandBuilderView } from './components/builder/CommandBuilderView';
import { LogForgeView } from './components/logforge/LogForgeView';
import { PackSelector } from './components/common/PackSelector';
import { OnboardingModal } from './components/common/OnboardingModal';
import { TeacherDashboard } from './components/teacher/TeacherDashboard';
import { ScoreCard } from './components/common/ScoreCard';
import {
  CMDLAB_PACK_LABELS,
  CurriculumClassId,
  getDefaultCmdLabPackForClass,
  getRecommendedCmdLabPacks,
  resolveCmdLabPackFromSearch,
} from './packCatalog';

export interface CmdLabWorkspaceProps {
  initialPackId?: string | null;
  selectedClass?: CurriculumClassId;
  onClose?: () => void;
}

export const CmdLabWorkspace: React.FC<CmdLabWorkspaceProps> = ({
  initialPackId,
  selectedClass = '3Op',
  onClose,
}) => {
  const {
    currentPack,
    currentTaskIndex,
    activeView,
    loadPack,
    setActiveView,
    isLoadingPack,
    packError,
  } = useGameStore();

  const lastAppliedInitialPackRef = useRef<string | null>(null);

  const currentTask = currentPack?.tasks[currentTaskIndex];
  const isLogForgeMode = currentTask?.mode === 'logforge';
  const recommendedPacks = getRecommendedCmdLabPacks(selectedClass);

  useEffect(() => {
    if (!initialPackId) {
      lastAppliedInitialPackRef.current = null;
      return;
    }
    if (lastAppliedInitialPackRef.current !== initialPackId) {
      lastAppliedInitialPackRef.current = initialPackId;
      void loadPack(initialPackId);
    }
  }, [initialPackId, loadPack]);

  useEffect(() => {
    if (initialPackId) return;
    if (!currentPack && !isLoadingPack && !packError) {
      const urlPack =
        typeof window !== 'undefined' ? resolveCmdLabPackFromSearch(window.location.search) : null;
      void loadPack(urlPack || getDefaultCmdLabPackForClass(selectedClass));
    }
  }, [initialPackId, selectedClass, currentPack, isLoadingPack, packError, loadPack]);

  const handleSelectRecommendedPack = (packId: string) => {
    setActiveView('game');
    void loadPack(packId);
  };

  return (
    <div className="w-full">
      <div className="cmdlab-root bg-[var(--bg-main)] text-[var(--text-primary)] overflow-hidden select-none [touch-action:pan-y] flex flex-col min-h-[calc(100vh-140px)] font-sans">
        <CmdLabToolbar onClose={onClose} />

        {/* Doporučené sady pro aktuálně zvolený ročník/třídu ŠVP */}
        <div className="bg-[var(--bg-surface-2)] border-b border-[var(--border-subtle)] px-4 py-2">
          <div className="max-w-6xl mx-auto flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-[var(--primary-hover)] font-mono font-semibold mr-1">
              <BookOpen className="w-3.5 h-3.5" />
              Doporučeno pro {selectedClass}:
            </span>
            {recommendedPacks.map((packId) => {
              const isSelected = currentPack?.packId === packId && activeView === 'game';
              return (
                <button
                  key={packId}
                  type="button"
                  onClick={() => handleSelectRecommendedPack(packId)}
                  className={`px-2.5 py-1 rounded-md font-mono transition-colors cursor-pointer border ${
                    isSelected
                      ? 'bg-[var(--primary-highlight)] border-[var(--primary)] text-[var(--primary-hover)] font-bold'
                      : 'bg-[var(--bg-surface)] border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  {CMDLAB_PACK_LABELS[packId]}
                </button>
              );
            })}
          </div>
        </div>

        <main className="flex-1 flex flex-col bg-[var(--bg-main)]">
          {isLoadingPack && (
            <div className="flex-1 flex items-center justify-center p-8 text-[var(--text-secondary)] min-h-[420px]">
              <div className="flex flex-col items-center gap-3">
                <div className="w-8 h-8 border-2 border-[var(--primary)] border-t-transparent rounded-full animate-spin" />
                <p className="font-mono text-sm">Načítání výukového balíku...</p>
              </div>
            </div>
          )}

          {packError && (
            <div className="max-w-md mx-auto my-12 p-6 rounded-xl bg-[var(--error-highlight)] border border-[var(--error)]/40 text-center">
              <h2 className="text-lg font-bold text-[var(--error)]">Chyba při načítání</h2>
              <p className="text-sm text-[var(--text-primary)] mt-2">{packError}</p>
              <button
                type="button"
                onClick={() => void loadPack('linux-text-tools')}
                className="mt-4 px-4 py-2 rounded-lg bg-[var(--error)] hover:opacity-90 text-white text-sm font-bold cursor-pointer"
              >
                Zkusit znovu
              </button>
            </div>
          )}

          {!isLoadingPack && !packError && (
            <>
              {activeView === 'packs' && <PackSelector />}
              {activeView === 'game' && (isLogForgeMode ? <LogForgeView /> : <CommandBuilderView />)}
              {activeView === 'teacher' && <TeacherDashboard />}
              {activeView === 'scorecard' && <ScoreCard />}
            </>
          )}
        </main>

        {activeView === 'game' && !isLoadingPack && !packError && <BottomActionBar />}
        <OnboardingModal />
      </div>
    </div>
  );
};

export default CmdLabWorkspace;
