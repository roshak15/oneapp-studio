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
      className="fixed bottom-0 left-0 right-0 z-40 print:hidden bg-slate-950/95 backdrop-blur-lg border-t border-slate-800/80 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] transition-all"
    >
      <div className="max-w-md md:max-w-2xl mx-auto flex items-center gap-3">
        {/* Reset Line button */}
        <button
          type="button"
          onClick={resetLine}
          disabled={assembledBlocks.length === 0}
          className="h-12 w-12 shrink-0 rounded-xl border border-slate-700/80 bg-slate-900/80 text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-colors flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-slate-400"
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
            className="flex-1 h-12 md:h-14 px-6 rounded-xl font-bold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 active:scale-[0.98] transition-all shadow-lg shadow-emerald-950/50 flex items-center justify-center gap-2 text-base focus:outline-none focus:ring-2 focus:ring-emerald-400"
          >
            <span>{isLastTask ? 'Zobrazit vyhodnocení' : 'Další úloha'}</span>
            <ArrowRight className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => verify()}
            disabled={assembledBlocks.length === 0}
            className="flex-1 h-12 md:h-14 px-6 rounded-xl font-bold text-white bg-blue-600 hover:bg-blue-500 active:scale-[0.98] disabled:opacity-40 disabled:pointer-events-none transition-all shadow-lg shadow-blue-950/50 flex items-center justify-center gap-2 text-base focus:outline-none focus:ring-2 focus:ring-blue-400"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>Ověřit příkaz</span>
          </button>
        )}
      </div>
    </div>
  );
};
