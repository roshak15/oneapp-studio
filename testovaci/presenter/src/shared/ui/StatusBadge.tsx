import React from 'react';
import { Cloud, HardDrive, FileEdit, UserCheck, AlertTriangle } from 'lucide-react';

export type StatusBadgeVariant =
  | 'draft_unlinked'
  | 'offline_saved'
  | 'synced'
  | 'guest_mode'
  | 'conflict';

interface StatusBadgeProps {
  variant: StatusBadgeVariant;
  onClick?: () => void;
  title?: string;
}

const BADGE_META: Record<
  StatusBadgeVariant,
  { label: string; className: string; icon: React.ReactNode }
> = {
  draft_unlinked: {
    label: 'Lokální koncept',
    className:
      'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/25',
    icon: <FileEdit className="w-3 h-3" />,
  },
  offline_saved: {
    label: 'Uloženo offline',
    className:
      'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25',
    icon: <HardDrive className="w-3 h-3" />,
  },
  synced: {
    label: 'Synchronizováno',
    className:
      'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
    icon: <Cloud className="w-3 h-3" />,
  },
  guest_mode: {
    label: 'Nepřihlášený režim',
    className:
      'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30',
    icon: <UserCheck className="w-3 h-3" />,
  },
  conflict: {
    label: 'Konflikt verzí',
    className:
      'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30',
    icon: <AlertTriangle className="w-3 h-3" />,
  },
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({ variant, onClick, title }) => {
  const meta = BADGE_META[variant];
  const baseClass = `inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors whitespace-nowrap ${meta.className}`;

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={title}
        className={`${baseClass} cursor-pointer hover:opacity-85`}
      >
        {meta.icon}
        <span>{meta.label}</span>
      </button>
    );
  }

  return (
    <span className={baseClass} title={title}>
      {meta.icon}
      <span>{meta.label}</span>
    </span>
  );
};
