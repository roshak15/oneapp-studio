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
      'bg-slate-100 text-[#475569] border-slate-300 dark:bg-slate-400/15 dark:text-slate-200 dark:border-slate-400/30',
    icon: <FileEdit className="w-3.5 h-3.5" />,
  },
  offline_saved: {
    label: 'Uloženo offline',
    className:
      'bg-[#e8f2fa] text-[#125d97] border-[#1674bb]/25 dark:bg-[#3b95dc]/15 dark:text-[#7cc4fa] dark:border-[#3b95dc]/30',
    icon: <HardDrive className="w-3.5 h-3.5" />,
  },
  synced: {
    label: 'Synchronizováno',
    className:
      'bg-emerald-50 text-[#15803d] border-emerald-600/25 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-400/30',
    icon: <Cloud className="w-3.5 h-3.5" />,
  },
  guest_mode: {
    label: 'Nepřihlášený režim',
    className:
      'bg-amber-50 text-[#a16207] border-amber-600/25 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-400/30',
    icon: <UserCheck className="w-3.5 h-3.5" />,
  },
  conflict: {
    label: 'Konflikt verzí',
    className:
      'bg-red-50 text-[#b91c1c] border-red-600/25 dark:bg-red-500/15 dark:text-red-300 dark:border-red-400/30',
    icon: <AlertTriangle className="w-3.5 h-3.5" />,
  },
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({ variant, onClick, title }) => {
  const meta = BADGE_META[variant];
  const baseClass = `inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors whitespace-nowrap ${meta.className}`;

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
