import React from 'react';
import { useDroppable } from '@dnd-kit/core';
import {
  SortableContext,
  horizontalListSortingStrategy,
} from '@dnd-kit/sortable';
import { RotateCcw, Terminal as TerminalIcon } from 'lucide-react';
import { Block } from '../../types/content';
import { DraggableBlock } from './DraggableBlock';

interface TerminalDropzoneProps {
  blocks: Block[];
  onRemoveBlock: (id: string) => void;
  onReset: () => void;
}

export const TerminalDropzone: React.FC<TerminalDropzoneProps> = ({
  blocks,
  onRemoveBlock,
  onReset,
}) => {
  const { setNodeRef, isOver } = useDroppable({
    id: 'terminal-dropzone',
  });

  return (
    <div
      ref={setNodeRef}
      className={`terminal-box relative w-full rounded-xl border-2 transition-colors p-4 md:p-5 min-h-[140px] md:min-h-[160px] flex flex-col justify-between bg-[#0f172a] text-[#e2e8f0] ${
        isOver
          ? 'border-[#34d399] shadow-[var(--shadow-md)]'
          : 'border-[#1e293b]'
      }`}
    >
      {/* Terminal Title Bar */}
      <div className="flex items-center justify-between pb-3 border-b border-[#1e293b] mb-3 text-xs text-[#94a3b8]">
        <div className="flex items-center gap-2 font-mono">
          <div className="flex gap-1.5">
            <span className="w-3 h-3 rounded-full bg-red-500/85 inline-block" />
            <span className="w-3 h-3 rounded-full bg-yellow-500/85 inline-block" />
            <span className="w-3 h-3 rounded-full bg-emerald-500/85 inline-block" />
          </div>
          <span className="ml-2 flex items-center gap-1 text-[#e2e8f0] font-semibold">
            <TerminalIcon className="w-3.5 h-3.5 text-[#34d399]" />
            bash — 80x24
          </span>
        </div>

        {blocks.length > 0 && (
          <button
            type="button"
            onClick={onReset}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[#94a3b8] hover:text-[#f8fafc] hover:bg-[#1e293b] transition-colors cursor-pointer"
            title="Vymazat řádek"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Vyčistit</span>
          </button>
        )}
      </div>

      {/* Interactive Command Line */}
      <div className="flex items-center flex-wrap gap-2.5 flex-1 items-start min-h-[60px]">
        <span className="font-mono font-bold text-[#34d399] select-none flex items-center py-2 pr-1">
          student@lab:~$
        </span>

        {blocks.length === 0 ? (
          <div className="flex items-center py-2 text-[#94a3b8] font-mono text-sm italic select-none">
            Přetáhněte bloky sem nebo na ně klikněte v paletě níže...
          </div>
        ) : (
          <SortableContext items={blocks.map((b) => b.id)} strategy={horizontalListSortingStrategy}>
            {blocks.map((block) => (
              <DraggableBlock
                key={block.id}
                block={block}
                isTerminalItem
                onRemove={() => onRemoveBlock(block.id)}
                onTap={() => onRemoveBlock(block.id)}
              />
            ))}
          </SortableContext>
        )}
      </div>

      {/* Instruction footer */}
      <div className="pt-2 text-xs font-mono text-[#94a3b8] flex justify-between tabular-nums">
        <span>Klepnutím na blok v řádku jej vrátíte do palety</span>
        <span>{blocks.length} {blocks.length === 1 ? 'blok' : 'bloků'}</span>
      </div>
    </div>
  );
};
