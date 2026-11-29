import React from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Terminal, GitCommit, FileText, Flag, X } from 'lucide-react';
import { Block } from '../../types/content';

interface DraggableBlockProps {
  block: Block;
  isTerminalItem?: boolean;
  onRemove?: () => void;
  onTap?: () => void;
}

export const DraggableBlock: React.FC<DraggableBlockProps> = ({
  block,
  isTerminalItem = false,
  onRemove,
  onTap,
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: block.id, data: { block } });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    touchAction: 'none',
  };

  const getTheme = () => {
    switch (block.type) {
      case 'cmd':
        return {
          bg: 'bg-[#16233b] border-[#3b95dc]/70 text-[#f1f5f9] hover:border-[#60a5fa]',
          icon: <Terminal className="w-4 h-4 shrink-0 text-[#60a5fa]" aria-hidden="true" />,
          label: 'Příkaz',
        };
      case 'op':
        return {
          bg: 'bg-[#2a1732] border-[#ec4899]/70 text-[#f1f5f9] hover:border-[#f472b6]',
          icon: <GitCommit className="w-4 h-4 shrink-0 text-[#f472b6]" aria-hidden="true" />,
          label: 'Operátor',
        };
      case 'arg':
        return {
          bg: 'bg-[#102b25] border-[#10b981]/70 text-[#f1f5f9] hover:border-[#34d399]',
          icon: <FileText className="w-4 h-4 shrink-0 text-[#34d399]" aria-hidden="true" />,
          label: 'Argument',
        };
      case 'flag':
        return {
          bg: 'bg-[#2c1d13] border-[#f97316]/70 text-[#f1f5f9] hover:border-[#fb923c]',
          icon: <Flag className="w-4 h-4 shrink-0 text-[#fb923c]" aria-hidden="true" />,
          label: 'Přepínač',
        };
    }
  };

  const theme = getTheme();

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={onTap}
      role="button"
      tabIndex={0}
      aria-label={`${theme.label}: ${block.text}. ${isTerminalItem ? 'Kliknutím odeberete.' : 'Kliknutím vložíte do řádku.'}`}
      className={`group relative select-none inline-flex items-center gap-2.5 px-4 h-12 md:h-14 rounded-xl border-2 font-mono text-sm md:text-base font-semibold shadow-[var(--shadow-sm)] transition-[border-color,opacity] duration-150 ease-out cursor-grab active:cursor-grabbing focus:outline-none focus:ring-2 focus:ring-[var(--primary)] ${
        theme.bg
      } ${isDragging ? 'opacity-40 ring-2 ring-[var(--primary)]' : ''}`}
    >
      {theme.icon}
      <span className="tracking-tight text-[#f8fafc]">{block.text}</span>

      {isTerminalItem && onRemove && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          className="ml-1 p-1 rounded-full text-[#94a3b8] hover:text-[#f87171] hover:bg-red-950/60 transition-colors cursor-pointer"
          title="Odebrat z příkazu"
          aria-label="Odebrat blok"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};
