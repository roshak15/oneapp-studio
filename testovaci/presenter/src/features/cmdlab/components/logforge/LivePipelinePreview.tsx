import React, { useState } from 'react';
import { Layers, ArrowDown, Info } from 'lucide-react';
import { PipelineExecutionResult } from '../../engine/shell/pipeline';

interface LivePipelinePreviewProps {
  pipelineResult: PipelineExecutionResult;
}

export const LivePipelinePreview: React.FC<LivePipelinePreviewProps> = ({ pipelineResult }) => {
  const [activeStageIndex, setActiveStageIndex] = useState<number | null>(null);

  const stages = pipelineResult.stages;
  const currentIdx = activeStageIndex !== null ? activeStageIndex : stages.length - 1;
  const currentStage = stages[currentIdx] || stages[0];

  return (
    <div className="w-full bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl p-4 md:p-5 flex flex-col gap-4 shadow-[var(--shadow-sm)]">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
        <div className="flex items-center gap-2">
          <Layers className="w-5 h-5 text-[var(--primary-hover)]" />
          <h2 className="text-sm md:text-base font-bold text-[var(--text-primary)] font-mono tabular-nums">
            Živý náhled pipeline ({stages.length - 1} {stages.length - 1 === 1 ? 'krok' : 'kroků'})
          </h2>
        </div>
        <span className="text-xs font-mono text-[var(--text-muted)] tabular-nums">
          Vyhodnoceno za {pipelineResult.executionTimeMs.toFixed(1)} ms
        </span>
      </div>

      {/* Pipeline Stages Progression Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 scrollbar-thin">
        {stages.map((stage, idx) => {
          const isSelected = idx === currentIdx;
          const isFinal = idx === stages.length - 1;

          return (
            <React.Fragment key={idx}>
              <button
                type="button"
                onClick={() => setActiveStageIndex(idx)}
                className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition-colors flex items-center gap-1.5 border cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--primary)] border-[var(--primary)] text-[var(--primary-text-on)] shadow-[var(--shadow-sm)]'
                    : 'bg-[var(--bg-surface-2)] border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <span>{stage.commandText}</span>
                <span
                  className={`text-[11px] px-1.5 py-0.5 rounded tabular-nums ${
                    isSelected ? 'bg-white/20 text-white' : 'bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                  }`}
                >
                  {stage.lineCount}
                </span>
              </button>

              {!isFinal && (
                <ArrowDown className="w-3.5 h-3.5 text-[var(--text-muted)] -rotate-90 shrink-0" />
              )}
            </React.Fragment>
          );
        })}
      </div>

      {/* Active Stage Data Stream Preview */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] font-mono tabular-nums">
          <span className="font-semibold text-[var(--primary-hover)]">
            Krok #{currentIdx}: {currentStage.commandText}
          </span>
          <span>{currentStage.lineCount} {currentStage.lineCount === 1 ? 'řádek' : 'řádků'}</span>
        </div>

        {currentStage.explanation && (
          <div className="py-1.5 px-2 bg-[var(--bg-inset)] rounded-md text-xs text-[var(--text-secondary)] flex items-start gap-2">
            <Info className="w-3.5 h-3.5 text-[var(--primary-hover)] shrink-0 mt-0.5" />
            <span className="font-sans">{currentStage.explanation}</span>
          </div>
        )}

        <div className="bg-[#0f172a] rounded-lg p-3 font-mono text-xs text-[#e2e8f0] overflow-x-auto max-h-56 overflow-y-auto">
          {currentStage.output.length === 0 ? (
            <div className="text-[#94a3b8] italic">Filtr nevrátil žádné řádky.</div>
          ) : (
            <pre className="whitespace-pre leading-relaxed">
              {currentStage.output.slice(0, 50).join('\n')}
              {currentStage.output.length > 50 && (
                <div className="text-[#94a3b8] italic mt-2">
                  ... a dalších {currentStage.output.length - 50} řádků
                </div>
              )}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
};
