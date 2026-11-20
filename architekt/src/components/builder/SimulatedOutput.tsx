import React from 'react';
import { Terminal, CheckCircle2, AlertCircle } from 'lucide-react';
import { ValidationResult } from '../../engine/validator';

interface SimulatedOutputProps {
  output: string[] | null;
  validationResult: ValidationResult | null;
  explanation?: string;
}

export const SimulatedOutput: React.FC<SimulatedOutputProps> = ({
  output,
  validationResult,
  explanation,
}) => {
  if (!validationResult) return null;

  return (
    <div className="w-full flex flex-col gap-3 animate-in fade-in duration-200">
      {/* Validation Banner */}
      <div
        className={`p-4 rounded-2xl border-2 flex items-start gap-3 shadow-md ${
          validationResult.valid
            ? 'bg-emerald-950/40 border-emerald-500/60 text-emerald-200'
            : 'bg-rose-950/40 border-rose-500/60 text-rose-200'
        }`}
      >
        {validationResult.valid ? (
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
        ) : (
          <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
        )}
        <div className="flex flex-col gap-1 text-sm">
          <span className="font-bold">
            {validationResult.valid ? 'Správné řešení!' : 'Chyba v sestavení:'}
          </span>
          <p className="text-xs md:text-sm font-mono opacity-90">
            {validationResult.valid
              ? 'Příkaz je syntakticky i sémanticky v pořádku.'
              : validationResult.message}
          </p>
          {validationResult.valid && explanation && (
            <p className="text-xs mt-1 text-emerald-300/80 font-sans italic">
              💡 {explanation}
            </p>
          )}
        </div>
      </div>

      {/* Simulated Terminal Output */}
      {validationResult.valid && output && (
        <div className="bg-black/90 border border-slate-800 rounded-2xl p-4 font-mono text-xs md:text-sm text-emerald-400 overflow-x-auto shadow-inner">
          <div className="flex items-center gap-2 text-slate-500 text-[11px] pb-2 mb-2 border-b border-slate-900 select-none">
            <Terminal className="w-3.5 h-3.5" />
            <span>Simulovaný standardní výstup (STDOUT):</span>
          </div>
          <pre className="whitespace-pre leading-relaxed font-mono">
            {output.join('\n')}
          </pre>
        </div>
      )}
    </div>
  );
};
