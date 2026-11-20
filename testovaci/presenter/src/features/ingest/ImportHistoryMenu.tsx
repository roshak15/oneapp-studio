import React, { useEffect, useRef, useState } from 'react';
import { History, RotateCcw, Trash2, X } from 'lucide-react';
import {
  ImportHistoryEntry,
  formatHistorySize,
  formatHistoryTime,
  listImportHistory,
  removeImportHistoryEntry,
  clearImportHistory,
} from '../../services/storage/importHistory';

interface ImportHistoryMenuProps {
  /** Vrátí vybranou verzi zpět do hry — buď ji načte, nebo jen vloží do editoru. */
  onRestore: (entry: ImportHistoryEntry) => void;
  /** Text tlačítka pro obnovu, např. „Načíst znovu“ nebo „Vložit do editoru“. */
  restoreLabel?: string;
  compact?: boolean;
}

/**
 * Historie importů — posledních 8 vstupů s možností vrátit se k nim.
 * Vypadá stejně na úvodní obrazovce i v panelu JSON.
 */
export const ImportHistoryMenu: React.FC<ImportHistoryMenuProps> = ({
  onRestore,
  restoreLabel = 'Načíst znovu',
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<ImportHistoryEntry[]>([]);
  const wrapRef = useRef<HTMLDivElement>(null);

  const openMenu = () => {
    setEntries(listImportHistory());
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const count = listImportHistory().length;

  return (
    <div className="relative" ref={wrapRef}>
      <button
        onClick={() => (open ? setOpen(false) : openMenu())}
        className={`btn-ghost flex items-center gap-1.5 ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-sm'
        } font-semibold whitespace-nowrap`}
        title="Historie importů — vrácení k předchozí verzi"
      >
        <History className="w-3.5 h-3.5 flex-none" />
        Historie
        {count > 0 && (
          <span
            className="flex-none rounded-full px-1.5 text-[0.625rem] font-bold leading-[1.15rem]"
            style={{ background: 'var(--primary-highlight)', color: 'var(--primary)' }}
          >
            {count}
          </span>
        )}
      </button>

      {open && (
        <div
          className="absolute right-0 z-40 mt-2 w-[min(24rem,calc(100vw-2rem))] panel overflow-hidden animate-fade-in-up"
          style={{ boxShadow: 'var(--shadow-lg)', borderRadius: 'var(--radius-lg)' }}
        >
          <div
            className="flex items-center justify-between gap-2 px-3 py-2"
            style={{ borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-surface-2)' }}
          >
            <p className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
              Historie importů
            </p>
            <div className="flex items-center gap-1">
              {entries.length > 0 && (
                <button
                  onClick={() => {
                    clearImportHistory();
                    setEntries([]);
                  }}
                  className="btn-ghost px-2 py-1 text-[0.6875rem]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Vymazat vše
                </button>
              )}
              <button
                onClick={() => setOpen(false)}
                className="btn-ghost p-1"
                aria-label="Zavřít historii"
                style={{ color: 'var(--text-muted)' }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="max-h-80 overflow-y-auto">
            {entries.length === 0 ? (
              <p className="px-3 py-4 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Zatím nic. Každý úspěšný import JSONu nebo Markdownu se sem uloží, takže se pak dá
                vrátit zpátky.
              </p>
            ) : (
              entries.map((e, i) => (
                <div
                  key={e.id}
                  className="px-3 py-2.5 flex items-start gap-2"
                  style={{ borderTop: i === 0 ? 'none' : '1px solid var(--border-subtle)' }}
                >
                  <div className="min-w-0 flex-1">
                    <p
                      className="text-xs font-semibold break-words leading-snug"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {e.label}
                    </p>
                    <p
                      className="text-[0.6875rem] mt-0.5 break-words"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {formatHistoryTime(e.at)} · {e.kind === 'markdown' ? 'Markdown' : 'JSON'} ·{' '}
                      {formatHistorySize(e.size)} · {e.source}
                    </p>
                    {e.detail && (
                      <p
                        className="text-[0.6875rem] mt-0.5 break-words"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {e.detail}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-none items-center gap-1">
                    <button
                      onClick={() => {
                        onRestore(e);
                        setOpen(false);
                      }}
                      className="btn-secondary flex items-center gap-1 px-2 py-1 text-[0.6875rem] font-semibold whitespace-nowrap"
                      title={restoreLabel}
                    >
                      <RotateCcw className="w-3 h-3" />
                      {restoreLabel}
                    </button>
                    <button
                      onClick={() => setEntries(removeImportHistoryEntry(e.id))}
                      className="btn-ghost p-1"
                      aria-label="Smazat záznam"
                      style={{ color: 'var(--text-faint)' }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
