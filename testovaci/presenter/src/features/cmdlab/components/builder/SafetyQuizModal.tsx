import React, { useState } from 'react';
import { AlertTriangle, ShieldCheck, X, AlertCircle } from 'lucide-react';
import { Task } from '../../types/content';

interface SafetyQuizModalProps {
  isOpen: boolean;
  task: Task;
  error?: string | null;
  onClearError?: () => void;
  onConfirm: (selectedIndex: number) => void;
  onClose: () => void;
}

export const SafetyQuizModal: React.FC<SafetyQuizModalProps> = ({
  isOpen,
  task,
  error,
  onClearError,
  onConfirm,
  onClose,
}) => {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  if (!isOpen) return null;

  const quiz = task.safetyQuiz || {
    question: 'Tento příkaz obsahuje destruktivní operaci. Co přesně udělá?',
    options: [
      'Nenávratně smaže data nebo přepíše souborový systém dle zadaných parametrů.',
      'Pouze provede simulaci a zobrazí náhled bez reálného zápisu.',
      'Vytvoří bezpečnou zálohu a vypíše nápovědu.'
    ],
    correctIndex: 0,
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-fade-in-up">
      <div className="w-full max-w-md bg-[var(--bg-surface)] border-2 border-[var(--error)]/60 rounded-xl p-6 shadow-[var(--shadow-lg)] flex flex-col gap-4 text-[var(--text-primary)]">
        <div className="flex items-center justify-between pb-3 border-b border-[var(--error)]/25">
          <div className="flex items-center gap-2.5 text-[var(--error)] font-bold text-lg">
            <AlertTriangle className="w-6 h-6" />
            <span>Bezpečnostní prověrka</span>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer"
            aria-label="Zavřít"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-[var(--text-secondary)]">
          Tento příkaz může trvale smazat data nebo přepsat diskový oddíl. Než příkaz spustíte, prokažte pochopení jeho důsledků:
        </p>

        <div className="font-semibold text-[var(--text-primary)] text-base bg-[var(--bg-inset)] p-3 rounded-lg border border-[var(--border-default)]">
          {quiz.question}
        </div>

        <div className="flex flex-col gap-2.5">
          {quiz.options.map((opt, index) => (
            <button
              key={index}
              onClick={() => {
                setSelectedIdx(index);
                onClearError?.();
              }}
              className={`text-left p-3.5 rounded-xl border-2 transition-colors font-sans text-sm min-h-[48px] flex items-center gap-3 cursor-pointer ${
                selectedIdx === index
                  ? 'border-[var(--error)] bg-[var(--error-highlight)] text-[var(--text-primary)] font-semibold'
                  : 'border-[var(--border-default)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
              }`}
            >
              <span className={`w-5 h-5 rounded-full border flex items-center justify-center text-xs shrink-0 ${
                selectedIdx === index ? 'border-[var(--error)] bg-[var(--error)] text-white font-bold' : 'border-[var(--border-default)] text-[var(--text-secondary)]'
              }`}>
                {String.fromCharCode(65 + index)}
              </span>
              <span>{opt}</span>
            </button>
          ))}
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-[var(--error-highlight)] border border-[var(--error)]/40 text-[var(--error)] text-xs font-medium flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="pt-2 flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary flex-1 py-3 px-4 font-medium min-h-[48px] cursor-pointer"
          >
            Zrušit
          </button>
          <button
            type="button"
            disabled={selectedIdx === null}
            onClick={() => selectedIdx !== null && onConfirm(selectedIdx)}
            className="flex-1 py-3 px-4 rounded-lg font-bold bg-[var(--error)] hover:opacity-90 text-white transition-opacity shadow-[var(--shadow-sm)] disabled:opacity-50 disabled:pointer-events-none min-h-[48px] flex items-center justify-center gap-2 cursor-pointer"
          >
            <ShieldCheck className="w-5 h-5" />
            <span>Potvrdit a spustit</span>
          </button>
        </div>
      </div>
    </div>
  );
};
