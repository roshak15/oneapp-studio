import React from 'react';
import { FileJson, LayoutTemplate, Download, Check } from 'lucide-react';

export type WorkflowStep = 'input' | 'edit' | 'export';

interface WorkflowStepperProps {
  currentStep: WorkflowStep;
  onStepChange: (step: WorkflowStep) => void;
  canProceedToEdit: boolean; // JSON must be loaded before user can jump to Prezentace/Export
}

const STEPS: { key: WorkflowStep; label: string; icon: React.ReactNode; index: number }[] = [
  { key: 'input', label: 'Vstup JSON', icon: <FileJson className="w-4 h-4" />, index: 1 },
  { key: 'edit', label: 'Prezentace', icon: <LayoutTemplate className="w-4 h-4" />, index: 2 },
  { key: 'export', label: 'Export', icon: <Download className="w-4 h-4" />, index: 3 },
];

export const WorkflowStepper: React.FC<WorkflowStepperProps> = ({
  currentStep,
  onStepChange,
  canProceedToEdit,
}) => {
  const currentIndex = STEPS.findIndex((s) => s.key === currentStep);

  return (
    <div
      className="inline-flex items-center gap-1 p-1.5 rounded-full"
      style={{
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-subtle)',
        boxShadow: 'var(--shadow-md)',
      }}
    >
      {STEPS.map((step, idx) => {
        const isActive = step.key === currentStep;
        const isComplete = idx < currentIndex;
        const isDisabled = !canProceedToEdit && step.key !== 'input';

        return (
          <button
            key={step.key}
            onClick={() => !isDisabled && onStepChange(step.key)}
            disabled={isDisabled}
            className="flex items-center gap-2 px-4 py-2 rounded-full text-sm font-bold transition-all"
            style={
              isActive
                ? {
                    background: 'var(--primary)',
                    color: 'var(--primary-text-on)',
                    boxShadow: 'var(--shadow-primary)',
                  }
                : {
                    background: 'transparent',
                    color: isDisabled ? 'var(--text-muted)' : 'var(--text-secondary)',
                    cursor: isDisabled ? 'not-allowed' : 'pointer',
                    opacity: isDisabled ? 0.5 : 1,
                  }
            }
          >
            <span
              className="flex items-center justify-center w-6 h-6 rounded-full text-[11px] font-black"
              style={
                isActive
                  ? { background: 'rgba(255,255,255,0.22)', color: '#fff' }
                  : isComplete
                    ? { background: 'var(--success-highlight)', color: 'var(--success)' }
                    : { background: 'var(--bg-surface-2)', color: 'var(--text-muted)' }
              }
            >
              {isComplete ? <Check className="w-3.5 h-3.5" /> : step.index}
            </span>
            {step.label}
          </button>
        );
      })}
    </div>
  );
};
