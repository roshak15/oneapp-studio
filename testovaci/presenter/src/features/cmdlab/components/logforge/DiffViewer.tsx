import React from 'react';
import { PlusCircle, MinusCircle, AlertCircle, CheckCircle2 } from 'lucide-react';
import { computeOutputDiff } from '../../engine/shell/diff';

interface DiffViewerProps {
  studentOutput: string[];
  targetOutput: string[];
}

export const DiffViewer: React.FC<DiffViewerProps> = ({ studentOutput, targetOutput }) => {
  const diff = computeOutputDiff(studentOutput, targetOutput);

  if (diff.isExactMatch) {
    return (
      <div className="p-3.5 rounded-xl bg-[var(--success-highlight)] border border-[var(--success)]/45 flex items-center gap-2.5 text-[var(--success)] text-sm font-mono font-semibold animate-fade-in-up">
        <CheckCircle2 className="w-5 h-5 shrink-0" />
        <span>Výstup pipeline se přesně shoduje s cílovým výsledkem!</span>
      </div>
    );
  }

  return (
    <div className="w-full bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl p-4 flex flex-col gap-3 font-mono text-xs shadow-[var(--shadow-sm)]">
      <div className="flex items-center gap-2 text-[var(--error)] font-bold border-b border-[var(--border-subtle)] pb-2">
        <AlertCircle className="w-4 h-4" />
        <span>Rozdíl oproti cílovému tvaru:</span>
      </div>

      {diff.isOrderOnly && (
        <div className="p-2.5 rounded-md bg-[var(--warning-highlight)] text-[var(--warning)] flex items-center gap-2">
          <span>⚠️ Data obsahují správné řádky, ale v nesprávném pořadí! Zkontrolujte sort (-rn vs vzestupně).</span>
        </div>
      )}

      {diff.missing.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="text-[var(--error)] font-semibold flex items-center gap-1 tabular-nums">
            <MinusCircle className="w-3.5 h-3.5" />
            Chybějící řádky v pipeline ({diff.missing.length}):
          </span>
          <div className="bg-[var(--error-highlight)] rounded-md p-2 text-[var(--text-primary)] space-y-1">
            {diff.missing.map((line, idx) => (
              <div key={idx} className="truncate">
                - {line}
              </div>
            ))}
          </div>
        </div>
      )}

      {diff.extra.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="text-[var(--warning)] font-semibold flex items-center gap-1 tabular-nums">
            <PlusCircle className="w-3.5 h-3.5" />
            Přebývající řádky navíc ({diff.extra.length}):
          </span>
          <div className="bg-[var(--warning-highlight)] rounded-md p-2 text-[var(--text-primary)] space-y-1 max-h-32 overflow-y-auto">
            {diff.extra.map((line, idx) => (
              <div key={idx} className="truncate">
                + {line}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
