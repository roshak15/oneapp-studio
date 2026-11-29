import React, { useState } from 'react';
import { GitMerge, CheckCircle2, AlertTriangle, PlusCircle, ShieldCheck, X } from 'lucide-react';
import type { MaterialSyncDiff, SectionSyncItem } from './MaterialSyncEngine';

interface SyncDiffModalProps {
  diff: MaterialSyncDiff;
  onConfirm: (choices: Record<string, 'apply' | 'keep_existing'>) => void;
  onCancel: () => void;
}

const KIND_LABELS: Record<SectionSyncItem['kind'], string> = {
  added: 'Nová kapitola ze snímku',
  updated: 'Aktualizace ze snímku',
  conflict: 'Konflikt (upraveno učitelem i ve snímku)',
  unchanged: 'Beze změn',
  preserved_orphan: 'Vlastní kapitola učitele (zachována)',
};

export const SyncDiffModal: React.FC<SyncDiffModalProps> = ({ diff, onConfirm, onCancel }) => {
  const [choices, setChoices] = useState<Record<string, 'apply' | 'keep_existing'>>(() => {
    const init: Record<string, 'apply' | 'keep_existing'> = {};
    for (const item of diff.items) {
      init[item.key] = item.defaultAction;
    }
    return init;
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Synchronizace výpisků ze snímků"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-[var(--shadow-lg)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <GitMerge className="w-5 h-5 text-[var(--primary)]" />
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">Nedestruktivní synchronizace ze snímků</h2>
              <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                Nové: {diff.addedCount} · Aktualizované: {diff.updatedCount} · Konflikty: {diff.conflictCount} · Vlastní zachované: {diff.preservedOrphanCount}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Zavřít dialog synchronizace"
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {diff.items.map((item) => {
            const action = choices[item.key] ?? item.defaultAction;
            const canChoose = item.kind === 'conflict' || item.kind === 'updated';

            return (
              <div
                key={item.key}
                className="p-3 rounded-lg border border-[var(--border-default)] bg-[var(--bg-inset)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    {item.kind === 'added' && <PlusCircle className="w-4 h-4 text-[var(--success)] shrink-0" />}
                    {item.kind === 'updated' && <CheckCircle2 className="w-4 h-4 text-[var(--primary)] shrink-0" />}
                    {item.kind === 'conflict' && <AlertTriangle className="w-4 h-4 text-[var(--warning)] shrink-0" />}
                    {item.kind === 'preserved_orphan' && <ShieldCheck className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />}
                    <span className="text-sm font-semibold text-[var(--text-primary)] truncate">{item.title}</span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">{KIND_LABELS[item.kind]}</p>
                </div>

                {canChoose ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setChoices((prev) => ({ ...prev, [item.key]: 'keep_existing' }))}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                        action === 'keep_existing'
                          ? 'bg-[var(--success-highlight)] border-[var(--success)]/45 text-[var(--success)]'
                          : 'bg-[var(--bg-surface)] border-[var(--border-default)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]'
                      }`}
                    >
                      Ponechat stávající
                    </button>
                    <button
                      type="button"
                      onClick={() => setChoices((prev) => ({ ...prev, [item.key]: 'apply' }))}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                        action === 'apply'
                          ? 'bg-[var(--primary-highlight)] border-[var(--primary)]/50 text-[var(--primary)]'
                          : 'bg-[var(--bg-surface)] border-[var(--border-default)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]'
                      }`}
                    >
                      Převzít ze snímku
                    </button>
                  </div>
                ) : (
                  <span className="text-xs text-[var(--text-muted)] shrink-0">
                    {action === 'apply' ? 'Přidá se' : 'Zachováno'}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        <div className="px-5 py-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-3 bg-[var(--bg-surface-2)]">
          <span className="text-xs text-[var(--text-secondary)]">
            Banka úloh a testové otázky zůstanou nedotčené.
          </span>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onCancel} className="btn-secondary px-3 py-1.5 text-xs">
              Zrušit
            </button>
            <button
              type="button"
              onClick={() => onConfirm(choices)}
              className="btn-primary px-4 py-1.5 text-xs font-semibold"
            >
              Použít vybranou synchronizaci
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
