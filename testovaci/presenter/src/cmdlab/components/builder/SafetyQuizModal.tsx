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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-slate-900 border-2 border-red-500/80 rounded-2xl p-6 shadow-2xl flex flex-col gap-4 text-slate-100">
        <div className="flex items-center justify-between pb-3 border-b border-red-500/30">
          <div className="flex items-center gap-2.5 text-red-400 font-bold text-lg">
            <AlertTriangle className="w-6 h-6 animate-pulse" />
            <span>Bezpečnostní prověrka</span>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            aria-label="Zavřít"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-slate-300">
          Tento příkaz může trvale smazat data nebo přepsat diskový oddíl. Než příkaz spustíte, prokažte pochopení jeho důsledků:
        </p>

        <div className="font-semibold text-white text-base bg-slate-950 p-3 rounded-xl border border-slate-800">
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
              className={`text-left p-3.5 rounded-xl border-2 transition-all font-sans text-sm min-h-[48px] flex items-center gap-3 ${
                selectedIdx === index
                  ? 'border-red-500 bg-red-950/40 text-white font-medium shadow-md'
                  : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
              }`}
            >
              <span className={`w-5 h-5 rounded-full border flex items-center justify-center text-xs shrink-0 ${
                selectedIdx === index ? 'border-red-400 bg-red-500 text-black font-bold' : 'border-slate-600'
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
            className="p-3 rounded-xl bg-red-950/70 border border-red-500/60 text-red-200 text-xs font-medium flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="pt-2 flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-3 px-4 rounded-xl border border-slate-700 bg-slate-800 text-slate-300 font-medium hover:bg-slate-700 transition-colors min-h-[48px]"
          >
            Zrušit
          </button>
          <button
            type="button"
            disabled={selectedIdx === null}
            onClick={() => selectedIdx !== null && onConfirm(selectedIdx)}
            className="flex-1 py-3 px-4 rounded-xl font-bold bg-red-600 hover:bg-red-500 text-white transition-all shadow-lg shadow-red-900/40 disabled:opacity-50 disabled:pointer-events-none min-h-[48px] flex items-center justify-center gap-2"
          >
            <ShieldCheck className="w-5 h-5" />
            <span>Potvrdit a spustit</span>
          </button>
        </div>
      </div>
    </div>
  );
};
