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
    <div className="w-full bg-slate-900/90 border border-slate-800 rounded-2xl p-4 md:p-5 flex flex-col gap-4 shadow-lg">
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <Layers className="w-5 h-5 text-pink-400" />
          <h3 className="text-sm md:text-base font-bold text-white font-mono">
            Živý náhled pipeline ({stages.length - 1} {stages.length - 1 === 1 ? 'krok' : 'kroků'})
          </h3>
        </div>
        <span className="text-[11px] font-mono text-slate-400">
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
                className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-mono font-semibold transition-all flex items-center gap-1.5 border ${
                  isSelected
                    ? 'bg-pink-600 border-pink-400 text-white shadow-md shadow-pink-950/50 scale-105'
                    : 'bg-slate-950/80 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                }`}
              >
                <span>{stage.commandText}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                    isSelected ? 'bg-pink-900/60 text-white' : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {stage.lineCount}
                </span>
              </button>

              {!isFinal && (
                <ArrowDown className="w-3.5 h-3.5 text-slate-600 -rotate-90 shrink-0" />
              )}
            </React.Fragment>
          );
        })}
      </div>

      {/* Active Stage Data Stream Preview */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between text-xs text-slate-400 font-mono">
          <span className="font-semibold text-pink-300">
            Krok #{currentIdx}: {currentStage.commandText}
          </span>
          <span>{currentStage.lineCount} {currentStage.lineCount === 1 ? 'řádek' : 'řádků'}</span>
        </div>

        {currentStage.explanation && (
          <div className="p-2 rounded-xl bg-slate-950/60 border border-slate-800/80 text-xs text-slate-300 flex items-start gap-2">
            <Info className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
            <span className="font-sans">{currentStage.explanation}</span>
          </div>
        )}

        <div className="bg-black/90 border border-slate-800/90 rounded-xl p-3 font-mono text-xs text-emerald-400 overflow-x-auto max-h-56 overflow-y-auto">
          {currentStage.output.length === 0 ? (
            <div className="text-slate-600 italic">Filtr nevrátil žádné řádky.</div>
          ) : (
            <pre className="whitespace-pre leading-relaxed">
              {currentStage.output.slice(0, 50).join('\n')}
              {currentStage.output.length > 50 && (
                <div className="text-slate-500 italic mt-2">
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
