import React from 'react';
import { Lightbulb, Check } from 'lucide-react';
import { Task } from '../../types/content';

interface ProgressiveHintsProps {
  task: Task;
  hintsRevealed: number;
  onRevealHint: () => void;
}

export const ProgressiveHints: React.FC<ProgressiveHintsProps> = ({
  task,
  hintsRevealed,
  onRevealHint,
}) => {
  const hints = task.hints || [];
  const maxHints = Math.min(4, hints.length + (task.solutions ? 1 : 0));

  return (
    <div className="w-full bg-slate-900/80 border border-slate-800 rounded-2xl p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
          <Lightbulb className="w-4 h-4" />
          Stupňovité nápovědy ({hintsRevealed}/{maxHints})
        </span>

        {hintsRevealed < maxHints && (
          <button
            type="button"
            onClick={onRevealHint}
            className="text-xs font-medium px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 border border-amber-500/40 transition-colors flex items-center gap-1 min-h-[36px]"
          >
            <span>Odemknout další (-15 b)</span>
          </button>
        )}
      </div>

      {hintsRevealed === 0 ? (
        <p className="text-xs text-slate-500 italic">
          Nevíte si rady? Můžete si odemknout nápovědu za 15 bodů ze skóre úlohy.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {hints.slice(0, hintsRevealed).map((hintText, idx) => (
            <div
              key={idx}
              className="p-2.5 rounded-xl bg-slate-950/80 border border-amber-500/30 text-xs text-amber-200/90 font-mono flex items-start gap-2 animate-in fade-in duration-200"
            >
              <span className="font-bold text-amber-400 shrink-0">#{idx + 1}</span>
              <span>{hintText}</span>
            </div>
          ))}

          {hintsRevealed >= 4 && task.solutions && task.solutions.length > 0 && (
            <div className="p-2.5 rounded-xl bg-slate-950 border border-emerald-500/50 text-xs font-mono text-emerald-300 flex items-start gap-2">
              <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-white block mb-0.5">Plné řešení:</span>
                <code>{task.solutions[0]}</code>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
