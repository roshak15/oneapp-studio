import React from 'react';
import { Play, ArrowRight, RotateCcw } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';

export const BottomActionBar: React.FC = () => {
  const {
    assembledBlocks,
    isTaskCompleted,
    verify,
    nextTask,
    resetLine,
    currentPack,
    currentTaskIndex,
  } = useGameStore();

  const isLastTask = currentPack && currentTaskIndex === currentPack.tasks.length - 1;

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-40 print:hidden bg-[var(--bg-surface)]/95 backdrop-blur-md border-t border-[var(--border-default)] px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] transition-colors"
    >
      <div className="max-w-md md:max-w-2xl mx-auto flex items-center gap-3">
        {/* Reset Line button */}
        <button
          type="button"
          onClick={resetLine}
          disabled={assembledBlocks.length === 0}
          className="h-12 w-12 shrink-0 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:pointer-events-none transition-colors flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-[var(--primary)] cursor-pointer"
          title="Vymazat příkazový řádek"
          aria-label="Vymazat příkazový řádek"
        >
          <RotateCcw className="w-5 h-5" />
        </button>

        {/* Primary Action Button */}
        {isTaskCompleted ? (
          <button
            type="button"
            onClick={nextTask}
            className="flex-1 h-12 md:h-14 px-6 rounded-lg font-bold text-white bg-[var(--success)] hover:opacity-90 transition-opacity shadow-[var(--shadow-sm)] flex items-center justify-center gap-2 text-base focus:outline-none focus:ring-2 focus:ring-[var(--success)] cursor-pointer"
          >
            <span>{isLastTask ? 'Zobrazit vyhodnocení' : 'Další úloha'}</span>
            <ArrowRight className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => verify()}
            disabled={assembledBlocks.length === 0}
            className="flex-1 h-12 md:h-14 px-6 rounded-lg font-bold text-[var(--primary-text-on)] bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-40 disabled:pointer-events-none transition-colors shadow-[var(--shadow-sm)] flex items-center justify-center gap-2 text-base focus:outline-none focus:ring-2 focus:ring-[var(--primary)] cursor-pointer"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>Ověřit příkaz</span>
          </button>
        )}
      </div>
    </div>
  );
};
