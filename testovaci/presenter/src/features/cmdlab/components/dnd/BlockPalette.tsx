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
      className="w-full pt-3 border-t border-[var(--border-subtle)] flex flex-col gap-3"
      style={{ overscrollBehavior: 'contain' }}
    >
      <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)] pb-2 border-b border-[var(--border-subtle)]">
        <span className="flex items-center gap-1.5 uppercase tracking-wider tabular-nums">
          <Layers className="w-4 h-4 text-[var(--primary)]" />
          Zásobník bloků ({blocks.length})
        </span>
        <span className="text-xs text-[var(--text-muted)]">Kliknutím vložíte do příkazu</span>
      </div>

      {blocks.length === 0 ? (
        <div className="py-6 text-center text-[var(--text-muted)] font-mono text-sm italic">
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
