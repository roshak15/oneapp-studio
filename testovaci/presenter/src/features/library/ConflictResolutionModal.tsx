import React, { useEffect, useState } from 'react';
import { AlertTriangle, Cloud, Copy, HardDrive, X } from 'lucide-react';
import type { WorkspaceBundle } from '../../core/types/workspace';
import { loadWorkspaceBundle } from '../../services/storage/idbClient';
import { resolveWorkspaceConflict } from '../../services/sync/mergeEngine';
import { useAuthSyncStore, getOutboxProcessorInstance } from '../../core/store/useAuthSyncStore';
import { useLibraryStore } from '../../core/store/useLibraryStore';
import { useWorkspaceStore } from '../../core/store/useWorkspaceStore';
import { useNotifications } from '../../shared/ui/notifications';

interface ConflictResolutionModalProps {
  workspaceId: string | null;
  onClose: () => void;
  onResolved?: (strategy: 'save_both' | 'keep_local' | 'use_remote') => void;
}

function formatIso(iso?: string): string {
  if (!iso) return 'Neznámý čas';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('cs-CZ', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function countBundleStats(bundle?: WorkspaceBundle | null): {
  slides: number;
  sections: number;
  questions: number;
} {
  if (!bundle) return { slides: 0, sections: 0, questions: 0 };
  return {
    slides: bundle.decks.reduce((sum, d) => sum + d.slides.length, 0),
    sections: bundle.document.sections.length,
    questions: bundle.quizBank?.questions.length ?? 0,
  };
}

export const ConflictResolutionModal: React.FC<ConflictResolutionModalProps> = ({
  workspaceId,
  onClose,
  onResolved,
}) => {
  const notifications = useNotifications();
  const user = useAuthSyncStore((s) => s.user);
  const refreshOutboxCount = useAuthSyncStore((s) => s.refreshOutboxCount);
  const setSyncStatus = useAuthSyncStore((s) => s.setSyncStatus);
  const loadLibrary = useLibraryStore((s) => s.loadLibrary);
  const refreshActiveWorkspaceFromStorage = useWorkspaceStore(
    (s) => s.refreshActiveWorkspaceFromStorage
  );

  const [loadedState, setLoadedState] = useState<{
    id: string;
    bundle: WorkspaceBundle | null;
  } | null>(null);
  const [isResolving, setIsResolving] = useState(false);

  const isLoading = Boolean(workspaceId && loadedState?.id !== workspaceId);
  const bundle = workspaceId && loadedState?.id === workspaceId ? loadedState.bundle : null;

  useEffect(() => {
    if (!workspaceId) return;
    let cancelled = false;
    void loadWorkspaceBundle(workspaceId).then((loaded) => {
      if (!cancelled) {
        setLoadedState({ id: workspaceId, bundle: loaded });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  if (!workspaceId) return null;

  const conflictSnapshot = bundle?.workspace.sync.conflictRemoteSnapshot;
  const remoteBundle = (conflictSnapshot?.payload as WorkspaceBundle | undefined) || null;
  const localStats = countBundleStats(bundle);
  const remoteStats = countBundleStats(remoteBundle);

  const handleResolve = async (
    strategy: 'save_both' | 'keep_local' | 'use_remote'
  ) => {
    setIsResolving(true);
    try {
      const uid = user?.uid || bundle?.workspace.sync.ownerUid || 'guest';
      const isActiveWorkspace =
        useWorkspaceStore.getState().activeWorkspaceId === workspaceId;
      if (isActiveWorkspace) {
        if (strategy === 'use_remote') {
          await useWorkspaceStore.getState().discardPendingSave();
        } else {
          await useWorkspaceStore.getState().flushPendingSave();
        }
      }
      await resolveWorkspaceConflict(workspaceId, strategy, uid);
      if (useWorkspaceStore.getState().activeWorkspaceId === workspaceId) {
        await refreshActiveWorkspaceFromStorage({ force: true });
      }
      await loadLibrary();
      await refreshOutboxCount();
      if (strategy === 'use_remote') {
        setSyncStatus('synced');
      } else if (strategy === 'save_both') {
        setSyncStatus(
          useWorkspaceStore.getState().activeWorkspaceId === workspaceId
            ? 'synced'
            : 'local'
        );
        getOutboxProcessorInstance().scheduleDrain();
      } else {
        setSyncStatus('local');
        getOutboxProcessorInstance().scheduleDrain();
      }
      notifications.success(
        strategy === 'save_both'
          ? 'Obě verze byly bezpečně uloženy jako samostatné kopie.'
          : strategy === 'keep_local'
            ? 'Ponechána lokální verze a zařazena k nahrání do cloudu.'
            : 'Použita aktuální verze z cloudu.'
      );
      onResolved?.(strategy);
      onClose();
    } catch (err) {
      notifications.error(
        `Vyřešení konfliktu selhalo: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setIsResolving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Řešení konfliktu verzí"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-2xl rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-xl overflow-hidden">
        <div className="px-6 py-4 bg-red-500/10 border-b border-red-500/25 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 text-red-700 dark:text-red-300 shrink-0" />
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Konflikt verzí lekce
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {bundle?.workspace.title || workspaceId}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zavřít"
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 text-xs">
          {isLoading ? (
            <div className="py-8 text-center text-[var(--text-secondary)]">
              Načítám porovnání verzí...
            </div>
          ) : !bundle || !conflictSnapshot ? (
            <div className="py-6 text-center text-[var(--text-secondary)]">
              Konflikt pro tuto lekci již není aktivní.
            </div>
          ) : (
            <>
              <p className="text-[var(--text-secondary)] leading-relaxed">
                Lekce byla mezitím upravena jak lokálně v tomto prohlížeči, tak v cloudu.
                Vaše lokální práce zůstala nedotčená — vyberte, jak chcete pokračovat:
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl border border-blue-500/30 bg-blue-500/5 space-y-2">
                  <div className="font-bold text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
                    <HardDrive className="w-4 h-4" /> Moje lokální verze
                  </div>
                  <div className="text-xs [font-variant-numeric:tabular-nums] text-[var(--text-secondary)] space-y-1">
                    <div>
                      Upraveno: <strong>{formatIso(bundle.workspace.sync.updatedAt)}</strong>
                    </div>
                    <div>
                      Lokální revize: <strong>#{bundle.workspace.sync.localRevision}</strong>
                    </div>
                    <div>
                      Obsah: <strong>{localStats.slides}</strong> snímků ·{' '}
                      <strong>{localStats.sections}</strong> kapitol ·{' '}
                      <strong>{localStats.questions}</strong> otázek
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 space-y-2">
                  <div className="font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                    <Cloud className="w-4 h-4" /> Verze z cloudu
                  </div>
                  <div className="text-xs [font-variant-numeric:tabular-nums] text-[var(--text-secondary)] space-y-1">
                    <div>
                      Upraveno: <strong>{formatIso(conflictSnapshot.updatedAt)}</strong>
                    </div>
                    <div>
                      Autor úpravy:{' '}
                      <strong>{conflictSnapshot.updatedByEmail || 'Školní účet'}</strong>
                    </div>
                    <div>
                      Serverová revize: <strong>#{conflictSnapshot.revision}</strong>
                    </div>
                    <div>
                      Obsah: <strong>{remoteStats.slides}</strong> snímků ·{' '}
                      <strong>{remoteStats.sections}</strong> kapitol ·{' '}
                      <strong>{remoteStats.questions}</strong> otázek
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-end gap-2.5 pt-2 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  disabled={isResolving}
                  onClick={() => void handleResolve('use_remote')}
                  className="btn-secondary px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  Použít verzi z cloudu
                </button>
                <button
                  type="button"
                  disabled={isResolving}
                  onClick={() => void handleResolve('keep_local')}
                  className="btn-secondary px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  Ponechat mou lokální verzi
                </button>
                <button
                  type="button"
                  disabled={isResolving}
                  onClick={() => void handleResolve('save_both')}
                  className="btn-primary px-4 py-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Uložit obě jako kopie
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
