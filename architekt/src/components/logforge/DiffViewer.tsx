import React from 'react';
import { PlusCircle, MinusCircle, AlertCircle, CheckCircle2 } from 'lucide-react';

interface DiffViewerProps {
  studentOutput: string[];
  targetOutput: string[];
}

export function computeOutputDiff(actual: string[], expected: string[]) {
  const normActual = actual.map((l) => l.trim());
  const normExpected = expected.map((l) => l.trim());

  const isExactMatch = normActual.join('\n') === normExpected.join('\n');
  if (isExactMatch) {
    return { isExactMatch: true, missing: [], extra: [], isOrderOnly: false };
  }

  const missing = expected.filter((exp) => !actual.some((act) => act.trim() === exp.trim()));
  const extra = actual.filter((act) => !expected.some((exp) => exp.trim() === act.trim()));

  const actualSorted = [...normActual].sort().join('\n');
  const expectedSorted = [...normExpected].sort().join('\n');
  const isOrderOnly = actualSorted === expectedSorted && !isExactMatch;

  return {
    isExactMatch: false,
    missing,
    extra,
    isOrderOnly,
  };
}

export const DiffViewer: React.FC<DiffViewerProps> = ({ studentOutput, targetOutput }) => {
  const diff = computeOutputDiff(studentOutput, targetOutput);

  if (diff.isExactMatch) {
    return (
      <div className="p-3.5 rounded-xl bg-emerald-950/40 border border-emerald-500/50 flex items-center gap-2.5 text-emerald-300 text-sm font-mono animate-in fade-in">
        <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
        <span>Výstup pipeline se přesně shoduje s cílovým výsledkem!</span>
      </div>
    );
  }

  return (
    <div className="w-full bg-slate-950/90 border border-slate-800 rounded-2xl p-4 flex flex-col gap-3 font-mono text-xs">
      <div className="flex items-center gap-2 text-rose-400 font-bold border-b border-slate-800 pb-2">
        <AlertCircle className="w-4 h-4" />
        <span>Rozdíl oproti cílovému tvaru:</span>
      </div>

      {diff.isOrderOnly && (
        <div className="p-2.5 rounded-lg bg-amber-950/40 border border-amber-500/40 text-amber-300 flex items-center gap-2">
          <span>⚠️ Data obsahují správné řádky, ale v nesprávném pořadí! Zkontrolujte sort (-rn vs vzestupně).</span>
        </div>
      )}

      {diff.missing.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="text-rose-400 font-semibold flex items-center gap-1">
            <MinusCircle className="w-3.5 h-3.5" />
            Chybějící řádky v pipeline ({diff.missing.length}):
          </span>
          <div className="bg-rose-950/20 border border-rose-900/40 rounded-lg p-2 text-rose-300 space-y-1">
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
          <span className="text-amber-400 font-semibold flex items-center gap-1">
            <PlusCircle className="w-3.5 h-3.5" />
            Přebývající řádky navíc ({diff.extra.length}):
          </span>
          <div className="bg-amber-950/20 border border-amber-900/40 rounded-lg p-2 text-amber-300 space-y-1 max-h-32 overflow-y-auto">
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
