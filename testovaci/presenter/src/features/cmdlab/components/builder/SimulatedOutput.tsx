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
    <div className="w-full flex flex-col gap-3 animate-fade-in-up">
      {/* Validation Banner */}
      <div
        className={`p-4 rounded-xl border flex items-start gap-3 shadow-[var(--shadow-sm)] ${
          validationResult.valid
            ? 'bg-[var(--success-highlight)] border-[var(--success)]/45 text-[var(--text-primary)]'
            : 'bg-[var(--error-highlight)] border-[var(--error)]/45 text-[var(--text-primary)]'
        }`}
      >
        {validationResult.valid ? (
          <CheckCircle2 className="w-5 h-5 text-[var(--success)] shrink-0 mt-0.5" />
        ) : (
          <AlertCircle className="w-5 h-5 text-[var(--error)] shrink-0 mt-0.5" />
        )}
        <div className="flex flex-col gap-1 text-sm">
          <span className={`font-bold ${validationResult.valid ? 'text-[var(--success)]' : 'text-[var(--error)]'}`}>
            {validationResult.valid ? 'Správné řešení!' : 'Chyba v sestavení:'}
          </span>
          <p className="text-xs md:text-sm font-mono text-[var(--text-primary)]">
            {validationResult.valid
              ? 'Příkaz je syntakticky i sémanticky v pořádku.'
              : validationResult.message}
          </p>
          {validationResult.valid && explanation && (
            <p className="text-xs mt-1 text-[var(--text-secondary)] font-sans italic">
              💡 {explanation}
            </p>
          )}
        </div>
      </div>

      {/* Simulated Terminal Output — intentionally dark console */}
      {validationResult.valid && output && (
        <div className="terminal-box bg-[#0f172a] border border-[#1e293b] rounded-xl p-4 font-mono text-xs md:text-sm text-[#e2e8f0] overflow-x-auto shadow-inner">
          <div className="flex items-center gap-2 text-[#94a3b8] text-xs pb-2 mb-2 border-b border-[#1e293b] select-none">
            <Terminal className="w-3.5 h-3.5 text-[#34d399]" />
            <span>Simulovaný standardní výstup (STDOUT):</span>
          </div>
          <pre className="whitespace-pre leading-relaxed font-mono text-[#e2e8f0]">
            {output.join('\n')}
          </pre>
        </div>
      )}
    </div>
  );
};
