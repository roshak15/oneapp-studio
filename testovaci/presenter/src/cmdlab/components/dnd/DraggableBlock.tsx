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
          bg: 'bg-blue-950/70 border-blue-500/60 text-blue-300 hover:border-blue-400',
          badge: 'bg-blue-600/30 text-blue-300',
          icon: <Terminal className="w-4 h-4 shrink-0 text-blue-400" aria-hidden="true" />,
          label: 'Příkaz',
        };
      case 'op':
        return {
          bg: 'bg-pink-950/70 border-pink-500/60 text-pink-300 hover:border-pink-400',
          badge: 'bg-pink-600/30 text-pink-300',
          icon: <GitCommit className="w-4 h-4 shrink-0 text-pink-400" aria-hidden="true" />,
          label: 'Operátor',
        };
      case 'arg':
        return {
          bg: 'bg-emerald-950/70 border-emerald-500/60 text-emerald-300 hover:border-emerald-400',
          badge: 'bg-emerald-600/30 text-emerald-300',
          icon: <FileText className="w-4 h-4 shrink-0 text-emerald-400" aria-hidden="true" />,
          label: 'Argument',
        };
      case 'flag':
        return {
          bg: 'bg-orange-950/70 border-orange-500/60 text-orange-300 hover:border-orange-400',
          badge: 'bg-orange-600/30 text-orange-300',
          icon: <Flag className="w-4 h-4 shrink-0 text-orange-400" aria-hidden="true" />,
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
      className={`group relative select-none inline-flex items-center gap-2.5 px-4 h-12 md:h-14 rounded-xl border-2 font-mono text-sm md:text-base font-semibold shadow-md transition-all cursor-grab active:cursor-grabbing focus:outline-none focus:ring-2 focus:ring-emerald-400 ${
        theme.bg
      } ${isDragging ? 'opacity-40 scale-95 ring-2 ring-emerald-400' : 'hover:scale-[1.02] active:scale-95'}`}
    >
      {theme.icon}
      <span className="tracking-tight text-white">{block.text}</span>

      {isTerminalItem && onRemove && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          className="ml-1 p-1 rounded-full text-slate-400 hover:text-red-400 hover:bg-red-950/50 transition-colors"
          title="Odebrat z příkazu"
          aria-label="Odebrat blok"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};
