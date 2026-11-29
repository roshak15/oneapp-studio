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
    <div className="w-full bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl p-4 flex flex-col gap-3 shadow-[var(--shadow-sm)]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-[var(--warning)] flex items-center gap-1.5 tabular-nums">
          <Lightbulb className="w-4 h-4" />
          Stupňovité nápovědy ({hintsRevealed}/{maxHints})
        </span>

        {hintsRevealed < maxHints && (
          <button
            type="button"
            onClick={onRevealHint}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[var(--warning-highlight)] text-[var(--warning)] hover:opacity-90 border border-[var(--warning)]/40 transition-opacity flex items-center gap-1 min-h-[36px] cursor-pointer tabular-nums"
          >
            <span>Odemknout další (-15 b)</span>
          </button>
        )}
      </div>

      {hintsRevealed === 0 ? (
        <p className="text-xs text-[var(--text-muted)] italic">
          Nevíte si rady? Můžete si odemknout nápovědu za 15 bodů ze skóre úlohy.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {hints.slice(0, hintsRevealed).map((hintText, idx) => (
            <div
              key={idx}
              className="p-2.5 rounded-lg bg-[var(--bg-inset)] border border-[var(--warning)]/35 text-xs text-[var(--text-primary)] font-mono flex items-start gap-2 animate-fade-in-up"
            >
              <span className="font-bold text-[var(--warning)] shrink-0 tabular-nums">#{idx + 1}</span>
              <span>{hintText}</span>
            </div>
          ))}

          {hintsRevealed >= 4 && task.solutions && task.solutions.length > 0 && (
            <div className="p-2.5 rounded-lg bg-[var(--success-highlight)] border border-[var(--success)]/45 text-xs font-mono text-[var(--text-primary)] flex items-start gap-2">
              <Check className="w-4 h-4 text-[var(--success)] shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-[var(--success)] block mb-0.5">Plné řešení:</span>
                <code>{task.solutions[0]}</code>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
