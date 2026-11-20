import React from 'react';
import { useDroppable } from '@dnd-kit/core';
import {
  SortableContext,
  rectSortingStrategy,
} from '@dnd-kit/sortable';
import { Layers } from 'lucide-react';
import { Block } from '../../types/content';
import { DraggableBlock } from './DraggableBlock';

interface BlockPaletteProps {
  blocks: Block[];
  onAddBlock: (block: Block) => void;
}

export const BlockPalette: React.FC<BlockPaletteProps> = ({ blocks, onAddBlock }) => {
  const { setNodeRef } = useDroppable({
    id: 'palette-dropzone',
  });

  return (
    <div
      ref={setNodeRef}
      className="w-full bg-slate-900/90 border border-slate-800 rounded-2xl p-4 md:p-5 flex flex-col gap-3 shadow-inner"
      style={{ overscrollBehavior: 'contain' }}
    >
      <div className="flex items-center justify-between text-xs font-semibold text-slate-400 pb-2 border-b border-slate-800">
        <span className="flex items-center gap-1.5 uppercase tracking-wider">
          <Layers className="w-4 h-4 text-sky-400" />
          Zásobník bloků ({blocks.length})
        </span>
        <span className="text-[11px] text-slate-500">Kliknutím vložíte do příkazu</span>
      </div>

      {blocks.length === 0 ? (
        <div className="py-6 text-center text-slate-500 font-mono text-sm italic">
          Všechny bloky jsou umístěny v terminálu.
        </div>
      ) : (
        <SortableContext items={blocks.map((b) => b.id)} strategy={rectSortingStrategy}>
          <div className="flex flex-wrap gap-2.5 items-center min-h-[56px]">
            {blocks.map((block) => (
              <DraggableBlock
                key={block.id}
                block={block}
                onTap={() => onAddBlock(block)}
              />
            ))}
          </div>
        </SortableContext>
      )}
    </div>
  );
};
