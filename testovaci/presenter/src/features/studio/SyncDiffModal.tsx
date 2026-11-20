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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <GitMerge className="w-5 h-5 text-brand-accent" />
            <div>
              <h2 className="text-base font-bold text-white">Nedestruktivní synchronizace ze snímků</h2>
              <p className="text-xs text-slate-400">
                Nové: {diff.addedCount} · Aktualizované: {diff.updatedCount} · Konflikty: {diff.conflictCount} · Vlastní zachované: {diff.preservedOrphanCount}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Zavřít dialog synchronizace"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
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
                className="p-3 rounded-xl border border-slate-800 bg-slate-950/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    {item.kind === 'added' && <PlusCircle className="w-4 h-4 text-emerald-400 shrink-0" />}
                    {item.kind === 'updated' && <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0" />}
                    {item.kind === 'conflict' && <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />}
                    {item.kind === 'preserved_orphan' && <ShieldCheck className="w-4 h-4 text-purple-400 shrink-0" />}
                    <span className="text-sm font-semibold text-white truncate">{item.title}</span>
                  </div>
                  <p className="text-[11px] text-slate-400">{KIND_LABELS[item.kind]}</p>
                </div>

                {canChoose ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setChoices((prev) => ({ ...prev, [item.key]: 'keep_existing' }))}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium border ${
                        action === 'keep_existing'
                          ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                          : 'bg-slate-900 border-slate-700 text-slate-400'
                      }`}
                    >
                      Ponechat stávající
                    </button>
                    <button
                      type="button"
                      onClick={() => setChoices((prev) => ({ ...prev, [item.key]: 'apply' }))}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium border ${
                        action === 'apply'
                          ? 'bg-brand-accent/20 border-brand-accent/50 text-brand-accent'
                          : 'bg-slate-900 border-slate-700 text-slate-400'
                      }`}
                    >
                      Převzít ze snímku
                    </button>
                  </div>
                ) : (
                  <span className="text-[11px] text-slate-500 shrink-0">
                    {action === 'apply' ? 'Přidá se' : 'Zachováno'}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        <div className="px-5 py-3 border-t border-slate-800 flex items-center justify-between gap-3 bg-slate-950/60">
          <span className="text-xs text-slate-400">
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
