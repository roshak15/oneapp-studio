import type {
  ConflictRemoteSnapshot,
  SyncOutboxItem,
  WorkspaceBundle,
} from '../../core/types/workspace';
import { createUuid } from '../../core/utils/ids';
import type { TeacherUser } from '../auth/authService';
import {
  getStorageClient,
  type StorageClient,
} from '../storage/idbClient';
import { withWorkspaceStorageLock } from '../storage/workspaceLock';
import { computeBundleContentHash } from './bundleHash';
import {
  reconstructBundleWithLegacySnapshot,
  type RemoteSyncTransport,
  type RemoteWorkspaceRecord,
} from './firestoreAdapter';
import type { OneAppPortablePackage } from './portablePackage';

export { computeBundleContentHash };

export type ReconcileAction =
  | 'guest_adopt_and_enqueue'
  | 'unchanged_synced'
  | 'pulled_remote'
  | 'pulled_remote_delete'
  | 'pushed_local_enqueue'
  | 'conflict';

export interface ReconcileOutcome {
  workspaceId: string;
  action: ReconcileAction;
  bundle: WorkspaceBundle | null;
}

export interface ReconcileSummary {
  outcomes: ReconcileOutcome[];
  conflictsCount: number;
  enqueuedCount: number;
  pulledCount: number;
}

function cloneSafe<T>(val: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(val);
  }
  return JSON.parse(JSON.stringify(val)) as T;
}

function buildUpsertOutboxItem(bundle: WorkspaceBundle): SyncOutboxItem {
  const now = new Date().toISOString();
  return {
    id: createUuid(),
    entityType: 'workspace',
    entityId: bundle.workspace.id,
    workspaceId: bundle.workspace.id,
    operation: 'UPSERT',
    payload: {
      workspaceId: bundle.workspace.id,
      expectedBaseRevision: bundle.workspace.sync.baseRevision,
      contentHash: bundle.workspace.sync.contentHash,
    },
    createdAt: now,
    retryCount: 0,
  };
}

async function upsertOutbox(
  storage: StorageClient,
  item: SyncOutboxItem
): Promise<void> {
  if (typeof storage.upsertCoalescedOutboxItem === 'function') {
    await storage.upsertCoalescedOutboxItem(item);
    return;
  }
  await storage.enqueueOutbox(item);
}

async function removeWorkspaceUpsertOutbox(
  storage: StorageClient,
  workspaceId: string
): Promise<void> {
  const items = await storage.listOutbox();
  for (const item of items) {
    if (
      item.entityType === 'workspace' &&
      item.entityId === workspaceId &&
      item.operation === 'UPSERT'
    ) {
      await storage.removeOutbox(item.id);
    }
  }
}

function stampGuestWorkspaceOwner(
  bundle: WorkspaceBundle,
  uid: string,
  displayName?: string
): WorkspaceBundle {
  const next = cloneSafe(bundle);
  const hash = computeBundleContentHash(next);
  const now = new Date().toISOString();

  if (displayName?.trim()) {
    const cleanName = displayName.trim();
    const withoutPlaceholder = next.workspace.authors.filter(
      (a) => a.trim() !== '' && a.trim() !== 'Učitel'
    );
    if (!withoutPlaceholder.includes(cleanName)) {
      next.workspace.authors = [cleanName, ...withoutPlaceholder];
    } else {
      next.workspace.authors = withoutPlaceholder;
    }
    if (next.workspace.legacySnapshot) {
      if (
        !next.workspace.legacySnapshot.document.author ||
        next.workspace.legacySnapshot.document.author === 'Učitel'
      ) {
        next.workspace.legacySnapshot.document.author = cleanName;
      }
      if (
        !next.workspace.legacySnapshot.deck.author ||
        next.workspace.legacySnapshot.deck.author === 'Učitel'
      ) {
        next.workspace.legacySnapshot.deck.author = cleanName;
      }
    }
  }

  next.workspace.sync = {
    ...next.workspace.sync,
    ownerUid: uid,
    contentHash: hash,
    syncStatus: 'syncing',
    updatedAt: now,
  };
  next.document.sync = { ...next.document.sync, ownerUid: uid, syncStatus: 'syncing' };
  next.decks = next.decks.map((d) => ({
    ...d,
    sync: { ...d.sync, ownerUid: uid, syncStatus: 'syncing' },
  }));
  if (next.quizBank) {
    next.quizBank.sync = { ...next.quizBank.sync, ownerUid: uid, syncStatus: 'syncing' };
  }
  if (next.sourceMaterial) {
    next.sourceMaterial.sync = {
      ...next.sourceMaterial.sync,
      ownerUid: uid,
      syncStatus: 'syncing',
    };
  }
  return next;
}

export async function markWorkspaceConflictUnlocked(
  workspaceId: string,
  remoteMeta: {
    contentHash: string;
    serverRevision: number;
    updatedAt: string;
    updatedByEmail: string;
  },
  remoteBundle: WorkspaceBundle,
  storageOverride?: StorageClient
): Promise<WorkspaceBundle | null> {
  const storage = storageOverride || (await getStorageClient());
  const local = await storage.loadWorkspaceBundle(workspaceId);
  if (!local) return null;

  const snapshot: ConflictRemoteSnapshot = {
    contentHash: remoteMeta.contentHash,
    revision: remoteMeta.serverRevision,
    updatedAt: remoteMeta.updatedAt,
    updatedByEmail: remoteMeta.updatedByEmail,
    payload: cloneSafe(remoteBundle),
  };

  const next: WorkspaceBundle = {
    ...cloneSafe(local),
    workspace: {
      ...cloneSafe(local.workspace),
      sync: {
        ...local.workspace.sync,
        syncStatus: 'conflict',
        conflictRemoteSnapshot: snapshot,
      },
    },
  };

  await storage.saveWorkspaceBundle(next);
  return next;
}

export async function markWorkspaceConflict(
  workspaceId: string,
  remoteMeta: {
    contentHash: string;
    serverRevision: number;
    updatedAt: string;
    updatedByEmail: string;
  },
  remoteBundle: WorkspaceBundle,
  storageOverride?: StorageClient
): Promise<WorkspaceBundle | null> {
  return withWorkspaceStorageLock(workspaceId, () =>
    markWorkspaceConflictUnlocked(workspaceId, remoteMeta, remoteBundle, storageOverride)
  );
}

/**
 * 3-cestný protokol sloučení jedné lekce (Případy 1 a 2).
 */
export async function reconcileWorkspace(
  local: WorkspaceBundle | null,
  remote: RemoteWorkspaceRecord | null,
  context: { uid: string; email: string; displayName?: string },
  storageOverride?: StorageClient
): Promise<ReconcileOutcome> {
  const storage = storageOverride || (await getStorageClient());

  // Remote-only: stáhneme do IDB (pokud není smazáno)
  if (!local && remote) {
    if (remote.meta.deletedAt) {
      return {
        workspaceId: remote.meta.workspaceId,
        action: 'pulled_remote_delete',
        bundle: null,
      };
    }
    const pulled = reconstructBundleWithLegacySnapshot(cloneSafe(remote.bundle));
    pulled.workspace.sync = {
      ...pulled.workspace.sync,
      contentHash: remote.meta.contentHash,
      baseRevision: remote.meta.serverRevision,
      lastSyncedHash: remote.meta.contentHash,
      lastSyncedAt: remote.meta.updatedAt,
      syncStatus: 'synced',
      conflictRemoteSnapshot: undefined,
    };
    await storage.saveWorkspaceBundle(pulled);
    return {
      workspaceId: pulled.workspace.id,
      action: 'pulled_remote',
      bundle: pulled,
    };
  }

  if (!local) {
    return { workspaceId: '', action: 'unchanged_synced', bundle: null };
  }

  // Případ 1: Lokální koncept hosta ('guest') bez vzdálené kopie -> nikdy nemažeme IDB, přiřadíme uid a zařadíme UPSERT
  if (!remote) {
    if (local.workspace.sync.ownerUid === 'guest' || local.workspace.sync.baseRevision === 0) {
      const adopted = stampGuestWorkspaceOwner(
        local,
        context.uid,
        context.displayName
      );
      await storage.saveWorkspaceBundle(adopted);
      await upsertOutbox(storage, buildUpsertOutboxItem(adopted));
      return {
        workspaceId: adopted.workspace.id,
        action: 'guest_adopt_and_enqueue',
        bundle: adopted,
      };
    }

    // Lokálně editováno, již mělo ownerUid -> zařadit do outboxu pro push
    const localHash = computeBundleContentHash(local);
    if (localHash !== local.workspace.sync.lastSyncedHash) {
      const dirty = cloneSafe(local);
      dirty.workspace.sync.contentHash = localHash;
      dirty.workspace.sync.syncStatus = 'syncing';
      await storage.saveWorkspaceBundle(dirty);
      await upsertOutbox(storage, buildUpsertOutboxItem(dirty));
      return {
        workspaceId: dirty.workspace.id,
        action: 'pushed_local_enqueue',
        bundle: dirty,
      };
    }

    return {
      workspaceId: local.workspace.id,
      action: 'unchanged_synced',
      bundle: local,
    };
  }

  // Případ 2: Existuje lokální i vzdálená verze
  const localHash = computeBundleContentHash(local);
  const remoteHash = remote.meta.contentHash || computeBundleContentHash(remote.bundle);

  // 2a: Shodný hash -> beze změny / synchronizováno
  if (localHash === remoteHash && !remote.meta.deletedAt) {
    const synced = cloneSafe(local);
    synced.workspace.sync = {
      ...synced.workspace.sync,
      ownerUid: synced.workspace.sync.ownerUid === 'guest' ? context.uid : synced.workspace.sync.ownerUid,
      contentHash: localHash,
      baseRevision: remote.meta.serverRevision,
      lastSyncedHash: localHash,
      lastSyncedAt: remote.meta.updatedAt,
      syncStatus: 'synced',
      conflictRemoteSnapshot: undefined,
    };
    await storage.saveWorkspaceBundle(synced);
    await removeWorkspaceUpsertOutbox(storage, synced.workspace.id);
    return {
      workspaceId: synced.workspace.id,
      action: 'unchanged_synced',
      bundle: synced,
    };
  }

  const lastSyncedHash = local.workspace.sync.lastSyncedHash;
  const localChanged =
    local.workspace.sync.baseRevision === 0 ||
    (lastSyncedHash
      ? localHash !== lastSyncedHash
      : local.workspace.sync.syncStatus !== 'synced');

  const remoteChanged =
    remote.meta.deletedAt !== null ||
    (remote.meta.serverRevision > local.workspace.sync.baseRevision &&
      remoteHash !== (lastSyncedHash || ''));

  // 2b: Změna jen na serveru -> rychlé stažení do IDB
  if (!localChanged && remoteChanged) {
    if (remote.meta.deletedAt) {
      await storage.deleteWorkspace(local.workspace.id, {
        soft: true,
        enqueueOutbox: false,
      });
      await removeWorkspaceUpsertOutbox(storage, local.workspace.id);
      return {
        workspaceId: local.workspace.id,
        action: 'pulled_remote_delete',
        bundle: null,
      };
    }

    const pulled = reconstructBundleWithLegacySnapshot(cloneSafe(remote.bundle));
    pulled.workspace.sync = {
      ...pulled.workspace.sync,
      contentHash: remoteHash,
      baseRevision: remote.meta.serverRevision,
      lastSyncedHash: remoteHash,
      lastSyncedAt: remote.meta.updatedAt,
      syncStatus: 'synced',
      conflictRemoteSnapshot: undefined,
    };
    await storage.saveWorkspaceBundle(pulled);
    await removeWorkspaceUpsertOutbox(storage, pulled.workspace.id);
    return {
      workspaceId: pulled.workspace.id,
      action: 'pulled_remote',
      bundle: pulled,
    };
  }

  // 2c: Změna jen lokálně -> push revize + 1
  if (localChanged && !remoteChanged) {
    const dirty = cloneSafe(local);
    dirty.workspace.sync = {
      ...dirty.workspace.sync,
      ownerUid: dirty.workspace.sync.ownerUid === 'guest' ? context.uid : dirty.workspace.sync.ownerUid,
      contentHash: localHash,
      syncStatus: 'syncing',
    };
    await storage.saveWorkspaceBundle(dirty);
    await upsertOutbox(storage, buildUpsertOutboxItem(dirty));
    return {
      workspaceId: dirty.workspace.id,
      action: 'pushed_local_enqueue',
      bundle: dirty,
    };
  }

  // 2d: Souběžná změna na obou stranách -> nedestruktivní konflikt!
  const conflicted = await markWorkspaceConflict(
    local.workspace.id,
    {
      contentHash: remoteHash,
      serverRevision: remote.meta.serverRevision,
      updatedAt: remote.meta.updatedAt,
      updatedByEmail: remote.meta.updatedByEmail,
    },
    remote.bundle,
    storage
  );

  return {
    workspaceId: local.workspace.id,
    action: 'conflict',
    bundle: conflicted,
  };
}

/**
 * Případ 1 & 2 při přihlášení učitele (`guest -> authenticated`).
 */
export async function reconcileGuestWorkspace(
  uid: string,
  email: string,
  options?: {
    displayName?: string;
    storage?: StorageClient;
    transport?: RemoteSyncTransport;
  }
): Promise<ReconcileSummary> {
  const storage = options?.storage || (await getStorageClient());
  const transport = options?.transport;
  const remoteRecords = transport
    ? await transport.fetchUserAndSharedWorkspaces(uid)
    : [];

  const remoteById = new Map<string, RemoteWorkspaceRecord>();
  const remoteByDraftId = new Map<string, RemoteWorkspaceRecord>();
  for (const rec of remoteRecords) {
    remoteById.set(rec.meta.workspaceId, rec);
    if (rec.bundle.workspace.sync.localDraftId) {
      remoteByDraftId.set(rec.bundle.workspace.sync.localDraftId, rec);
    }
  }

  const localSummaries = await storage.listWorkspaces();
  const matchedRemoteIds = new Set<string>();
  const outcomes: ReconcileOutcome[] = [];

  for (const summary of localSummaries) {
    const localBundle = await storage.loadWorkspaceBundle(summary.id);
    if (!localBundle) continue;

    const remoteMatch =
      remoteById.get(localBundle.workspace.id) ||
      remoteByDraftId.get(localBundle.workspace.sync.localDraftId) ||
      null;

    if (remoteMatch) {
      matchedRemoteIds.add(remoteMatch.meta.workspaceId);
    }

    const outcome = await reconcileWorkspace(
      localBundle,
      remoteMatch,
      { uid, email, displayName: options?.displayName },
      storage
    );
    outcomes.push(outcome);
  }

  for (const rec of remoteRecords) {
    if (matchedRemoteIds.has(rec.meta.workspaceId)) continue;
    const outcome = await reconcileWorkspace(
      null,
      rec,
      { uid, email, displayName: options?.displayName },
      storage
    );
    outcomes.push(outcome);
  }

  return {
    outcomes,
    conflictsCount: outcomes.filter((o) => o.action === 'conflict').length,
    enqueuedCount: outcomes.filter(
      (o) =>
        o.action === 'guest_adopt_and_enqueue' ||
        o.action === 'pushed_local_enqueue'
    ).length,
    pulledCount: outcomes.filter(
      (o) => o.action === 'pulled_remote' || o.action === 'pulled_remote_delete'
    ).length,
  };
}

/**
 * Vyřešení konfliktu verzí (3 nedestruktivní volby).
 */
export async function resolveWorkspaceConflict(
  workspaceId: string,
  strategy: 'keep_local' | 'use_remote' | 'save_both',
  uid: string,
  storageOverride?: StorageClient
): Promise<WorkspaceBundle> {
  return withWorkspaceStorageLock(workspaceId, async () => {
    const storage = storageOverride || (await getStorageClient());
    const local = await storage.loadWorkspaceBundle(workspaceId);
    if (!local) {
      throw new Error(`Lekce „${workspaceId}“ nebyla nalezena.`);
    }
    const snapshot = local.workspace.sync.conflictRemoteSnapshot;
    if (!snapshot || !snapshot.payload) {
      throw new Error('Lekce nemá uložený konfliktní snímek z cloudu.');
    }

    const remoteBundle = reconstructBundleWithLegacySnapshot(
      cloneSafe(snapshot.payload as WorkspaceBundle)
    );
    const now = new Date().toISOString();

    if (strategy === 'keep_local') {
      const next = cloneSafe(local);
      const localHash = computeBundleContentHash(next);
      next.workspace.sync = {
        ...next.workspace.sync,
        ownerUid: next.workspace.sync.ownerUid === 'guest' ? uid : next.workspace.sync.ownerUid,
        baseRevision: snapshot.revision,
        localRevision: next.workspace.sync.localRevision + 1,
        contentHash: localHash,
        syncStatus: 'syncing',
        updatedAt: now,
        conflictRemoteSnapshot: undefined,
      };
      await storage.saveWorkspaceBundle(next);
      await upsertOutbox(storage, {
        id: createUuid(),
        entityType: 'workspace',
        entityId: workspaceId,
        workspaceId,
        operation: 'UPSERT',
        payload: {
          workspaceId,
          expectedBaseRevision: snapshot.revision,
          forceOverwrite: true,
          contentHash: localHash,
        },
        createdAt: now,
        retryCount: 0,
      });
      return next;
    }

    if (strategy === 'use_remote') {
      const remoteHash = snapshot.contentHash || computeBundleContentHash(remoteBundle);
      remoteBundle.workspace.id = workspaceId;
      remoteBundle.workspace.sync = {
        ...remoteBundle.workspace.sync,
        baseRevision: snapshot.revision,
        contentHash: remoteHash,
        lastSyncedHash: remoteHash,
        lastSyncedAt: snapshot.updatedAt,
        syncStatus: 'synced',
        conflictRemoteSnapshot: undefined,
      };
      await storage.saveWorkspaceBundle(remoteBundle);
      await removeWorkspaceUpsertOutbox(storage, workspaceId);
      return remoteBundle;
    }

    // 'save_both' (doporučená výchozí bezpečná volba):
    // 1. Lokální verzi naklonujeme pod nové UUID (zachová se beze ztráty)
    const newWorkspaceId = createUuid();
    const newDraftId = createUuid();
    const localCopy = cloneSafe(local);
    localCopy.workspace.id = newWorkspaceId;
    localCopy.workspace.title = `${local.workspace.title} (lokální kopie)`;
    localCopy.document.id = createUuid();
    localCopy.document.projectId = newWorkspaceId;
    localCopy.workspace.documentIds = [localCopy.document.id];
    localCopy.decks = localCopy.decks.map((d) => ({
      ...d,
      id: createUuid(),
      projectId: newWorkspaceId,
    }));
    localCopy.workspace.deckIds = localCopy.decks.map((d) => d.id);
    if (localCopy.sourceMaterial) {
      localCopy.sourceMaterial.id = createUuid();
      localCopy.sourceMaterial.projectId = newWorkspaceId;
      localCopy.workspace.sourceIds = [localCopy.sourceMaterial.id];
    }
    if (localCopy.quizBank) {
      localCopy.quizBank.id = createUuid();
      localCopy.quizBank.projectId = newWorkspaceId;
      localCopy.workspace.quizBankId = localCopy.quizBank.id;
    }
    if (localCopy.workspace.legacySnapshot) {
      localCopy.workspace.legacySnapshot.document.id = localCopy.document.id;
      localCopy.workspace.legacySnapshot.document.title = localCopy.workspace.title;
      localCopy.workspace.legacySnapshot.deck.title = localCopy.workspace.title;
    }
    const copyHash = computeBundleContentHash(localCopy);
    localCopy.workspace.sync = {
      ...localCopy.workspace.sync,
      localDraftId: newDraftId,
      ownerUid: uid,
      baseRevision: 0,
      localRevision: 1,
      contentHash: copyHash,
      lastSyncedHash: undefined,
      lastSyncedAt: undefined,
      syncStatus: 'local',
      updatedAt: now,
      conflictRemoteSnapshot: undefined,
    };
    await storage.saveWorkspaceBundle(localCopy);
    await upsertOutbox(storage, buildUpsertOutboxItem(localCopy));

    // 2. Původní workspaceId převezme cloudovou verzi jako 'synced'
    const remoteHash = snapshot.contentHash || computeBundleContentHash(remoteBundle);
    remoteBundle.workspace.id = workspaceId;
    remoteBundle.workspace.sync = {
      ...remoteBundle.workspace.sync,
      baseRevision: snapshot.revision,
      contentHash: remoteHash,
      lastSyncedHash: remoteHash,
      lastSyncedAt: snapshot.updatedAt,
      syncStatus: 'synced',
      conflictRemoteSnapshot: undefined,
    };
    await storage.saveWorkspaceBundle(remoteBundle);
    await removeWorkspaceUpsertOutbox(storage, workspaceId);

    return localCopy;
  });
}

/**
 * Případ 3 — Import přenositelného balíčku `.oneapp.json` (např. z embedded prohlížeče do Chrome).
 * Zachovává `id` a `localDraftId`, takže nevznikají duplicity a projde Případem 1/2.
 */
export async function importPortablePackage(
  pkg: OneAppPortablePackage,
  options?: {
    currentUser?: TeacherUser | null;
    storage?: StorageClient;
  }
): Promise<{
  importedWorkspaceIds: string[];
  outcomes: ReconcileOutcome[];
  conflictsCount: number;
}> {
  const storage = options?.storage || (await getStorageClient());
  const currentUser = options?.currentUser || null;

  if (pkg.plans && pkg.plans.length > 0) {
    const existingPlans = await storage.listPlans();
    const existingPlanIds = new Set(existingPlans.map((p) => p.id));
    for (const plan of pkg.plans) {
      if (!existingPlanIds.has(plan.id)) {
        await storage.savePlan(plan);
      }
    }
  }

  const localSummaries = await storage.listWorkspaces();
  const existingById = new Map<string, WorkspaceBundle>();
  const existingByDraftId = new Map<string, WorkspaceBundle>();

  for (const s of localSummaries) {
    const b = await storage.loadWorkspaceBundle(s.id);
    if (!b) continue;
    existingById.set(b.workspace.id, b);
    if (b.workspace.sync.localDraftId) {
      existingByDraftId.set(b.workspace.sync.localDraftId, b);
    }
  }

  const importedWorkspaceIds: string[] = [];
  const outcomes: ReconcileOutcome[] = [];

  for (const rawBundle of pkg.workspaces) {
    const incoming = reconstructBundleWithLegacySnapshot(cloneSafe(rawBundle));
    const incomingHash = computeBundleContentHash(incoming);
    incoming.workspace.sync.contentHash = incomingHash;

    const existing =
      existingById.get(incoming.workspace.id) ||
      existingByDraftId.get(incoming.workspace.sync.localDraftId) ||
      null;

    if (!existing) {
      if (currentUser) {
        const adopted = stampGuestWorkspaceOwner(
          incoming,
          currentUser.uid,
          currentUser.displayName
        );
        adopted.workspace.sync.importedSourceHash = incomingHash;
        adopted.workspace.sync.importedResultHash = computeBundleContentHash(adopted);
        await storage.saveWorkspaceBundle(adopted);
        await upsertOutbox(storage, buildUpsertOutboxItem(adopted));
        importedWorkspaceIds.push(adopted.workspace.id);
        outcomes.push({
          workspaceId: adopted.workspace.id,
          action: 'guest_adopt_and_enqueue',
          bundle: adopted,
        });
      } else {
        incoming.workspace.sync.ownerUid = incoming.workspace.sync.ownerUid || 'guest';
        incoming.workspace.sync.syncStatus = 'local';
        incoming.workspace.sync.importedSourceHash = incomingHash;
        incoming.workspace.sync.importedResultHash = computeBundleContentHash(incoming);
        await storage.saveWorkspaceBundle(incoming);
        importedWorkspaceIds.push(incoming.workspace.id);
        outcomes.push({
          workspaceId: incoming.workspace.id,
          action: 'unchanged_synced',
          bundle: incoming,
        });
      }
      continue;
    }

    const existingHash = computeBundleContentHash(existing);
    const unchangedReimport =
      existing.workspace.sync.importedSourceHash === incomingHash &&
      existing.workspace.sync.importedResultHash === existingHash;
    if (existingHash === incomingHash || unchangedReimport) {
      importedWorkspaceIds.push(existing.workspace.id);
      outcomes.push({
        workspaceId: existing.workspace.id,
        action: 'unchanged_synced',
        bundle: existing,
      });
      continue;
    }

    // Porovnání pomocí reconcileWorkspace (incoming se chová jako přenesená verze)
    const matchesLastSynced = Boolean(
      existing.workspace.sync.lastSyncedHash &&
        existingHash === existing.workspace.sync.lastSyncedHash
    );
    const matchesLastImported = Boolean(
      existing.workspace.sync.importedResultHash &&
        existingHash === existing.workspace.sync.importedResultHash
    );
    const existingChanged =
      matchesLastSynced || matchesLastImported
        ? false
        : existing.workspace.sync.lastSyncedHash
          ? true
          : existingHash !== incomingHash &&
            (existing.workspace.sync.localRevision > 1 ||
              existing.workspace.sync.syncStatus !== 'synced');

    if (!existingChanged && incoming.workspace.sync.localRevision >= existing.workspace.sync.localRevision) {
      const targetWorkspaceId = existing.workspace.id;
      const merged = cloneSafe(incoming);
      merged.workspace.id = targetWorkspaceId;
      merged.document = {
        ...merged.document,
        projectId: targetWorkspaceId,
      };
      merged.decks = merged.decks.map((deck) => ({
        ...deck,
        projectId: targetWorkspaceId,
      }));
      if (merged.sourceMaterial) {
        merged.sourceMaterial = {
          ...merged.sourceMaterial,
          projectId: targetWorkspaceId,
        };
      }
      if (merged.quizBank) {
        merged.quizBank = {
          ...merged.quizBank,
          projectId: targetWorkspaceId,
        };
      }
      merged.workspace.documentIds = [merged.document.id];
      merged.workspace.deckIds = merged.decks.map((d) => d.id);
      if (merged.sourceMaterial) {
        merged.workspace.sourceIds = [merged.sourceMaterial.id];
      }
      if (merged.quizBank) {
        merged.workspace.quizBankId = merged.quizBank.id;
      }
      const mergedHash = computeBundleContentHash(merged);
      merged.workspace.sync = {
        ...merged.workspace.sync,
        localDraftId: existing.workspace.sync.localDraftId || merged.workspace.sync.localDraftId,
        ownerUid: currentUser?.uid || existing.workspace.sync.ownerUid || 'guest',
        baseRevision: existing.workspace.sync.baseRevision,
        lastSyncedHash: existing.workspace.sync.lastSyncedHash,
        lastSyncedAt: existing.workspace.sync.lastSyncedAt,
        contentHash: mergedHash,
        importedSourceHash: incomingHash,
        importedResultHash: mergedHash,
        syncStatus: currentUser ? 'syncing' : 'local',
      };
      await storage.saveWorkspaceBundle(merged);
      if (currentUser) {
        await upsertOutbox(storage, buildUpsertOutboxItem(merged));
      }
      importedWorkspaceIds.push(merged.workspace.id);
      outcomes.push({
        workspaceId: merged.workspace.id,
        action: 'pulled_remote',
        bundle: merged,
      });
    } else {
      const conflicted = await markWorkspaceConflict(
        existing.workspace.id,
        {
          contentHash: incomingHash,
          serverRevision: Math.max(
            existing.workspace.sync.baseRevision + 1,
            incoming.workspace.sync.localRevision
          ),
          updatedAt: incoming.workspace.sync.updatedAt,
          updatedByEmail: 'Přenos (.oneapp.json)',
        },
        incoming,
        storage
      );
      importedWorkspaceIds.push(existing.workspace.id);
      outcomes.push({
        workspaceId: existing.workspace.id,
        action: 'conflict',
        bundle: conflicted,
      });
    }
  }

  return {
    importedWorkspaceIds,
    outcomes,
    conflictsCount: outcomes.filter((o) => o.action === 'conflict').length,
  };
}
