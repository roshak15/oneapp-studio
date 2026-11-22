import { isOnline } from '../../core/utils/browserEnv';
import type { CurriculumPlan } from '../../core/types/curriculum';
import type { SyncOutboxItem } from '../../core/types/workspace';
import {
  getStorageClient,
  type StorageClient,
} from '../storage/idbClient';
import { withWorkspaceStorageLock } from '../storage/workspaceLock';
import {
  createFirestoreSyncTransport,
  type RemoteSyncTransport,
} from './firestoreAdapter';
import { markWorkspaceConflictUnlocked } from './mergeEngine';

export interface SyncAuthContextProvider {
  isAuthenticatedTeacher: () => boolean;
  getUser: () => { uid: string; email: string } | null;
  isOnline?: () => boolean;
}

export interface OutboxDrainCallbacks {
  onCountChanged?: (count: number) => void;
  onSynced?: (syncedAt: string) => void;
  onConflict?: (workspaceId: string) => void;
  onError?: (error: string | null) => void;
  onWorkspaceUpdated?: (workspaceId: string) => void;
}

const MAX_RETRIES = 5;

export function computeRetryBackoffMs(retryCount: number): number {
  const safeCount = Math.max(1, retryCount);
  return Math.min(60_000, 1000 * 2 ** (safeCount - 1));
}

export class SyncOutboxProcessor {
  private isDraining = false;
  private scheduleTimer: ReturnType<typeof setTimeout> | null = null;
  private storageProvider: () => Promise<StorageClient>;
  private transport: RemoteSyncTransport;
  private authProvider: SyncAuthContextProvider;
  private callbacks: OutboxDrainCallbacks;

  constructor(
    storageProvider: () => Promise<StorageClient>,
    transport: RemoteSyncTransport,
    authProvider: SyncAuthContextProvider,
    callbacks: OutboxDrainCallbacks = {}
  ) {
    this.storageProvider = storageProvider;
    this.transport = transport;
    this.authProvider = authProvider;
    this.callbacks = callbacks;
  }

  setCallbacks(callbacks: OutboxDrainCallbacks): void {
    this.callbacks = callbacks;
  }

  scheduleDrain(delayMs = 300): void {
    if (this.scheduleTimer) {
      clearTimeout(this.scheduleTimer);
    }
    this.scheduleTimer = setTimeout(() => {
      this.scheduleTimer = null;
      void this.drainOutbox();
    }, delayMs);
  }

  clearScheduledDrain(): void {
    if (this.scheduleTimer) {
      clearTimeout(this.scheduleTimer);
      this.scheduleTimer = null;
    }
  }

  async drainOutbox(options?: { ignoreBackoff?: boolean }): Promise<{
    processed: number;
    conflicts: number;
    failed: number;
  }> {
    if (this.isDraining) {
      return { processed: 0, conflicts: 0, failed: 0 };
    }

    const onlineCheck = this.authProvider.isOnline || isOnline;
    if (!onlineCheck() || !this.authProvider.isAuthenticatedTeacher()) {
      return { processed: 0, conflicts: 0, failed: 0 };
    }

    const user = this.authProvider.getUser();
    if (!user) {
      return { processed: 0, conflicts: 0, failed: 0 };
    }

    this.clearScheduledDrain();
    this.isDraining = true;
    let processed = 0;
    let conflicts = 0;
    let failed = 0;
    let needsFollowUpDrain = false;

    try {
      const storage = await this.storageProvider();
      const items = await storage.listOutbox();
      const nowMs = Date.now();

      for (const item of items) {
        if (item.retryCount >= MAX_RETRIES && !options?.ignoreBackoff) {
          continue;
        }
        if (
          !options?.ignoreBackoff &&
          item.nextRetryAt &&
          Date.parse(item.nextRetryAt) > nowMs
        ) {
          continue;
        }

        try {
          if (item.entityType === 'plan' && item.operation === 'UPSERT') {
            if (this.transport.pushPlan) {
              const payload = item.payload as { plan?: CurriculumPlan } | CurriculumPlan;
              const plan =
                payload && typeof payload === 'object' && 'plan' in payload && payload.plan
                  ? payload.plan
                  : (payload as CurriculumPlan);
              if (plan && plan.id) {
                await this.transport.pushPlan(plan, {
                  uid: user.uid,
                  email: user.email,
                });
              }
            }
            await storage.removeOutbox(item.id);
            processed += 1;
            continue;
          }

          if (item.entityType === 'workspace' && item.operation === 'DELETE') {
            const payload = (item.payload || {}) as { deletedAt?: string };
            const deletedAt = payload.deletedAt || item.createdAt;
            await this.transport.softDeleteRemoteWorkspace(
              item.entityId,
              user.uid,
              user.email,
              deletedAt
            );
            await withWorkspaceStorageLock(item.entityId, async () => {
              await storage.removeOutbox(item.id);
            });
            processed += 1;
            continue;
          }

          if (item.entityType === 'workspace' && item.operation === 'UPSERT') {
            const bundle = await withWorkspaceStorageLock(item.entityId, async () => {
              const loaded = await storage.loadWorkspaceBundle(item.entityId);
              if (!loaded) {
                await storage.removeOutbox(item.id);
                return null;
              }
              return loaded;
            });
            if (!bundle) {
              processed += 1;
              continue;
            }

            const pushedOutboxId = item.id;
            const pushedRevision = bundle.workspace.sync.localRevision;
            const payload = (item.payload || {}) as {
              expectedBaseRevision?: number;
              forceOverwrite?: boolean;
            };
            const expectedBaseRevision =
              payload.expectedBaseRevision ?? bundle.workspace.sync.baseRevision ?? 0;

            const result = await this.transport.pushWorkspaceBundle(bundle, {
              uid: user.uid,
              email: user.email,
              expectedBaseRevision,
              forceOverwrite: Boolean(payload.forceOverwrite),
            });

            if (result.status === 'conflict') {
              await withWorkspaceStorageLock(bundle.workspace.id, async () => {
                await markWorkspaceConflictUnlocked(
                  bundle.workspace.id,
                  result.remoteMeta,
                  result.remoteBundle,
                  storage
                );
                const latestOutbox = await storage.listOutbox();
                if (latestOutbox.some((entry) => entry.id === pushedOutboxId)) {
                  await storage.removeOutbox(pushedOutboxId);
                }
              });
              conflicts += 1;
              this.callbacks.onConflict?.(bundle.workspace.id);
              this.callbacks.onWorkspaceUpdated?.(bundle.workspace.id);
              continue;
            }

            const postPushOutcome = await withWorkspaceStorageLock(
              bundle.workspace.id,
              async () => {
                const latestBundle = await storage.loadWorkspaceBundle(bundle.workspace.id);
                const latestOutbox = await storage.listOutbox();
                const currentUpsertItem = latestOutbox.find(
                  (entry) =>
                    entry.entityType === 'workspace' &&
                    entry.entityId === item.entityId &&
                    entry.operation === 'UPSERT'
                );

                if (!latestBundle) {
                  if (currentUpsertItem?.id === pushedOutboxId) {
                    await storage.removeOutbox(pushedOutboxId);
                  }
                  return 'deleted' as const;
                }

                const mutatedInFlight =
                  latestBundle.workspace.sync.localRevision !== pushedRevision ||
                  (Boolean(currentUpsertItem) && currentUpsertItem!.id !== pushedOutboxId);

                if (mutatedInFlight) {
                  const rebasedLatestBundle = {
                    ...latestBundle,
                    workspace: {
                      ...latestBundle.workspace,
                      sync: {
                        ...latestBundle.workspace.sync,
                        ownerUid:
                          latestBundle.workspace.sync.ownerUid === 'guest'
                            ? user.uid
                            : latestBundle.workspace.sync.ownerUid,
                        baseRevision: result.serverRevision,
                        lastSyncedHash: result.contentHash,
                        lastSyncedAt: result.syncedAt,
                        syncStatus:
                          latestBundle.workspace.sync.syncStatus === 'conflict'
                            ? ('conflict' as const)
                            : ('local' as const),
                      },
                    },
                  };
                  await storage.saveWorkspaceBundle(rebasedLatestBundle);

                  if (currentUpsertItem) {
                    const prevPayload =
                      currentUpsertItem.payload && typeof currentUpsertItem.payload === 'object'
                        ? (currentUpsertItem.payload as Record<string, unknown>)
                        : {};
                    await storage.enqueueOutbox({
                      ...currentUpsertItem,
                      payload: {
                        ...prevPayload,
                        expectedBaseRevision: result.serverRevision,
                      },
                    });
                  }
                  if (!currentUpsertItem || currentUpsertItem.id !== pushedOutboxId) {
                    await storage.removeOutbox(pushedOutboxId);
                  }
                  return 'mutated' as const;
                }

                const syncedBundle = {
                  ...bundle,
                  workspace: {
                    ...bundle.workspace,
                    sync: {
                      ...bundle.workspace.sync,
                      ownerUid:
                        bundle.workspace.sync.ownerUid === 'guest'
                          ? user.uid
                          : bundle.workspace.sync.ownerUid,
                      baseRevision: result.serverRevision,
                      contentHash: result.contentHash,
                      lastSyncedHash: result.contentHash,
                      lastSyncedAt: result.syncedAt,
                      syncStatus: 'synced' as const,
                      conflictRemoteSnapshot: undefined,
                    },
                  },
                };
                await storage.saveWorkspaceBundle(syncedBundle);
                await storage.removeOutbox(pushedOutboxId);
                return 'synced' as const;
              }
            );

            processed += 1;
            if (postPushOutcome === 'deleted') {
              continue;
            }
            if (postPushOutcome === 'mutated') {
              needsFollowUpDrain = true;
              this.callbacks.onWorkspaceUpdated?.(bundle.workspace.id);
              continue;
            }
            this.callbacks.onSynced?.(result.syncedAt);
            this.callbacks.onError?.(null);
            this.callbacks.onWorkspaceUpdated?.(bundle.workspace.id);
            continue;
          }

          await storage.removeOutbox(item.id);
          processed += 1;
        } catch (err) {
          failed += 1;
          const errorMessage = err instanceof Error ? err.message : String(err);
          const handleRetryOrFollowUp = async () => {
            const currentOutbox = await storage.listOutbox();
            const stillPresent = currentOutbox.some((entry) => entry.id === item.id);
            if (stillPresent) {
              const nextRetryCount = item.retryCount + 1;
              const backoffMs = computeRetryBackoffMs(nextRetryCount);
              const updatedItem: SyncOutboxItem = {
                ...item,
                retryCount: nextRetryCount,
                lastError: errorMessage,
                nextRetryAt: new Date(Date.now() + backoffMs).toISOString(),
              };
              await storage.enqueueOutbox(updatedItem);
            } else if (
              currentOutbox.some(
                (entry) =>
                  entry.entityType === item.entityType &&
                  entry.entityId === item.entityId &&
                  entry.operation === 'UPSERT'
              )
            ) {
              needsFollowUpDrain = true;
            }
          };

          if (item.entityType === 'workspace') {
            await withWorkspaceStorageLock(item.entityId, handleRetryOrFollowUp);
          } else {
            await handleRetryOrFollowUp();
          }
          this.callbacks.onError?.(errorMessage);
        }
      }

      const remaining = await storage.listOutbox();
      this.callbacks.onCountChanged?.(remaining.length);
      return { processed, conflicts, failed };
    } finally {
      this.isDraining = false;
      if (needsFollowUpDrain) {
        this.scheduleDrain(50);
      }
    }
  }
}

let defaultProcessor: SyncOutboxProcessor | null = null;

export function getSyncOutboxProcessor(
  authProvider?: SyncAuthContextProvider
): SyncOutboxProcessor {
  if (!defaultProcessor) {
    defaultProcessor = new SyncOutboxProcessor(
      getStorageClient,
      createFirestoreSyncTransport(),
      authProvider || {
        isAuthenticatedTeacher: () => false,
        getUser: () => null,
      }
    );
  }
  return defaultProcessor;
}
