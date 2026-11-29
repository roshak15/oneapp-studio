import React, { useMemo } from 'react';
import {
  DndContext,
  DragOverlay,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  DragStartEvent,
  DragEndEvent,
} from '@dnd-kit/core';
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { Target, FileCode } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import { TerminalDropzone } from '../dnd/TerminalDropzone';
import { BlockPalette } from '../dnd/BlockPalette';
import { DraggableBlock } from '../dnd/DraggableBlock';
import { LivePipelinePreview } from './LivePipelinePreview';
import { DiffViewer } from './DiffViewer';
import { computeOutputDiff } from '../../engine/shell/diff';
import { executePipeline } from '../../engine/shell/pipeline';
import { Block } from '../../types/content';

export const LogForgeView: React.FC = () => {
  const {
    currentPack,
    currentTaskIndex,
    assembledBlocks,
    availableBlocks,
    isTaskCompleted,
    addBlockToTerminal,
    removeBlockFromTerminal,
    reorderTerminal,
    resetLine,
    setDragging,
  } = useGameStore();

  const [activeDragBlock, setActiveDragBlock] = React.useState<Block | null>(null);

  const sensors = useSensors(
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 250,
        tolerance: 5,
      },
    }),
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const task = currentPack?.tasks[currentTaskIndex];
  const datasetLines = useMemo(() => {
    if (!currentPack || !task || !task.dataset) return [];
    return currentPack.datasets[task.dataset]?.lines || [];
  }, [currentPack, task]);

  // Live real-time execution of current assembled blocks over dataset!
  const pipelineResult = useMemo(() => {
    return executePipeline(datasetLines, assembledBlocks);
  }, [datasetLines, assembledBlocks]);

  const targetOutput = useMemo(() => {
    return task?.targetPreview || task?.expectedOutput || [];
  }, [task]);

  const diff = useMemo(() => {
    return computeOutputDiff(pipelineResult.finalOutput, targetOutput);
  }, [pipelineResult.finalOutput, targetOutput]);

  // Auto-verify by output if diff matches!
  React.useEffect(() => {
    if (diff.isExactMatch && assembledBlocks.length > 0 && !isTaskCompleted) {
      useGameStore.getState().verify();
    }
  }, [diff.isExactMatch, assembledBlocks.length, isTaskCompleted]);

  if (!task) return null;

  const handleDragStart = (event: DragStartEvent) => {
    setDragging(true);
    const blockData = event.active.data.current?.block as Block | undefined;
    if (blockData) {
      setActiveDragBlock(blockData);
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try { navigator.vibrate(10); } catch { /* Vibrace není dostupná */ }
      }
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setDragging(false);
    setActiveDragBlock(null);
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try { navigator.vibrate(10); } catch { /* Vibrace není dostupná */ }
    }

    const { active, over } = event;
    if (!over) {
      const inTerminal = assembledBlocks.some((b) => b.id === active.id);
      if (inTerminal) {
        removeBlockFromTerminal(active.id as string);
      }
      return;
    }

    const activeId = active.id as string;
    const overId = over.id as string;

    const isActiveInTerminal = assembledBlocks.some((b) => b.id === activeId);
    const isOverTerminal =
      overId === 'terminal-dropzone' || assembledBlocks.some((b) => b.id === overId);
    const isOverPalette = overId === 'palette-dropzone';

    if (isActiveInTerminal && isOverTerminal && activeId !== overId) {
      const oldIndex = assembledBlocks.findIndex((b) => b.id === activeId);
      const newIndex = assembledBlocks.findIndex((b) => b.id === overId);
      if (oldIndex !== -1 && newIndex !== -1) {
        reorderTerminal(arrayMove(assembledBlocks, oldIndex, newIndex));
      }
      return;
    }

    if (!isActiveInTerminal && isOverTerminal) {
      const block = availableBlocks.find((b) => b.id === activeId);
      if (block) {
        addBlockToTerminal(block);
      }
      return;
    }

    if (isActiveInTerminal && isOverPalette) {
      removeBlockFromTerminal(activeId);
    }
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="w-full max-w-6xl mx-auto px-4 py-4 md:py-6 pb-28 flex flex-col gap-5">
        {/* Task Brief */}
        <div className="bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl p-4 md:p-5 shadow-[var(--shadow-sm)] flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono font-bold uppercase tracking-wider px-2.5 py-1 rounded-md bg-[var(--primary-highlight)] text-[var(--primary-hover)] border border-[var(--primary)]/30 tabular-nums">
              Log Forge • Úroveň {task.difficulty}/5
            </span>
            <span className="text-xs font-mono text-[var(--text-muted)] tabular-nums">#{task.id}</span>
          </div>

          <h1 className="text-xl md:text-2xl font-extrabold text-[var(--text-primary)] tracking-tight mt-1">
            {task.title}
          </h1>

          <p className="text-sm md:text-base text-[var(--text-secondary)] leading-relaxed font-sans">
            {task.brief}
          </p>
        </div>

        {/* Top Split: Raw Sample Log vs Target Output Preview */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Raw Log */}
          <div className="bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl overflow-hidden flex flex-col shadow-[var(--shadow-sm)]">
            <div className="flex items-center justify-between px-3.5 py-2 text-xs font-mono text-[var(--text-secondary)] border-b border-[var(--border-subtle)]">
              <span className="flex items-center gap-1.5 font-bold text-[var(--text-primary)] tabular-nums">
                <FileCode className="w-4 h-4 text-[var(--primary)]" />
                Vstupní surový log ({datasetLines.length} řádků)
              </span>
              <span>{task.dataset}</span>
            </div>
            <pre className="text-xs font-mono text-[#e2e8f0] bg-[#0f172a] p-3 max-h-36 overflow-y-auto overflow-x-auto whitespace-pre leading-relaxed">
              {datasetLines.slice(0, 15).join('\n')}
              {datasetLines.length > 15 && '\n...'}
            </pre>
          </div>

          {/* Target Preview */}
          <div className="bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl overflow-hidden flex flex-col shadow-[var(--shadow-sm)]">
            <div className="flex items-center justify-between px-3.5 py-2 text-xs font-mono text-[var(--text-secondary)] border-b border-[var(--border-subtle)]">
              <span className="flex items-center gap-1.5 font-bold text-[var(--success)] tabular-nums">
                <Target className="w-4 h-4 text-[var(--success)]" />
                Cílový tvar výsledku ({targetOutput.length} řádků)
              </span>
              <span>Cíl</span>
            </div>
            <pre className="text-xs font-mono text-[#a7f3d0] bg-[#0f172a] p-3 max-h-36 overflow-y-auto overflow-x-auto whitespace-pre leading-relaxed">
              {targetOutput.join('\n')}
            </pre>
          </div>
        </div>

        {/* Middle: Interactive Pipeline Builder */}
        <div className="flex flex-col gap-4">
          <TerminalDropzone
            blocks={assembledBlocks}
            onRemoveBlock={removeBlockFromTerminal}
            onReset={resetLine}
          />

          <BlockPalette
            blocks={availableBlocks}
            onAddBlock={addBlockToTerminal}
          />
        </div>

        {/* Bottom: Live Intermediate Preview & Diff */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7">
            <LivePipelinePreview pipelineResult={pipelineResult} />
          </div>

          <div className="lg:col-span-5 flex flex-col gap-4">
            <DiffViewer
              studentOutput={pipelineResult.finalOutput}
              targetOutput={targetOutput}
            />

            {diff.isExactMatch && task.referenceSolution && (
              <div className="p-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-default)] text-xs font-mono text-[var(--text-secondary)]">
                <span className="font-bold text-[var(--text-primary)] block mb-1">Referenční řešení pro srovnání:</span>
                <code>{task.referenceSolution}</code>
              </div>
            )}
          </div>
        </div>
      </div>

      <DragOverlay dropAnimation={null}>
        {activeDragBlock ? (
          <div className="opacity-90 scale-105 shadow-2xl pointer-events-none">
            <DraggableBlock block={activeDragBlock} />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
};
