import React from 'react';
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
import { HelpCircle, AlertTriangle, Sparkles } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import { TerminalDropzone } from '../dnd/TerminalDropzone';
import { BlockPalette } from '../dnd/BlockPalette';
import { DraggableBlock } from '../dnd/DraggableBlock';
import { ProgressiveHints } from './ProgressiveHints';
import { SimulatedOutput } from './SimulatedOutput';
import { SafetyQuizModal } from './SafetyQuizModal';
import { Block } from '../../types/content';

export const CommandBuilderView: React.FC = () => {
  const {
    currentPack,
    currentTaskIndex,
    assembledBlocks,
    availableBlocks,
    hintsRevealed,
    validationResult,
    simulatedOutput,
    isSafetyModalOpen,
    safetyQuizError,
    addBlockToTerminal,
    removeBlockFromTerminal,
    reorderTerminal,
    resetLine,
    revealHint,
    answerSafetyQuiz,
    clearSafetyQuizError,
    closeSafetyModal,
    setDragging,
  } = useGameStore();

  const [activeDragBlock, setActiveDragBlock] = React.useState<Block | null>(null);

  // DnD Sensors: 250ms touch delay + 5px tolerance as required by user!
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

  if (!currentPack || !currentPack.tasks[currentTaskIndex]) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-[var(--text-secondary)] gap-4">
        <Sparkles className="w-10 h-10 text-[var(--primary)] animate-pulse" />
        <p>Načítání výukové úlohy...</p>
      </div>
    );
  }

  const task = currentPack.tasks[currentTaskIndex];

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
      // Dragged out of any dropzone -> if it was in terminal, remove it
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

    // 1. Reordering within terminal
    if (isActiveInTerminal && isOverTerminal && activeId !== overId) {
      const oldIndex = assembledBlocks.findIndex((b) => b.id === activeId);
      const newIndex = assembledBlocks.findIndex((b) => b.id === overId);
      if (oldIndex !== -1 && newIndex !== -1) {
        reorderTerminal(arrayMove(assembledBlocks, oldIndex, newIndex));
      }
      return;
    }

    // 2. Dragging from palette to terminal
    if (!isActiveInTerminal && isOverTerminal) {
      const block = availableBlocks.find((b) => b.id === activeId);
      if (block) {
        addBlockToTerminal(block);
      }
      return;
    }

    // 3. Dragging from terminal back to palette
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
        {/* Task Brief Card */}
        <div className="bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl p-4 md:p-5 shadow-[var(--shadow-sm)] flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-bold uppercase tracking-wider px-2.5 py-1 rounded-md bg-[var(--primary-highlight)] text-[var(--primary-hover)] border border-[var(--primary)]/30 tabular-nums">
                Úroveň {task.difficulty}/5
              </span>
              {task.safety === 'destructive' && (
                <span className="flex items-center gap-1 text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-md bg-[var(--error-highlight)] text-[var(--error)] border border-[var(--error)]/30">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Destruktivní
                </span>
              )}
            </div>
            <span className="text-xs font-mono text-[var(--text-muted)] tabular-nums">
              #{task.id}
            </span>
          </div>

          <h1 className="text-xl md:text-2xl font-extrabold text-[var(--text-primary)] tracking-tight mt-1">
            {task.title}
          </h1>

          <p className="text-sm md:text-base text-[var(--text-secondary)] leading-relaxed font-sans">
            {task.brief}
          </p>

          {task.concept && (
            <div className="text-xs text-[var(--text-primary)] bg-[var(--primary-highlight)] border border-[var(--primary)]/25 rounded-lg p-2.5 mt-1 flex items-start gap-2">
              <HelpCircle className="w-4 h-4 text-[var(--primary)] shrink-0 mt-0.5" />
              <span>{task.concept}</span>
            </div>
          )}
        </div>

        {/* Responsive Grid: Desktop 2-columns, Mobile single-column */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Dropzone & Output */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            <TerminalDropzone
              blocks={assembledBlocks}
              onRemoveBlock={removeBlockFromTerminal}
              onReset={resetLine}
            />

            <SimulatedOutput
              output={simulatedOutput}
              validationResult={validationResult}
              explanation={task.explanation}
            />
          </div>

          {/* Right Column: Palette & Hints */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            <BlockPalette
              blocks={availableBlocks}
              onAddBlock={addBlockToTerminal}
            />

            <ProgressiveHints
              task={task}
              hintsRevealed={hintsRevealed}
              onRevealHint={revealHint}
            />
          </div>
        </div>

        {/* Destructive Action Modal */}
        {isSafetyModalOpen && (
          <SafetyQuizModal
            key={task.id}
            isOpen={isSafetyModalOpen}
            task={task}
            error={safetyQuizError}
            onClearError={clearSafetyQuizError}
            onConfirm={answerSafetyQuiz}
            onClose={closeSafetyModal}
          />
        )}
      </div>

      {/* Drag Overlay for smooth 60fps drag preview */}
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
