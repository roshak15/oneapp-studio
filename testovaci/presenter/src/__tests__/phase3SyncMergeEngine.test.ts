import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act, createElement } from 'react';
import {
  createInMemoryStorageDriver,
  resetStorageClientForTests,
  setStorageDriverForTests,
  type StorageClient,
} from '../services/storage/idbClient';
import { useLibraryStore } from '../core/store/useLibraryStore';
import { useWorkspaceStore } from '../core/store/useWorkspaceStore';
import { getOutboxProcessorInstance, useAuthSyncStore } from '../core/store/useAuthSyncStore';
import { useCurriculumStore } from '../core/store/useCurriculumStore';
import { useSettingsStore } from '../core/store/useSettingsStore';
import { ConflictResolutionModal } from '../features/library/ConflictResolutionModal';
import { CurriculumMatrixView } from '../features/curriculum/CurriculumMatrixView';
import { NotificationProvider } from '../shared/ui/notifications';
import { renderClientToHtml } from './testDomHelper';
import { computeCurriculumDiff } from '../features/curriculum/curriculumDiff';
import {
  computeBundleContentHash,
  importPortablePackage,
  markWorkspaceConflict,
  reconcileGuestWorkspace,
  reconcileWorkspace,
  resolveWorkspaceConflict,
} from '../services/sync/mergeEngine';
import { SyncOutboxProcessor } from '../services/sync/syncOutboxProcessor';
import {
  createFirestoreSyncTransport,
  type PushWorkspaceResult,
  type RemoteSyncTransport,
  type RemoteWorkspaceRecord,
} from '../services/sync/firestoreAdapter';
import type { WorkspaceBundle } from '../core/types/workspace';
import { exportWorkspaceToPortablePackage } from '../services/sync/portablePackage';

const mockFsStore = vi.hoisted(() => new Map<string, Record<string, unknown>>());

vi.mock('firebase/firestore', async () => {
  const actual = await vi.importActual<typeof import('firebase/firestore')>('firebase/firestore');
  const makeDocRef = (...parts: string[]) => ({ path: parts.join('/'), id: parts[parts.length - 1] });
  return {
    ...actual,
    collection: (_db: unknown, ...parts: string[]) => ({ path: parts.join('/'), isCollection: true }),
    doc: (_db: unknown, ...parts: string[]) => makeDocRef(...parts),
    query: (colRef: { path: string }) => ({ path: colRef.path }),
    where: () => ({}),
    getDoc: async (ref: { path: string; id: string }) => {
      const data = mockFsStore.get(ref.path);
      return { id: ref.id, exists: () => Boolean(data), data: () => data };
    },
    getDocs: async (q: { path: string }) => {
      const prefix = `${q.path}/`;
      const docs = Array.from(mockFsStore.entries())
        .filter(([k]) => k.startsWith(prefix) && !k.slice(prefix.length).includes('/'))
        .map(([k, v]) => ({ id: k.slice(prefix.length), exists: () => true, data: () => v }));
      return { docs, empty: docs.length === 0 };
    },
    setDoc: async (ref: { path: string }, data: Record<string, unknown>) => {
      mockFsStore.set(ref.path, structuredClone(data));
    },
    runTransaction: async (_db: unknown, fn: (tx: unknown) => Promise<void>) => {
      const tx = {
        get: async (ref: { path: string; id: string }) => {
          const data = mockFsStore.get(ref.path);
          return { id: ref.id, exists: () => Boolean(data), data: () => data };
        },
        set: (ref: { path: string }, data: Record<string, unknown>) => {
          mockFsStore.set(ref.path, structuredClone(data));
        },
        delete: (ref: { path: string }) => {
          mockFsStore.delete(ref.path);
        },
      };
      await fn(tx);
    },
  };
});

function createMockTransport(
  initialRemotes: RemoteWorkspaceRecord[] = []
): RemoteSyncTransport & { remotes: Map<string, RemoteWorkspaceRecord>; pushCalls: number } {
  const remotes = new Map<string, RemoteWorkspaceRecord>();
  for (const r of initialRemotes) remotes.set(r.meta.workspaceId, r);

  const transport = {
    remotes,
    pushCalls: 0,
    async pushWorkspaceBundle(
      bundle: WorkspaceBundle,
      opts: {
        uid: string;
        email: string;
        expectedBaseRevision: number | null;
        forceOverwrite?: boolean;
      }
    ): Promise<PushWorkspaceResult> {
      transport.pushCalls += 1;
      const existing = remotes.get(bundle.workspace.id);
      const hash = computeBundleContentHash(bundle);
      const now = new Date().toISOString();

      if (existing && !opts.forceOverwrite) {
        const expected = opts.expectedBaseRevision ?? 0;
        if (expected === 0 || existing.meta.serverRevision !== expected) {
          return {
            status: 'conflict',
            remoteMeta: existing.meta,
            remoteBundle: existing.bundle,
          };
        }
      }

      const nextRev = (existing?.meta.serverRevision ?? 0) + 1;
      const record: RemoteWorkspaceRecord = {
        meta: {
          workspaceId: bundle.workspace.id,
          serverRevision: nextRev,
          contentHash: hash,
          ownerUid: opts.uid,
          visibility: bundle.workspace.sync.visibility,
          updatedAt: now,
          updatedByEmail: opts.email,
          deletedAt: null,
        },
        bundle: structuredClone({
          ...bundle,
          workspace: {
            ...bundle.workspace,
            sync: {
              ...bundle.workspace.sync,
              ownerUid: opts.uid,
              baseRevision: nextRev,
              contentHash: hash,
              lastSyncedHash: hash,
              lastSyncedAt: now,
              syncStatus: 'synced',
            },
          },
        }),
      };
      remotes.set(bundle.workspace.id, record);
      return {
        status: 'ok',
        serverRevision: nextRev,
        syncedAt: now,
        contentHash: hash,
      };
    },
    async fetchUserAndSharedWorkspaces(): Promise<RemoteWorkspaceRecord[]> {
      return Array.from(remotes.values());
    },
    async softDeleteRemoteWorkspace(
      workspaceId: string,
      _uid: string,
      email: string,
      deletedAt: string
    ): Promise<void> {
      const existing = remotes.get(workspaceId);
      if (existing) {
        existing.meta.deletedAt = deletedAt;
        existing.meta.updatedByEmail = email;
        existing.meta.serverRevision += 1;
      }
    },
  };
  return transport;
}

async function waitFor<T>(
  predicate: () => T | undefined | null | false,
  description: string,
  timeoutMs = 3_000
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  while (true) {
    const value = predicate();
    if (value) return value;
    if (Date.now() >= deadline) {
      throw new Error(`Timed out waiting for: ${description}`);
    }
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
  }
}

describe('Phase 3 Track A — 3-Way mergeEngine & SyncOutboxProcessor', () => {
  let driver: StorageClient;

  beforeEach(() => {
    getOutboxProcessorInstance().clearScheduledDrain();
    useSettingsStore.getState().resetSettingsForTests();
    useWorkspaceStore.getState().resetForTests();
    useLibraryStore.getState().resetForTests();
    useCurriculumStore.getState().resetForTests();
    useAuthSyncStore.setState({
      authStatus: 'guest',
      user: null,
      isTeacherVerified: false,
      syncStatus: 'local',
      syncBadge: 'local_draft',
      isOnline: true,
      pendingOutboxCount: 0,
    });
    driver = createInMemoryStorageDriver();
    setStorageDriverForTests(driver);
  });

  afterEach(() => {
    getOutboxProcessorInstance().clearScheduledDrain();
    vi.restoreAllMocks();
    resetStorageClientForTests();
  });

  it('Case 1 (guest -> uid): preserves guest workspace on login, stamps ownerUid, drains outbox, and updates IDB to synced', async () => {
    const guestBundle = await useLibraryStore
      .getState()
      .createEmptyLesson({ title: 'Bash hosta' });
    expect(guestBundle.workspace.sync.ownerUid).toBe('guest');
    expect(guestBundle.workspace.sync.baseRevision).toBe(0);

    const transport = createMockTransport();
    const summary = await reconcileGuestWorkspace('uid-hanel', 'filip.hanel@skolakrizik.cz', {
      displayName: 'Mgr. Filip Hanel',
      storage: driver,
      transport,
    });

    expect(summary.enqueuedCount).toBe(1);
    expect(summary.conflictsCount).toBe(0);

    const processor = new SyncOutboxProcessor(() => Promise.resolve(driver), transport, {
      isAuthenticatedTeacher: () => true,
      getUser: () => ({ uid: 'uid-hanel', email: 'filip.hanel@skolakrizik.cz' }),
      isOnline: () => true,
    });
    const drain = await processor.drainOutbox({ ignoreBackoff: true });
    expect(drain.processed).toBe(1);
    expect(drain.conflicts).toBe(0);

    const afterSync = await driver.loadWorkspaceBundle(guestBundle.workspace.id);
    expect(afterSync?.workspace.sync.ownerUid).toBe('uid-hanel');
    expect(afterSync?.workspace.sync.baseRevision).toBe(1);
    expect(afterSync?.workspace.sync.syncStatus).toBe('synced');
    expect(afterSync?.workspace.sync.lastSyncedHash).toBe(
      computeBundleContentHash(afterSync!)
    );
    expect(afterSync?.workspace.authors).toContain('Mgr. Filip Hanel');
    expect(await driver.listOutbox()).toHaveLength(0);
  });

  it('Case 2a-2d: identical hash, remote-only pull, local-only push, and concurrent conflict with 3 resolution strategies', async () => {
    const initial = await useLibraryStore.getState().createEmptyLesson({ title: 'Sítě VLAN' });
    const transport = createMockTransport();

    // Seed initial cloud rev 1
    await transport.pushWorkspaceBundle(initial, {
      uid: 'uid-ryba',
      email: 'adam.ryba@skolakrizik.cz',
      expectedBaseRevision: 0,
    });
    const remoteRev1 = transport.remotes.get(initial.workspace.id)!;

    // 2a: Identical hash -> synced
    const res2a = await reconcileWorkspace(
      initial,
      remoteRev1,
      { uid: 'uid-ryba', email: 'adam.ryba@skolakrizik.cz' },
      driver
    );
    expect(res2a.action).toBe('unchanged_synced');
    expect(res2a.bundle?.workspace.sync.baseRevision).toBe(1);

    // 2b: Remote-only bump (rev 2) -> pulls remote into IDB
    const remoteRev2Bundle = structuredClone(res2a.bundle!);
    remoteRev2Bundle.workspace.title = 'Sítě VLAN (cloud rev 2)';
    await transport.pushWorkspaceBundle(remoteRev2Bundle, {
      uid: 'uid-ryba',
      email: 'adam.ryba@skolakrizik.cz',
      expectedBaseRevision: 1,
    });
    const res2b = await reconcileWorkspace(
      res2a.bundle!,
      transport.remotes.get(initial.workspace.id)!,
      { uid: 'uid-ryba', email: 'adam.ryba@skolakrizik.cz' },
      driver
    );
    expect(res2b.action).toBe('pulled_remote');
    expect(res2b.bundle?.workspace.title).toBe('Sítě VLAN (cloud rev 2)');
    expect(res2b.bundle?.workspace.sync.baseRevision).toBe(2);

    // 2c: Local-only edit -> enqueues push rev 3
    const localEdited = structuredClone(res2b.bundle!);
    localEdited.workspace.title = 'Sítě VLAN (lokální edit)';
    localEdited.workspace.sync.localRevision += 1;
    localEdited.workspace.sync.syncStatus = 'local';
    await driver.saveWorkspaceBundle(localEdited);

    const res2c = await reconcileWorkspace(
      localEdited,
      transport.remotes.get(initial.workspace.id)!,
      { uid: 'uid-ryba', email: 'adam.ryba@skolakrizik.cz' },
      driver
    );
    expect(res2c.action).toBe('pushed_local_enqueue');

    // 2d: Concurrent divergence (both local and remote edited since rev 2) -> non-destructive conflict!
    const remoteRev3Bundle = structuredClone(res2b.bundle!);
    remoteRev3Bundle.workspace.title = 'Sítě VLAN (souběžný cloud rev 3)';
    await transport.pushWorkspaceBundle(remoteRev3Bundle, {
      uid: 'uid-suchy',
      email: 'zbynek.suchy@skolakrizik.cz',
      expectedBaseRevision: 2,
    });

    const res2d = await reconcileWorkspace(
      localEdited,
      transport.remotes.get(initial.workspace.id)!,
      { uid: 'uid-ryba', email: 'adam.ryba@skolakrizik.cz' },
      driver
    );
    expect(res2d.action).toBe('conflict');
    expect(res2d.bundle?.workspace.sync.syncStatus).toBe('conflict');
    expect(res2d.bundle?.workspace.title).toBe('Sítě VLAN (lokální edit)');
    expect(res2d.bundle?.workspace.sync.conflictRemoteSnapshot?.revision).toBe(3);

    // Test all 3 resolution strategies:
    // Strategy 1: save_both -> creates new UUID copy of local + applies remote to original
    const savedCopy = await resolveWorkspaceConflict(
      initial.workspace.id,
      'save_both',
      'uid-ryba',
      driver
    );
    expect(savedCopy.workspace.id).not.toBe(initial.workspace.id);
    expect(savedCopy.workspace.title).toBe('Sítě VLAN (lokální edit) (lokální kopie)');
    const originalNowRemote = await driver.loadWorkspaceBundle(initial.workspace.id);
    expect(originalNowRemote?.workspace.title).toBe('Sítě VLAN (souběžný cloud rev 3)');
    expect(originalNowRemote?.workspace.sync.syncStatus).toBe('synced');

    // Strategy 2: keep_local -> enqueues forceOverwrite UPSERT
    await reconcileWorkspace(
      localEdited,
      transport.remotes.get(initial.workspace.id)!,
      { uid: 'uid-ryba', email: 'adam.ryba@skolakrizik.cz' },
      driver
    );
    const keptLocal = await resolveWorkspaceConflict(
      initial.workspace.id,
      'keep_local',
      'uid-ryba',
      driver
    );
    expect(keptLocal.workspace.sync.baseRevision).toBe(3);
    expect(keptLocal.workspace.sync.conflictRemoteSnapshot).toBeUndefined();

    // Strategy 3: use_remote -> replaces local with cloud snapshot cleanly
    await reconcileWorkspace(
      localEdited,
      transport.remotes.get(initial.workspace.id)!,
      { uid: 'uid-ryba', email: 'adam.ryba@skolakrizik.cz' },
      driver
    );
    const usedRemote = await resolveWorkspaceConflict(
      initial.workspace.id,
      'use_remote',
      'uid-ryba',
      driver
    );
    expect(usedRemote.workspace.title).toBe('Sítě VLAN (souběžný cloud rev 3)');
    expect(usedRemote.workspace.sync.syncStatus).toBe('synced');
  });

  it('SyncOutboxProcessor coalesces rapid edits, handles offline -> online drain, exponential backoff, and DELETE tombstones', async () => {
    useAuthSyncStore.setState({
      authStatus: 'authenticated',
      isTeacherVerified: true,
      user: {
        uid: 'uid-hanel',
        email: 'filip.hanel@skolakrizik.cz',
        displayName: 'Mgr. Filip Hanel',
        emailVerified: true,
        role: 'admin',
      },
      isOnline: false,
    });

    const created = await useLibraryStore.getState().createEmptyLesson({ title: 'Coalesce Outbox' });
    await useWorkspaceStore.getState().openWorkspace(created.workspace.id);

    // Multiple edits flushed rapidly coalesce to 1 outbox item
    useWorkspaceStore.getState().updateDeck((d) => ({ ...d, title: 'Edit 1' }));
    await useWorkspaceStore.getState().flushPendingSave();
    useWorkspaceStore.getState().updateDeck((d) => ({ ...d, title: 'Edit 2' }));
    await useWorkspaceStore.getState().flushPendingSave();

    const outboxBefore = await driver.listOutbox();
    expect(outboxBefore).toHaveLength(1);

    // Simulate transient error -> backoff sets retryCount=1, nextRetryAt
    let shouldFail = true;
    const baseTransport = createMockTransport();
    const flakyTransport: RemoteSyncTransport = {
      ...baseTransport,
      async pushWorkspaceBundle(b, o) {
        if (shouldFail) throw new Error('Network down');
        return baseTransport.pushWorkspaceBundle(b, o);
      },
    };

    const processor = new SyncOutboxProcessor(() => Promise.resolve(driver), flakyTransport, {
      isAuthenticatedTeacher: () => true,
      getUser: () => ({ uid: 'uid-hanel', email: 'filip.hanel@skolakrizik.cz' }),
      isOnline: () => true,
    });

    const failedRun = await processor.drainOutbox({ ignoreBackoff: true });
    expect(failedRun.failed).toBe(1);
    const afterFailOutbox = await driver.listOutbox();
    expect(afterFailOutbox[0].retryCount).toBe(1);
    expect(afterFailOutbox[0].lastError).toBe('Network down');
    expect(afterFailOutbox[0].nextRetryAt).toBeDefined();

    // Recover network -> drain succeeds
    shouldFail = false;
    const okRun = await processor.drainOutbox({ ignoreBackoff: true });
    expect(okRun.processed).toBe(1);
    expect(await driver.listOutbox()).toHaveLength(0);

    // DELETE tombstone
    await useLibraryStore.getState().deleteLesson(created.workspace.id);
    const delOutbox = await driver.listOutbox();
    expect(delOutbox).toHaveLength(1);
    expect(delOutbox[0].operation).toBe('DELETE');

    const delRun = await processor.drainOutbox({ ignoreBackoff: true });
    expect(delRun.processed).toBe(1);
    expect(baseTransport.remotes.get(created.workspace.id)?.meta.deletedAt).not.toBeNull();
  });

  it('Case 3: .oneapp.json import detects divergent local edits as non-destructive conflict', async () => {
    const original = await useLibraryStore.getState().createEmptyLesson({ title: 'Verze A' });
    const pkg = await exportWorkspaceToPortablePackage(original.workspace.id, driver);

    // Edit local workspace after export
    const modified = (await driver.loadWorkspaceBundle(original.workspace.id))!;
    modified.workspace.title = 'Verze B (lokální úprava)';
    modified.workspace.sync.lastSyncedHash = original.workspace.sync.contentHash;
    modified.workspace.sync.localRevision += 1;
    await driver.saveWorkspaceBundle(modified);

    // Modify incoming package title
    pkg.workspaces[0].workspace.title = 'Verze C (přenesená)';
    const res = await importPortablePackage(pkg, { storage: driver });
    expect(res.conflictsCount).toBe(1);
    const afterImport = await driver.loadWorkspaceBundle(original.workspace.id);
    expect(afterImport?.workspace.sync.syncStatus).toBe('conflict');
    expect(afterImport?.workspace.title).toBe('Verze B (lokální úprava)');
  });

  it('P1.1: preserves conflictRemoteSnapshot on edits while syncStatus === conflict and skips automatic UPSERT enqueue', async () => {
    const created = await useLibraryStore.getState().createEmptyLesson({ title: 'Konfliktní lekce' });
    useAuthSyncStore.setState({
      authStatus: 'authenticated',
      isTeacherVerified: true,
      user: {
        uid: 'uid-ryba',
        email: 'adam.ryba@skolakrizik.cz',
        displayName: 'Bc. Adam Ryba',
        emailVerified: true,
        role: 'teacher',
      },
    });
    const remoteBundle = structuredClone(created);
    remoteBundle.workspace.title = 'Vzdálená verze';
    await markWorkspaceConflict(
      created.workspace.id,
      {
        contentHash: 'remote-hash-123',
        serverRevision: 2,
        updatedAt: '2026-11-21T08:00:00Z',
        updatedByEmail: 'adam.ryba@skolakrizik.cz',
      },
      remoteBundle,
      driver
    );

    await useWorkspaceStore.getState().openWorkspace(created.workspace.id);
    useWorkspaceStore.getState().updateDeck((d) => ({ ...d, title: 'Lokální úprava při konfliktu' }));
    await useWorkspaceStore.getState().flushPendingSave();

    const afterEdit = await driver.loadWorkspaceBundle(created.workspace.id);
    expect(afterEdit?.workspace.sync.syncStatus).toBe('conflict');
    expect(afterEdit?.workspace.sync.conflictRemoteSnapshot).toBeDefined();
    expect(afterEdit?.workspace.sync.conflictRemoteSnapshot?.contentHash).toBe('remote-hash-123');
    expect(await driver.listOutbox()).toHaveLength(0);

    await useLibraryStore.getState().renameLesson(created.workspace.id, 'Konfliktní lekce (přejmenovaná)');
    const afterRename = await driver.loadWorkspaceBundle(created.workspace.id);
    expect(afterRename?.workspace.title).toBe('Konfliktní lekce (přejmenovaná)');
    expect(afterRename?.workspace.sync.syncStatus).toBe('conflict');
    expect(await driver.listOutbox()).toHaveLength(0);
  });

  it('P2.1: outbox coalescing during in-flight drain never overwrites newer IDB edits or drops newer outbox item', async () => {
    useAuthSyncStore.setState({
      authStatus: 'authenticated',
      isTeacherVerified: true,
      user: {
        uid: 'uid-ryba',
        email: 'adam.ryba@skolakrizik.cz',
        displayName: 'Bc. Adam Ryba',
        emailVerified: true,
        role: 'teacher',
      },
      isOnline: true,
    });

    const created = await useLibraryStore.getState().createEmptyLesson({ title: 'Title V1' });
    await useWorkspaceStore.getState().openWorkspace(created.workspace.id);
    useWorkspaceStore.getState().updateDeck((d) => ({ ...d, title: 'Title V1' }));
    await useWorkspaceStore.getState().flushPendingSave();

    const outboxV1 = await driver.listOutbox();
    expect(outboxV1).toHaveLength(1);
    const firstOutboxId = outboxV1[0].id;

    const baseTransport = createMockTransport();
    let releaseV1Push!: () => void;
    let firstPushStarted!: () => void;
    const v1StartedPromise = new Promise<void>((res) => {
      firstPushStarted = res;
    });
    const v1Gate = new Promise<void>((res) => {
      releaseV1Push = res;
    });

    let pushCount = 0;
    const controlledTransport: RemoteSyncTransport = {
      ...baseTransport,
      async pushWorkspaceBundle(b, o) {
        pushCount += 1;
        if (pushCount === 1) {
          firstPushStarted();
          await v1Gate;
        }
        return baseTransport.pushWorkspaceBundle(b, o);
      },
    };

    const processor = new SyncOutboxProcessor(() => Promise.resolve(driver), controlledTransport, {
      isAuthenticatedTeacher: () => true,
      getUser: () => ({ uid: 'uid-ryba', email: 'adam.ryba@skolakrizik.cz' }),
      isOnline: () => true,
    });

    const drainV1Promise = processor.drainOutbox({ ignoreBackoff: true });
    await v1StartedPromise;

    // Mutate workspace to Title V2 while V1 push is in-flight
    useWorkspaceStore.getState().updateDeck((d) => ({ ...d, title: 'Title V2' }));
    useWorkspaceStore.setState((s) => ({
      workspace: s.workspace ? { ...s.workspace, title: 'Title V2' } : null,
      isDirty: true,
    }));
    await useWorkspaceStore.getState().flushPendingSave();

    const outboxV2 = await driver.listOutbox();
    expect(outboxV2).toHaveLength(1);
    expect(outboxV2[0].id).not.toBe(firstOutboxId);

    // Release V1 push
    releaseV1Push();
    await drainV1Promise;
    processor.clearScheduledDrain();

    // Newer local V2 edit and V2 outbox item MUST survive!
    const afterV1 = await driver.loadWorkspaceBundle(created.workspace.id);
    expect(afterV1?.workspace.title).toBe('Title V2');
    expect(afterV1?.workspace.sync.baseRevision).toBe(1);
    const remainingOutbox = await driver.listOutbox();
    expect(remainingOutbox).toHaveLength(1);
    expect(remainingOutbox[0].id).toBe(outboxV2[0].id);

    // Second drain pushes V2 cleanly on top of rev 1 -> rev 2 without false conflict
    const drainV2 = await processor.drainOutbox({ ignoreBackoff: true });
    expect(drainV2.processed).toBe(1);
    expect(drainV2.conflicts).toBe(0);
    expect(await driver.listOutbox()).toHaveLength(0);
    const afterV2 = await driver.loadWorkspaceBundle(created.workspace.id);
    expect(afterV2?.workspace.title).toBe('Title V2');
    expect(afterV2?.workspace.sync.baseRevision).toBe(2);
    expect(baseTransport.remotes.get(created.workspace.id)?.bundle.workspace.title).toBe('Title V2');
  });

  it('P2.1-fail: transient push error during in-flight edit does not resurrect superseded UPSERT outbox item', async () => {
    useAuthSyncStore.setState({
      authStatus: 'authenticated',
      isTeacherVerified: true,
      user: {
        uid: 'uid-ryba',
        email: 'adam.ryba@skolakrizik.cz',
        displayName: 'Bc. Adam Ryba',
        emailVerified: true,
        role: 'teacher',
      },
      isOnline: true,
    });

    const created = await useLibraryStore.getState().createEmptyLesson({ title: 'Title V1' });
    await useWorkspaceStore.getState().openWorkspace(created.workspace.id);
    useWorkspaceStore.getState().updateDeck((d) => ({ ...d, title: 'Title V1' }));
    await useWorkspaceStore.getState().flushPendingSave();

    const outboxV1 = await driver.listOutbox();
    expect(outboxV1).toHaveLength(1);
    const firstOutboxId = outboxV1[0].id;

    const baseTransport = createMockTransport();
    let rejectV1Push!: (err: Error) => void;
    let firstPushStarted!: () => void;
    const v1StartedPromise = new Promise<void>((res) => {
      firstPushStarted = res;
    });
    const v1Gate = new Promise<PushWorkspaceResult>((_res, rej) => {
      rejectV1Push = rej;
    });

    let pushCount = 0;
    const controlledTransport: RemoteSyncTransport = {
      ...baseTransport,
      async pushWorkspaceBundle(b, o) {
        pushCount += 1;
        if (pushCount === 1) {
          firstPushStarted();
          return v1Gate;
        }
        return baseTransport.pushWorkspaceBundle(b, o);
      },
    };

    const processor = new SyncOutboxProcessor(() => Promise.resolve(driver), controlledTransport, {
      isAuthenticatedTeacher: () => true,
      getUser: () => ({ uid: 'uid-ryba', email: 'adam.ryba@skolakrizik.cz' }),
      isOnline: () => true,
    });

    const drainV1Promise = processor.drainOutbox({ ignoreBackoff: true });
    await v1StartedPromise;

    // Mutate workspace V1 -> V2 while V1 push is pending
    useWorkspaceStore.getState().updateDeck((d) => ({ ...d, title: 'Title V2' }));
    useWorkspaceStore.setState((s) => ({
      workspace: s.workspace ? { ...s.workspace, title: 'Title V2' } : null,
      isDirty: true,
    }));
    await useWorkspaceStore.getState().flushPendingSave();

    const outboxV2 = await driver.listOutbox();
    expect(outboxV2).toHaveLength(1);
    const secondOutboxId = outboxV2[0].id;
    expect(secondOutboxId).not.toBe(firstOutboxId);

    // Reject V1 push with transient network error
    rejectV1Push(new Error('Transient network timeout'));
    const failedDrain = await drainV1Promise;
    processor.clearScheduledDrain();
    expect(failedDrain.failed).toBe(1);

    // Superseded firstOutboxId MUST NOT be resurrected in outbox!
    const remainingOutbox = await driver.listOutbox();
    expect(remainingOutbox).toHaveLength(1);
    expect(remainingOutbox[0].id).toBe(secondOutboxId);
    expect(remainingOutbox[0].retryCount).toBe(0);

    // Recovery drain succeeds cleanly without false conflict
    const recoveryDrain = await processor.drainOutbox({ ignoreBackoff: true });
    expect(recoveryDrain).toEqual({ processed: 1, conflicts: 0, failed: 0 });
    expect(await driver.listOutbox()).toHaveLength(0);
    const afterRecovery = await driver.loadWorkspaceBundle(created.workspace.id);
    expect(afterRecovery?.workspace.title).toBe('Title V2');
    expect(afterRecovery?.workspace.sync.baseRevision).toBe(1);
    expect(baseTransport.remotes.get(created.workspace.id)?.bundle.workspace.title).toBe('Title V2');
  });

  it('P1.5: firestoreAdapter prunes stale deck docs on 3->1 shrink and filters readRemoteBundleFromSubcollections by workspace.deckIds', async () => {
    mockFsStore.clear();
    const transport = createFirestoreSyncTransport(() => ({}) as never);
    const created = await useLibraryStore.getState().createEmptyLesson({ title: 'Multi-deck' });
    const wsId = created.workspace.id;

    const threeDeckBundle: WorkspaceBundle = {
      ...created,
      workspace: {
        ...created.workspace,
        deckIds: ['dk-1', 'dk-2', 'dk-3'],
      },
      decks: [1, 2, 3].map((part) => ({
        ...created.decks[0],
        id: `dk-${part}`,
        projectId: wsId,
        title: `Part ${part}`,
        lessonPartIndex: part,
        lessonPartTotal: 3,
      })),
    };

    const r1 = await transport.pushWorkspaceBundle(threeDeckBundle, {
      uid: 'uid-1',
      email: 'adam.ryba@skolakrizik.cz',
      expectedBaseRevision: 0,
    });
    expect(r1.status).toBe('ok');
    expect(mockFsStore.has(`workspaces/${wsId}/decks/dk-2`)).toBe(true);
    expect(mockFsStore.has(`workspaces/${wsId}/decks/dk-3`)).toBe(true);

    // Shrink 3 -> 1 deck and push rev 2
    const oneDeckBundle: WorkspaceBundle = {
      ...threeDeckBundle,
      workspace: {
        ...threeDeckBundle.workspace,
        deckIds: ['dk-1'],
      },
      decks: [threeDeckBundle.decks[0]],
    };
    const r2 = await transport.pushWorkspaceBundle(oneDeckBundle, {
      uid: 'uid-1',
      email: 'adam.ryba@skolakrizik.cz',
      expectedBaseRevision: 1,
    });
    expect(r2.status).toBe('ok');
    expect(mockFsStore.has(`workspaces/${wsId}/decks/dk-1`)).toBe(true);
    expect(mockFsStore.has(`workspaces/${wsId}/decks/dk-2`)).toBe(false);
    expect(mockFsStore.has(`workspaces/${wsId}/decks/dk-3`)).toBe(false);

    // Also verify read filtering if an orphaned deck doc exists in Firestore
    mockFsStore.set(`workspaces/${wsId}/decks/dk-orphan`, {
      ...threeDeckBundle.decks[1],
      id: 'dk-orphan',
    });
    const fetched = await transport.fetchUserAndSharedWorkspaces('uid-1');
    expect(fetched).toHaveLength(1);
    expect(fetched[0].bundle.decks.map((d) => d.id)).toEqual(['dk-1']);
  });

  it('P3.2 & P3.3: Case 3 .oneapp.json remaps child projectIds on localDraftId match and raises conflict for divergent unsynced guest drafts', async () => {
    // P3.2: Cross-device localDraftId match with different workspace.id
    const baseA = await useLibraryStore.getState().createEmptyLesson({ title: 'Cross-device' });
    const sharedDraftId = 'shared-draft-xyz';
    const bundleB: WorkspaceBundle = structuredClone({
      ...baseA,
      workspace: {
        ...baseA.workspace,
        id: 'ws-device-B',
        sync: {
          ...baseA.workspace.sync,
          localDraftId: sharedDraftId,
          syncStatus: 'synced' as const,
          localRevision: 1,
        },
      },
      document: { ...baseA.document, projectId: 'ws-device-B' },
      decks: baseA.decks.map((d) => ({ ...d, projectId: 'ws-device-B' })),
    });
    await driver.saveWorkspaceBundle(bundleB);

    const incomingFromA: WorkspaceBundle = structuredClone({
      ...baseA,
      workspace: {
        ...baseA.workspace,
        id: 'ws-device-A',
        title: 'Updated on A',
        deckIds: ['dk-a1', 'dk-a2'],
        sync: {
          ...baseA.workspace.sync,
          localDraftId: sharedDraftId,
          localRevision: 2,
        },
      },
      document: { ...baseA.document, id: 'doc-a', projectId: 'ws-device-A', title: 'Updated on A' },
      decks: [1, 2].map((part) => ({
        ...baseA.decks[0],
        id: `dk-a${part}`,
        projectId: 'ws-device-A',
        lessonPartIndex: part,
        lessonPartTotal: 2,
      })),
      sourceMaterial: {
        id: 'src-a',
        projectId: 'ws-device-A',
        originType: 'markdown',
        fileName: 'a.md',
        rawText: '# A',
        citations: [],
        sync: baseA.workspace.sync,
      },
      quizBank: {
        id: 'qb-a',
        projectId: 'ws-device-A',
        title: 'Quiz A',
        settings: {
          shuffleQuestions: false,
          shuffleOptions: false,
          antiCheatMode: 'warn_threshold',
          maxBlurWarnings: 3,
          passingScorePercent: 60,
        },
        questions: [],
        sync: baseA.workspace.sync,
      },
    });
    const pkgA = {
      format: 'oneapp-krz-package' as const,
      schemaVersion: 1 as const,
      exportedAt: '2026-11-21T08:00:00Z',
      exportedFromDeviceId: 'device-A',
      workspaces: [incomingFromA],
    };

    const res32 = await importPortablePackage(pkgA, { storage: driver });
    expect(res32.conflictsCount).toBe(0);
    const loadedB = await driver.loadWorkspaceBundle('ws-device-B');
    expect(loadedB?.decks).toHaveLength(2);
    expect(loadedB?.document.projectId).toBe('ws-device-B');
    expect(loadedB?.decks.every((d) => d.projectId === 'ws-device-B')).toBe(true);
    expect(loadedB?.sourceMaterial?.projectId).toBe('ws-device-B');
    expect(loadedB?.quizBank?.projectId).toBe('ws-device-B');
    expect(loadedB?.workspace.sync.importedSourceHash).toBeDefined();
    expect(loadedB?.workspace.sync.importedResultHash).toBe(
      computeBundleContentHash(loadedB!)
    );

    // P3.2-reimport: Re-importing exact same unchanged pkgA is idempotent (no false conflict)
    const res32Reimport = await importPortablePackage(pkgA, { storage: driver });
    expect(res32Reimport.conflictsCount).toBe(0);
    expect(res32Reimport.outcomes).toHaveLength(1);
    expect(res32Reimport.outcomes[0]?.action).toBe('unchanged_synced');
    expect(res32Reimport.outcomes[0]?.workspaceId).toBe('ws-device-B');

    // P3.3: Unsynced guest workspace (no lastSyncedHash) with divergent .oneapp.json triggers conflict
    const guestEdited = await useLibraryStore.getState().createEmptyLesson({ title: 'Host na B' });
    guestEdited.workspace.sync.localRevision = 3;
    guestEdited.workspace.sync.lastSyncedHash = undefined;
    await driver.saveWorkspaceBundle(guestEdited);

    const pkgGuestA = await exportWorkspaceToPortablePackage(guestEdited.workspace.id, driver);
    pkgGuestA.workspaces[0].workspace.title = 'Host z A';
    pkgGuestA.workspaces[0].workspace.sync.localRevision = 3;

    const res33 = await importPortablePackage(pkgGuestA, { storage: driver });
    expect(res33.conflictsCount).toBe(1);
    const afterGuestConflict = await driver.loadWorkspaceBundle(guestEdited.workspace.id);
    expect(afterGuestConflict?.workspace.sync.syncStatus).toBe('conflict');
    expect(afterGuestConflict?.workspace.title).toBe('Host na B');
  });

  it('P2.2 & P1.6: deleteWorkspace cancels prior UPSERT outbox items, and renameLesson/duplicateLesson preserve 3 decks and sourceMaterial', async () => {
    const base = await useLibraryStore.getState().createEmptyLesson({ title: '3-Deck Lekce' });
    const wsId = base.workspace.id;
    const threeDeckBundle: WorkspaceBundle = {
      ...base,
      workspace: {
        ...base.workspace,
        deckIds: ['d1', 'd2', 'd3'],
        sourceIds: ['src-1'],
        sync: { ...base.workspace.sync, baseRevision: 1 },
      },
      decks: [1, 2, 3].map((part) => ({
        ...base.decks[0],
        id: `d${part}`,
        projectId: wsId,
        title: `Part ${part}`,
        lessonPartIndex: part,
        lessonPartTotal: 3,
      })),
      sourceMaterial: {
        id: 'src-1',
        projectId: wsId,
        originType: 'markdown',
        fileName: 'bash_zdroj.md',
        rawText: '# Bash',
        citations: [],
        sync: base.workspace.sync,
      },
    };
    await driver.saveWorkspaceBundle(threeDeckBundle);

    // P1.6: renameLesson preserves 3 decks and sourceMaterial
    const renamed = await useLibraryStore.getState().renameLesson(wsId, '3-Deck Přejmenovaná');
    expect(renamed?.decks).toHaveLength(3);
    expect(renamed?.sourceMaterial?.fileName).toBe('bash_zdroj.md');

    // P1.6: duplicateLesson preserves 3 decks and sourceMaterial with fresh projectId
    const duplicated = await useLibraryStore.getState().duplicateLesson(wsId);
    expect(duplicated).not.toBeNull();
    expect(duplicated?.workspace.id).not.toBe(wsId);
    expect(duplicated?.decks).toHaveLength(3);
    expect(duplicated?.decks.every((d) => d.projectId === duplicated?.workspace.id)).toBe(true);
    expect(duplicated?.sourceMaterial?.projectId).toBe(duplicated?.workspace.id);

    // P2.2: deleteWorkspace cancels prior UPSERT outbox entry
    await driver.upsertCoalescedOutboxItem?.({
      id: 'up-1',
      entityType: 'workspace',
      entityId: wsId,
      workspaceId: wsId,
      operation: 'UPSERT',
      payload: { workspaceId: wsId },
      createdAt: '2026-11-21T08:00:00Z',
      retryCount: 0,
    });
    expect((await driver.listOutbox()).some((i) => i.entityId === wsId && i.operation === 'UPSERT')).toBe(
      true
    );

    await driver.deleteWorkspace(wsId, { soft: true, enqueueOutbox: true });
    const outboxAfterDel = (await driver.listOutbox()).filter((i) => i.entityId === wsId);
    expect(outboxAfterDel).toHaveLength(1);
    expect(outboxAfterDel[0].operation).toBe('DELETE');
  });

  it('Probe 5a: editing while drainOutbox() resolves V1 (baseRevision 0 -> 1) does not regress baseRevision or cause false self-conflict', async () => {
    mockFsStore.clear();
    useAuthSyncStore.setState({
      authStatus: 'authenticated',
      isTeacherVerified: true,
      user: {
        uid: 'uid-ryba',
        email: 'adam.ryba@skolakrizik.cz',
        displayName: 'Bc. Adam Ryba',
        emailVerified: true,
        role: 'teacher',
      },
      isOnline: true,
    });

    const created = await useLibraryStore.getState().createEmptyLesson({ title: 'Probe 5 V0' });
    await useWorkspaceStore.getState().openWorkspace(created.workspace.id);
    useWorkspaceStore.getState().updateDeck((d) => ({ ...d, title: 'Probe 5 V1' }));
    await useWorkspaceStore.getState().flushPendingSave();

    const baseTransport = createFirestoreSyncTransport(() => ({}) as never);
    let releaseV1Push!: () => void;
    let firstPushStarted!: () => void;
    const v1StartedPromise = new Promise<void>((res) => {
      firstPushStarted = res;
    });
    const v1Gate = new Promise<void>((res) => {
      releaseV1Push = res;
    });

    let pushCount = 0;
    const controlledTransport: RemoteSyncTransport = {
      ...baseTransport,
      async pushWorkspaceBundle(b, o) {
        pushCount += 1;
        if (pushCount === 1) {
          firstPushStarted();
          await v1Gate;
        }
        return baseTransport.pushWorkspaceBundle(b, o);
      },
    };

    let refreshPromise: Promise<void> = Promise.resolve();
    const processor = new SyncOutboxProcessor(
      () => Promise.resolve(driver),
      controlledTransport,
      {
        isAuthenticatedTeacher: () => true,
        getUser: () => ({ uid: 'uid-ryba', email: 'adam.ryba@skolakrizik.cz' }),
        isOnline: () => true,
      },
      {
        onWorkspaceUpdated: () => {
          refreshPromise = useWorkspaceStore.getState().refreshActiveWorkspaceFromStorage();
        },
      }
    );

    const drain1Promise = processor.drainOutbox({ ignoreBackoff: true });
    await v1StartedPromise;

    // Teacher edits V2 while V1 push is in-flight (leaves isDirty === true)
    useWorkspaceStore.getState().updateDeck((d) => ({ ...d, title: 'Probe 5 V2' }));
    expect(useWorkspaceStore.getState().isDirty).toBe(true);

    releaseV1Push();
    const drain1 = await drain1Promise;
    processor.clearScheduledDrain();
    await refreshPromise;

    expect(drain1).toEqual({ processed: 1, conflicts: 0, failed: 0 });
    expect(useWorkspaceStore.getState().isDirty).toBe(true);
    expect(useWorkspaceStore.getState().legacyDeck?.title).toBe('Probe 5 V2');
    expect(useWorkspaceStore.getState().workspace?.sync.baseRevision).toBe(1);

    await useWorkspaceStore.getState().flushPendingSave();

    const afterFlush = await driver.loadWorkspaceBundle(created.workspace.id);
    expect(afterFlush?.workspace.sync.baseRevision).toBe(1);
    expect(afterFlush?.decks[0]?.title).toBe('Probe 5 V2');

    const outboxAfterFlush = await driver.listOutbox();
    expect(outboxAfterFlush).toHaveLength(1);
    expect(outboxAfterFlush[0].operation).toBe('UPSERT');
    expect(
      (outboxAfterFlush[0].payload as { expectedBaseRevision?: number }).expectedBaseRevision
    ).toBe(1);

    const drain2 = await processor.drainOutbox({ ignoreBackoff: true });
    processor.clearScheduledDrain();
    expect(drain2).toEqual({ processed: 1, conflicts: 0, failed: 0 });
    expect(await driver.listOutbox()).toHaveLength(0);
    const afterDrain2 = await driver.loadWorkspaceBundle(created.workspace.id);
    expect(afterDrain2?.workspace.sync.baseRevision).toBe(2);
    expect(afterDrain2?.decks[0]?.title).toBe('Probe 5 V2');
  });

  it('Probe 5b: remote conflict arriving during drainOutbox() while isDirty === true updates store and is preserved by subsequent flushPendingSave()', async () => {
    mockFsStore.clear();
    useAuthSyncStore.setState({
      authStatus: 'authenticated',
      isTeacherVerified: true,
      user: {
        uid: 'uid-ryba',
        email: 'adam.ryba@skolakrizik.cz',
        displayName: 'Bc. Adam Ryba',
        emailVerified: true,
        role: 'teacher',
      },
      isOnline: true,
    });

    const baseTransport = createFirestoreSyncTransport(() => ({}) as never);
    const created = await useLibraryStore.getState().createEmptyLesson({ title: 'Probe 5b Base' });
    await useWorkspaceStore.getState().openWorkspace(created.workspace.id);
    useWorkspaceStore.getState().updateDeck((d) => ({ ...d, title: 'Probe 5b V1' }));
    await useWorkspaceStore.getState().flushPendingSave();

    const seedProcessor = new SyncOutboxProcessor(
      () => Promise.resolve(driver),
      baseTransport,
      {
        isAuthenticatedTeacher: () => true,
        getUser: () => ({ uid: 'uid-ryba', email: 'adam.ryba@skolakrizik.cz' }),
        isOnline: () => true,
      },
      {
        onWorkspaceUpdated: () => {
          void useWorkspaceStore.getState().refreshActiveWorkspaceFromStorage();
        },
      }
    );
    const seedDrain = await seedProcessor.drainOutbox({ ignoreBackoff: true });
    seedProcessor.clearScheduledDrain();
    expect(seedDrain).toEqual({ processed: 1, conflicts: 0, failed: 0 });
    await useWorkspaceStore.getState().refreshActiveWorkspaceFromStorage();

    // Another teacher advances serverRevision to 2 remotely
    const seededLocal = (await driver.loadWorkspaceBundle(created.workspace.id))!;
    const remoteV2: WorkspaceBundle = structuredClone({
      ...seededLocal,
      workspace: { ...seededLocal.workspace, title: 'Remote V2 Conflict' },
    });
    const remotePush = await baseTransport.pushWorkspaceBundle(remoteV2, {
      uid: 'uid-suchy',
      email: 'zbynek.suchy@skolakrizik.cz',
      expectedBaseRevision: 1,
    });
    expect(remotePush.status).toBe('ok');

    // Local teacher edits V2 and flushes to enqueue UPSERT (expectedBaseRevision: 1)
    useWorkspaceStore.getState().updateDeck((d) => ({ ...d, title: 'Local V2' }));
    await useWorkspaceStore.getState().flushPendingSave();

    let releasePush!: () => void;
    let pushStarted!: () => void;
    const pushStartedPromise = new Promise<void>((res) => {
      pushStarted = res;
    });
    const pushGate = new Promise<void>((res) => {
      releasePush = res;
    });

    const gatedTransport: RemoteSyncTransport = {
      ...baseTransport,
      async pushWorkspaceBundle(b, o) {
        pushStarted();
        await pushGate;
        return baseTransport.pushWorkspaceBundle(b, o);
      },
    };

    let refreshPromise: Promise<void> = Promise.resolve();
    const processor = new SyncOutboxProcessor(
      () => Promise.resolve(driver),
      gatedTransport,
      {
        isAuthenticatedTeacher: () => true,
        getUser: () => ({ uid: 'uid-ryba', email: 'adam.ryba@skolakrizik.cz' }),
        isOnline: () => true,
      },
      {
        onConflict: () => {
          useAuthSyncStore.getState().setSyncStatus('conflict');
        },
        onWorkspaceUpdated: () => {
          refreshPromise = useWorkspaceStore.getState().refreshActiveWorkspaceFromStorage();
        },
      }
    );

    const drainPromise = processor.drainOutbox({ ignoreBackoff: true });
    await pushStartedPromise;

    // Teacher keeps typing while conflict push is in-flight
    useWorkspaceStore.getState().updateDeck((d) => ({ ...d, title: 'Local V3 Unsaved' }));
    expect(useWorkspaceStore.getState().isDirty).toBe(true);

    releasePush();
    const drainRes = await drainPromise;
    processor.clearScheduledDrain();
    await refreshPromise;

    expect(drainRes.conflicts).toBe(1);
    expect(useWorkspaceStore.getState().isDirty).toBe(true);
    expect(useWorkspaceStore.getState().legacyDeck?.title).toBe('Local V3 Unsaved');
    expect(useWorkspaceStore.getState().workspace?.sync.syncStatus).toBe('conflict');
    expect(useWorkspaceStore.getState().workspace?.sync.conflictRemoteSnapshot).toBeDefined();
    expect(useWorkspaceStore.getState().workspace?.sync.conflictRemoteSnapshot?.revision).toBe(2);

    // Subsequent flushPendingSave saves Local V3 edits but preserves conflict + snapshot and skips UPSERT
    await useWorkspaceStore.getState().flushPendingSave();

    const afterFlush = await driver.loadWorkspaceBundle(created.workspace.id);
    expect(afterFlush?.decks[0]?.title).toBe('Local V3 Unsaved');
    expect(afterFlush?.workspace.sync.syncStatus).toBe('conflict');
    expect(afterFlush?.workspace.sync.conflictRemoteSnapshot).toBeDefined();
    expect(afterFlush?.workspace.sync.conflictRemoteSnapshot?.revision).toBe(2);
    expect(await driver.listOutbox()).toHaveLength(0);
    expect(useWorkspaceStore.getState().workspace?.sync.syncStatus).toBe('conflict');
    expect(useAuthSyncStore.getState().syncStatus).toBe('conflict');
  });

  it('Probe 5.5 (Timing C): shared per-workspace lock prevents silent V2 loss when flushPendingSave() overlaps post-push listOutbox() in drainOutbox()', async () => {
    mockFsStore.clear();
    useAuthSyncStore.setState({
      authStatus: 'authenticated',
      isTeacherVerified: true,
      user: {
        uid: 'uid-ryba',
        email: 'adam.ryba@skolakrizik.cz',
        displayName: 'Bc. Adam Ryba',
        emailVerified: true,
        role: 'teacher',
      },
      isOnline: true,
    });

    const created = await useLibraryStore.getState().createEmptyLesson({ title: 'Probe 5.5 V0' });
    await useWorkspaceStore.getState().openWorkspace(created.workspace.id);
    useWorkspaceStore.getState().updateDeck((d) => ({ ...d, title: 'P5.5 V1' }));
    await useWorkspaceStore.getState().flushPendingSave();

    const baseTransport = createFirestoreSyncTransport(() => ({}) as never);
    let pushedV1 = false;
    const controlledTransport: RemoteSyncTransport = {
      ...baseTransport,
      async pushWorkspaceBundle(b, o) {
        const res = await baseTransport.pushWorkspaceBundle(b, o);
        pushedV1 = true;
        return res;
      },
    };

    let triggeredV2DuringPostPush = false;
    let concurrentFlushPromise: Promise<void> | null = null;
    const timingDriver: StorageClient = {
      ...driver,
      async listOutbox() {
        const items = await driver.listOutbox();
        if (pushedV1 && !triggeredV2DuringPostPush) {
          triggeredV2DuringPostPush = true;
          // Simulate autosave / visibilitychange flush firing while drainOutbox awaits post-push listOutbox()
          useWorkspaceStore
            .getState()
            .updateDeck((d) => ({ ...d, title: 'P5.5 V2 MustNotBeLost' }));
          concurrentFlushPromise = useWorkspaceStore.getState().flushPendingSave();
          // Yield microtasks/timer to prove lock blocks flushPendingSave until drain post-push finishes
          await new Promise((r) => setTimeout(r, 15));
        }
        return items;
      },
    };

    let refreshPromise: Promise<void> = Promise.resolve();
    const processor = new SyncOutboxProcessor(
      () => Promise.resolve(timingDriver),
      controlledTransport,
      {
        isAuthenticatedTeacher: () => true,
        getUser: () => ({ uid: 'uid-ryba', email: 'adam.ryba@skolakrizik.cz' }),
        isOnline: () => true,
      },
      {
        onWorkspaceUpdated: () => {
          refreshPromise = useWorkspaceStore.getState().refreshActiveWorkspaceFromStorage();
        },
      }
    );

    const drain1 = await processor.drainOutbox({ ignoreBackoff: true });
    processor.clearScheduledDrain();
    expect(triggeredV2DuringPostPush).toBe(true);
    await concurrentFlushPromise;
    await refreshPromise;

    expect(drain1).toEqual({ processed: 1, conflicts: 0, failed: 0 });
    expect(useWorkspaceStore.getState().legacyDeck?.title).toBe('P5.5 V2 MustNotBeLost');

    const idbAfterRace = await driver.loadWorkspaceBundle(created.workspace.id);
    expect(idbAfterRace?.decks[0]?.title).toBe('P5.5 V2 MustNotBeLost');
    expect(idbAfterRace?.workspace.sync.baseRevision).toBe(1);

    const outboxAfterRace = await driver.listOutbox();
    expect(outboxAfterRace).toHaveLength(1);
    expect(
      (outboxAfterRace[0].payload as { expectedBaseRevision?: number }).expectedBaseRevision
    ).toBe(1);

    // Second drain pushes V2 cleanly onto rev 1 -> rev 2 without conflict
    const drain2 = await processor.drainOutbox({ ignoreBackoff: true });
    processor.clearScheduledDrain();
    expect(drain2).toEqual({ processed: 1, conflicts: 0, failed: 0 });
    const idbFinal = await driver.loadWorkspaceBundle(created.workspace.id);
    expect(idbFinal?.decks[0]?.title).toBe('P5.5 V2 MustNotBeLost');
    expect(idbFinal?.workspace.sync.baseRevision).toBe(2);
    expect(idbFinal?.workspace.sync.syncStatus).toBe('synced');
  });

  it('Probe 5.6: resolving conflict while isDirty === true (save_both and keep_local) clears conflict & conflictRemoteSnapshot without resurrection', async () => {
    mockFsStore.clear();
    useAuthSyncStore.setState({
      authStatus: 'authenticated',
      isTeacherVerified: true,
      user: {
        uid: 'uid-ryba',
        email: 'adam.ryba@skolakrizik.cz',
        displayName: 'Bc. Adam Ryba',
        emailVerified: true,
        role: 'teacher',
      },
      isOnline: true,
    });

    const baseTransport = createFirestoreSyncTransport(() => ({}) as never);
    const created = await useLibraryStore.getState().createEmptyLesson({ title: 'Probe 5.6 Base' });
    await useWorkspaceStore.getState().openWorkspace(created.workspace.id);
    useWorkspaceStore.getState().updateDeck((d) => ({ ...d, title: 'V1' }));
    await useWorkspaceStore.getState().flushPendingSave();

    const processor = new SyncOutboxProcessor(() => Promise.resolve(driver), baseTransport, {
      isAuthenticatedTeacher: () => true,
      getUser: () => ({ uid: 'uid-ryba', email: 'adam.ryba@skolakrizik.cz' }),
      isOnline: () => true,
    });
    expect(await processor.drainOutbox({ ignoreBackoff: true })).toEqual({
      processed: 1,
      conflicts: 0,
      failed: 0,
    });
    processor.clearScheduledDrain();
    await useWorkspaceStore.getState().refreshActiveWorkspaceFromStorage();

    // Remote advances to rev 2
    const seeded = (await driver.loadWorkspaceBundle(created.workspace.id))!;
    const remoteV2: WorkspaceBundle = structuredClone({
      ...seeded,
      workspace: { ...seeded.workspace, title: 'Remote V2' },
      decks: seeded.decks.map((d) => ({ ...d, title: 'Remote V2' })),
    });
    await baseTransport.pushWorkspaceBundle(remoteV2, {
      uid: 'uid-suchy',
      email: 'zbynek.suchy@skolakrizik.cz',
      expectedBaseRevision: 1,
    });

    // Local conflicts at rev 1
    useWorkspaceStore.getState().updateDeck((d) => ({ ...d, title: 'Local V2' }));
    await useWorkspaceStore.getState().flushPendingSave();
    const conflictDrain = await processor.drainOutbox({ ignoreBackoff: true });
    processor.clearScheduledDrain();
    expect(conflictDrain.conflicts).toBe(1);
    await useWorkspaceStore.getState().refreshActiveWorkspaceFromStorage();

    // Teacher types Local V3 Unflushed (isDirty === true) while in conflict
    useWorkspaceStore.getState().updateDeck((d) => ({ ...d, title: 'Local V3 Unflushed' }));
    expect(useWorkspaceStore.getState().isDirty).toBe(true);
    expect(useWorkspaceStore.getState().workspace?.sync.syncStatus).toBe('conflict');

    // Part A: Modal resolution flow for save_both (flushPendingSave -> resolveWorkspaceConflict -> refreshActiveWorkspaceFromStorage({ force: true }))
    await useWorkspaceStore.getState().flushPendingSave();
    const localCopy = await resolveWorkspaceConflict(
      created.workspace.id,
      'save_both',
      'uid-ryba',
      driver
    );
    await useWorkspaceStore.getState().refreshActiveWorkspaceFromStorage({ force: true });
    // Even if a trailing flush runs, original workspace stays synced with Remote V2
    await useWorkspaceStore.getState().flushPendingSave();

    expect(localCopy.decks[0]?.title).toBe('Local V3 Unflushed');
    expect(useWorkspaceStore.getState().isDirty).toBe(false);
    expect(useWorkspaceStore.getState().legacyDeck?.title).toBe('Remote V2');
    expect(useWorkspaceStore.getState().workspace?.sync.syncStatus).toBe('synced');
    expect(useWorkspaceStore.getState().workspace?.sync.conflictRemoteSnapshot).toBeUndefined();
    expect(useAuthSyncStore.getState().syncStatus).toBe('synced');

    const idbOriginal = await driver.loadWorkspaceBundle(created.workspace.id);
    expect(idbOriginal?.workspace.sync.syncStatus).toBe('synced');
    expect(idbOriginal?.workspace.sync.conflictRemoteSnapshot).toBeUndefined();
    expect(idbOriginal?.decks[0]?.title).toBe('Remote V2');

    // Part B: Direct resolveWorkspaceConflict('keep_local') while Zustand still has isDirty === true & syncStatus === 'conflict'
    // Re-create conflict on rev 2 -> remote rev 3
    const remoteV3: WorkspaceBundle = structuredClone({
      ...idbOriginal!,
      workspace: { ...idbOriginal!.workspace, title: 'Remote V3' },
      decks: idbOriginal!.decks.map((d) => ({ ...d, title: 'Remote V3' })),
    });
    await baseTransport.pushWorkspaceBundle(remoteV3, {
      uid: 'uid-suchy',
      email: 'zbynek.suchy@skolakrizik.cz',
      expectedBaseRevision: 2,
    });
    useWorkspaceStore.getState().updateDeck((d) => ({ ...d, title: 'Local V3 Divergent' }));
    await useWorkspaceStore.getState().flushPendingSave();
    expect((await processor.drainOutbox({ ignoreBackoff: true })).conflicts).toBe(1);
    processor.clearScheduledDrain();
    await useWorkspaceStore.getState().refreshActiveWorkspaceFromStorage();

    // Dirty edit while in conflict, then resolveWorkspaceConflict('keep_local') WITHOUT prior flush
    useWorkspaceStore.getState().updateDeck((d) => ({ ...d, title: 'Local V4 Dirty After Conflict' }));
    expect(useWorkspaceStore.getState().isDirty).toBe(true);
    await resolveWorkspaceConflict(created.workspace.id, 'keep_local', 'uid-ryba', driver);

    // Non-forced refresh must clear 'conflict' and conflictRemoteSnapshot while preserving dirty edits
    await useWorkspaceStore.getState().refreshActiveWorkspaceFromStorage();
    expect(useWorkspaceStore.getState().isDirty).toBe(true);
    expect(useWorkspaceStore.getState().legacyDeck?.title).toBe('Local V4 Dirty After Conflict');
    expect(useWorkspaceStore.getState().workspace?.sync.syncStatus).toBe('local');
    expect(useWorkspaceStore.getState().workspace?.sync.conflictRemoteSnapshot).toBeUndefined();
    expect(useAuthSyncStore.getState().syncStatus).toBe('local');

    // Subsequent flush must NOT resurrect 'conflict' or conflictRemoteSnapshot in IDB
    await useWorkspaceStore.getState().flushPendingSave();
    const idbAfterKeepLocal = await driver.loadWorkspaceBundle(created.workspace.id);
    expect(idbAfterKeepLocal?.workspace.sync.syncStatus).toBe('local');
    expect(idbAfterKeepLocal?.workspace.sync.conflictRemoteSnapshot).toBeUndefined();
    expect(idbAfterKeepLocal?.decks[0]?.title).toBe('Local V4 Dirty After Conflict');
    const outboxAfterKeepLocal = await driver.listOutbox();
    expect(outboxAfterKeepLocal.some((o) => o.entityId === created.workspace.id)).toBe(true);
  });

  it('Probe 5.7a & 5.7b: commitPlanImport updates closed synced workspace hash/outbox and avoids baseRevision regression on active workspace during drainOutbox()', async () => {
    mockFsStore.clear();
    useAuthSyncStore.setState({
      authStatus: 'authenticated',
      isTeacherVerified: true,
      user: {
        uid: 'uid-ryba',
        email: 'adam.ryba@skolakrizik.cz',
        displayName: 'Bc. Adam Ryba',
        emailVerified: true,
        role: 'teacher',
      },
      isOnline: true,
    });

    await useCurriculumStore.getState().hydratePlans();
    const plan2Op = useCurriculumStore.getState().getPlanByClassCode('2Op')!;
    const oldUnit = plan2Op.units[0];
    const replacementUnit = {
      id: 'brand-new-unit-v2',
      order: 99,
      period: 'Červen',
      title: 'Kvantové výpočty a kontejnery',
      allocatedHours: 8,
      topics: [{ id: 'new-topic-0', order: 0, title: 'Docker a Kubernetes' }],
    };
    const updatedPlan = {
      ...plan2Op,
      units: [...plan2Op.units.slice(1), replacementUnit],
    };

    // 5.7a: Closed synced workspace referencing oldUnit
    const closedCreated = await useLibraryStore.getState().createEmptyLesson({
      title: 'Closed 2Op Lesson',
      curriculumRefs: [{ planId: plan2Op.id, classCode: '2Op', unitId: oldUnit.id }],
    });
    const closedSynced: WorkspaceBundle = structuredClone({
      ...closedCreated,
      workspace: {
        ...closedCreated.workspace,
        sync: {
          ...closedCreated.workspace.sync,
          ownerUid: 'uid-ryba',
          baseRevision: 1,
          localRevision: 1,
          syncStatus: 'synced' as const,
          lastSyncedHash: closedCreated.workspace.sync.contentHash,
          lastSyncedAt: '2026-11-22T07:00:00Z',
        },
      },
    });
    await driver.saveWorkspaceBundle(closedSynced);
    await driver.removeOutbox((await driver.listOutbox())[0]?.id || '');

    // 5.7b: Active workspace referencing oldUnit, V1 pushed in-flight during commitPlanImport
    const activeCreated = await useLibraryStore.getState().createEmptyLesson({
      title: 'Active 2Op Lesson',
      curriculumRefs: [{ planId: plan2Op.id, classCode: '2Op', unitId: oldUnit.id }],
    });
    await useWorkspaceStore.getState().openWorkspace(activeCreated.workspace.id);
    useWorkspaceStore.getState().updateDeck((d) => ({ ...d, title: 'Active 2Op V1' }));
    await useWorkspaceStore.getState().flushPendingSave();

    const baseTransport = createFirestoreSyncTransport(() => ({}) as never);
    let releaseV1Push!: () => void;
    let firstPushStarted!: () => void;
    const v1StartedPromise = new Promise<void>((res) => {
      firstPushStarted = res;
    });
    const v1Gate = new Promise<void>((res) => {
      releaseV1Push = res;
    });

    let pushCalls = 0;
    const controlledTransport: RemoteSyncTransport = {
      ...baseTransport,
      async pushWorkspaceBundle(b, o) {
        pushCalls += 1;
        if (pushCalls === 1) {
          firstPushStarted();
          await v1Gate;
        }
        return baseTransport.pushWorkspaceBundle(b, o);
      },
    };

    const processor = new SyncOutboxProcessor(() => Promise.resolve(driver), controlledTransport, {
      isAuthenticatedTeacher: () => true,
      getUser: () => ({ uid: 'uid-ryba', email: 'adam.ryba@skolakrizik.cz' }),
      isOnline: () => true,
    });

    const drain1Promise = processor.drainOutbox({ ignoreBackoff: true });
    await v1StartedPromise;

    const workspacesBeforeDiff = await driver.listWorkspaces();
    const diff = computeCurriculumDiff(plan2Op, updatedPlan, workspacesBeforeDiff);
    const remapDecisions = { [oldUnit.id]: replacementUnit.id };

    // Run commitPlanImport while active workspace drain1 is in-flight
    await useCurriculumStore.getState().commitPlanImport(diff, remapDecisions);

    // Release drain1 (onWorkspaceUpdated intentionally omitted) -> baseRevision 0 -> 1 in IDB
    releaseV1Push();
    const drain1 = await drain1Promise;
    processor.clearScheduledDrain();
    expect(drain1).toEqual({ processed: 1, conflicts: 0, failed: 0 });

    // 5.7a assertions on closed workspace
    const closedAfter = await driver.loadWorkspaceBundle(closedCreated.workspace.id);
    expect(closedAfter?.workspace.curriculumRefs[0]?.unitId).toBe(replacementUnit.id);
    expect(closedAfter?.workspace.sync.localRevision).toBe(2);
    expect(closedAfter?.workspace.sync.syncStatus).toBe('local');
    expect(closedAfter?.workspace.sync.contentHash).toBe(computeBundleContentHash(closedAfter!));
    const closedOutbox = (await driver.listOutbox()).filter(
      (i) => i.entityType === 'workspace' && i.entityId === closedCreated.workspace.id
    );
    expect(closedOutbox).toHaveLength(1);
    expect(closedOutbox[0].operation).toBe('UPSERT');

    // 5.7b assertions on active workspace: flushPendingSave reconciles baseRevision: 1 and drain2 has 0 conflicts
    await useWorkspaceStore.getState().flushPendingSave();
    const activeAfterFlush = await driver.loadWorkspaceBundle(activeCreated.workspace.id);
    expect(activeAfterFlush?.workspace.curriculumRefs[0]?.unitId).toBe(replacementUnit.id);
    expect(activeAfterFlush?.workspace.sync.baseRevision).toBe(1);

    const drain2 = await processor.drainOutbox({ ignoreBackoff: true });
    processor.clearScheduledDrain();
    expect(drain2.conflicts).toBe(0);
    expect(drain2.failed).toBe(0);
    expect(
      (await driver.listOutbox()).filter((i) => i.entityType === 'workspace')
    ).toHaveLength(0);
  });

  it('undo() and redo() preserve current workspace.sync metadata (baseRevision, ownerUid, conflictRemoteSnapshot)', async () => {
    const created = await useLibraryStore.getState().createEmptyLesson({ title: 'Undo Sync Test' });
    await useWorkspaceStore.getState().openWorkspace(created.workspace.id);

    // Capture undo entry when baseRevision === 0
    useWorkspaceStore.getState().updateDeck((d) => ({ ...d, title: 'Step 1' }));
    await useWorkspaceStore.getState().flushPendingSave();

    // Advance baseRevision to 3 and ownerUid in storage, then refresh
    const stored = (await driver.loadWorkspaceBundle(created.workspace.id))!;
    stored.workspace.sync.baseRevision = 3;
    stored.workspace.sync.ownerUid = 'uid-ryba';
    stored.workspace.sync.syncStatus = 'synced';
    await driver.saveWorkspaceBundle(stored);
    await useWorkspaceStore.getState().refreshActiveWorkspaceFromStorage();

    // Capture another edit at baseRevision === 3, then undo twice and redo
    useWorkspaceStore.getState().updateDeck((d) => ({ ...d, title: 'Step 2' }));
    expect(useWorkspaceStore.getState().undo()).toBe(true);
    expect(useWorkspaceStore.getState().workspace?.sync.baseRevision).toBe(3);
    expect(useWorkspaceStore.getState().workspace?.sync.ownerUid).toBe('uid-ryba');

    expect(useWorkspaceStore.getState().undo()).toBe(true);
    expect(useWorkspaceStore.getState().workspace?.sync.baseRevision).toBe(3);
    expect(useWorkspaceStore.getState().workspace?.sync.ownerUid).toBe('uid-ryba');

    expect(useWorkspaceStore.getState().redo()).toBe(true);
    expect(useWorkspaceStore.getState().workspace?.sync.baseRevision).toBe(3);
    expect(useWorkspaceStore.getState().workspace?.sync.ownerUid).toBe('uid-ryba');
  });

  it('Probe 5.6 (use_remote autosave race): ConflictResolutionModal discards pending autosave & force-reloads so 400ms timer or in-flight flush cannot overwrite Remote V2', async () => {
    mockFsStore.clear();
    useAuthSyncStore.setState({
      authStatus: 'authenticated',
      isTeacherVerified: true,
      user: {
        uid: 'uid-ryba',
        email: 'adam.ryba@skolakrizik.cz',
        displayName: 'Bc. Adam Ryba',
        emailVerified: true,
        role: 'teacher',
      },
      isOnline: true,
    });

    const baseTransport = createFirestoreSyncTransport(() => ({}) as never);
    const created = await useLibraryStore.getState().createEmptyLesson({ title: 'Probe 5.6 Remote Base' });
    await useWorkspaceStore.getState().openWorkspace(created.workspace.id);
    useWorkspaceStore.getState().updateDeck((d) => ({ ...d, title: 'V1' }));
    await useWorkspaceStore.getState().flushPendingSave();

    const processor = new SyncOutboxProcessor(() => Promise.resolve(driver), baseTransport, {
      isAuthenticatedTeacher: () => true,
      getUser: () => ({ uid: 'uid-ryba', email: 'adam.ryba@skolakrizik.cz' }),
      isOnline: () => true,
    });
    expect((await processor.drainOutbox({ ignoreBackoff: true })).processed).toBe(1);
    processor.clearScheduledDrain();
    await useWorkspaceStore.getState().refreshActiveWorkspaceFromStorage();

    // Remote advances to rev 2
    const seeded = (await driver.loadWorkspaceBundle(created.workspace.id))!;
    const remoteV2: WorkspaceBundle = structuredClone({
      ...seeded,
      workspace: { ...seeded.workspace, title: 'Remote V2' },
      decks: seeded.decks.map((d) => ({ ...d, title: 'Remote V2' })),
    });
    await baseTransport.pushWorkspaceBundle(remoteV2, {
      uid: 'uid-suchy',
      email: 'zbynek.suchy@skolakrizik.cz',
      expectedBaseRevision: 1,
    });

    // Local conflicts at rev 1
    useWorkspaceStore.getState().updateDeck((d) => ({ ...d, title: 'Local V2' }));
    await useWorkspaceStore.getState().flushPendingSave();
    const conflictDrain = await processor.drainOutbox({ ignoreBackoff: true });
    processor.clearScheduledDrain();
    expect(conflictDrain.conflicts).toBe(1);
    await useWorkspaceStore.getState().refreshActiveWorkspaceFromStorage();

    // Slow down listWorkspaces() during loadLibrary() so an armed 400ms autosaveTimer would fire if not disarmed
    let delayListWorkspaces = false;
    const timingDriver: StorageClient = {
      ...driver,
      async listWorkspaces() {
        if (delayListWorkspaces) {
          await new Promise((r) => setTimeout(r, 450));
        }
        return driver.listWorkspaces();
      },
    };
    setStorageDriverForTests(timingDriver);

    // Teacher types dirty local edit (isDirty === true, 400ms autosaveTimer armed)
    useWorkspaceStore
      .getState()
      .updateDeck((d) => ({ ...d, title: 'Local V3 Unflushed ShouldBeDiscarded' }));
    expect(useWorkspaceStore.getState().isDirty).toBe(true);
    delayListWorkspaces = true;

    let resolvedStrategy: string | null = null;
    await renderClientToHtml(
      createElement(
        NotificationProvider,
        null,
        createElement(ConflictResolutionModal, {
          workspaceId: created.workspace.id,
          onClose: () => {},
          onResolved: (s) => {
            resolvedStrategy = s;
          },
        })
      ),
      {
        interact: async ({ container }) => {
          // Wait for useEffect loadWorkspaceBundle to populate modal content
          const useRemoteBtn = await waitFor(
            () =>
              container
                .querySelectorAll('button')
                .find((b) => b.textContent.includes('Použít verzi z cloudu')),
            'ConflictResolutionModal use_remote button',
            3_000
          );

          await act(async () => {
            useRemoteBtn.dispatchEvent(
              new MouseEvent('click', { bubbles: true, cancelable: true })
            );
          });

          // Poll until handleResolve('use_remote') (including 450ms listWorkspaces delay) completes
          await waitFor(
            () => resolvedStrategy !== null,
            'ConflictResolutionModal onResolved callback',
            3_000
          );

          // Wait briefly post-resolution to confirm no trailing autosaveTimer fires
          await act(async () => {
            await new Promise((r) => setTimeout(r, 100));
          });
        },
      }
    );

    expect(resolvedStrategy).toBe('use_remote');
    expect(useWorkspaceStore.getState().isDirty).toBe(false);
    expect(useWorkspaceStore.getState().legacyDeck?.title).toBe('Remote V2');
    expect(useWorkspaceStore.getState().workspace?.sync.syncStatus).toBe('synced');
    expect(useWorkspaceStore.getState().workspace?.sync.conflictRemoteSnapshot).toBeUndefined();
    expect(useAuthSyncStore.getState().syncStatus).toBe('synced');

    const idbAfter = await driver.loadWorkspaceBundle(created.workspace.id);
    expect(idbAfter?.decks[0]?.title).toBe('Remote V2');
    expect(idbAfter?.workspace.sync.syncStatus).toBe('synced');
    expect(idbAfter?.workspace.sync.conflictRemoteSnapshot).toBeUndefined();
    expect(await driver.listOutbox()).toHaveLength(0);

    // Also verify discardPendingSave awaits an in-flight activeFlushPromise before resolveWorkspaceConflict
    setStorageDriverForTests(driver);
    const remoteV3: WorkspaceBundle = structuredClone({
      ...idbAfter!,
      workspace: { ...idbAfter!.workspace, title: 'Remote V3' },
      decks: idbAfter!.decks.map((d) => ({ ...d, title: 'Remote V3' })),
    });
    await baseTransport.pushWorkspaceBundle(remoteV3, {
      uid: 'uid-suchy',
      email: 'zbynek.suchy@skolakrizik.cz',
      expectedBaseRevision: 2,
    });
    useWorkspaceStore.getState().updateDeck((d) => ({ ...d, title: 'Local V3 Divergent' }));
    await useWorkspaceStore.getState().flushPendingSave();
    expect((await processor.drainOutbox({ ignoreBackoff: true })).conflicts).toBe(1);
    processor.clearScheduledDrain();
    await useWorkspaceStore.getState().refreshActiveWorkspaceFromStorage();

    let flushSaveEntered!: () => void;
    let releaseFlushSave!: () => void;
    const flushEnteredPromise = new Promise<void>((r) => {
      flushSaveEntered = r;
    });
    const flushGate = new Promise<void>((r) => {
      releaseFlushSave = r;
    });
    let pauseNextSave = true;
    const gatedDriver: StorageClient = {
      ...driver,
      async saveWorkspaceBundle(bundle) {
        if (pauseNextSave) {
          pauseNextSave = false;
          flushSaveEntered();
          await flushGate;
        }
        return driver.saveWorkspaceBundle(bundle);
      },
    };
    setStorageDriverForTests(gatedDriver);

    useWorkspaceStore.getState().updateDeck((d) => ({ ...d, title: 'InFlight Local Edit' }));
    const inFlightFlush = useWorkspaceStore.getState().flushPendingSave();
    await flushEnteredPromise;

    const discardPromise = useWorkspaceStore.getState().discardPendingSave();
    releaseFlushSave();
    await discardPromise;
    await inFlightFlush;

    await resolveWorkspaceConflict(created.workspace.id, 'use_remote', 'uid-ryba', gatedDriver);
    await useWorkspaceStore.getState().refreshActiveWorkspaceFromStorage({ force: true });
    expect(useWorkspaceStore.getState().legacyDeck?.title).toBe('Remote V3');
    expect((await driver.loadWorkspaceBundle(created.workspace.id))?.decks[0]?.title).toBe(
      'Remote V3'
    );
    expect(await driver.listOutbox()).toHaveLength(0);
  });

  it('Probe E: undo() and redo() preserve workspace.publishedTargets and never resurrect stale undefined targets', async () => {
    const created = await useLibraryStore.getState().createEmptyLesson({ title: 'Probe E Publish Undo' });
    await useWorkspaceStore.getState().openWorkspace(created.workspace.id);

    // Pre-publish edit (undoStack entry has publishedTargets: undefined)
    useWorkspaceStore.getState().updateDeck((d) => ({ ...d, title: 'Edited Title' }));
    expect(useWorkspaceStore.getState().workspace?.publishedTargets).toBeUndefined();

    // Publish out-of-band without pushing undo entry
    await useWorkspaceStore.getState().updatePublishedTargets({
      studentQuizPin: '998877',
      studentQuizId: 'quiz-998877',
      studentQuizActive: true,
      githubPagesUrls: ['https://filiphanel-art.github.io/spse-materialy/3OP/u.html'],
    });
    expect(useWorkspaceStore.getState().workspace?.publishedTargets?.studentQuizPin).toBe('998877');

    // Undo content edit -> publishedTargets must remain intact
    expect(useWorkspaceStore.getState().undo()).toBe(true);
    expect(useWorkspaceStore.getState().legacyDeck?.title).toBe('Probe E Publish Undo');
    expect(useWorkspaceStore.getState().workspace?.publishedTargets?.studentQuizPin).toBe('998877');
    expect(useWorkspaceStore.getState().workspace?.publishedTargets?.githubPagesUrls).toEqual([
      'https://filiphanel-art.github.io/spse-materialy/3OP/u.html',
    ]);

    // Redo content edit -> publishedTargets must remain intact
    expect(useWorkspaceStore.getState().redo()).toBe(true);
    expect(useWorkspaceStore.getState().legacyDeck?.title).toBe('Edited Title');
    expect(useWorkspaceStore.getState().workspace?.publishedTargets?.studentQuizPin).toBe('998877');

    // Also test undo -> publish -> redo where redoEntry captured pre-publish publishedTargets: undefined
    expect(useWorkspaceStore.getState().undo()).toBe(true);
    await useWorkspaceStore.getState().updatePublishedTargets({
      studentShareId: 'share-abc',
    });
    expect(useWorkspaceStore.getState().redo()).toBe(true);
    expect(useWorkspaceStore.getState().workspace?.publishedTargets?.studentShareId).toBe('share-abc');
    expect(useWorkspaceStore.getState().workspace?.publishedTargets?.studentQuizPin).toBe('998877');

    // Verify undefined publishedTargets stays undefined across undo/redo
    const cleanCreated = await useLibraryStore.getState().createEmptyLesson({ title: 'Clean Undo' });
    await useWorkspaceStore.getState().openWorkspace(cleanCreated.workspace.id);
    useWorkspaceStore.getState().updateDeck((d) => ({ ...d, title: 'Clean Edit 1' }));
    expect(useWorkspaceStore.getState().undo()).toBe(true);
    expect(useWorkspaceStore.getState().workspace?.publishedTargets).toBeUndefined();
    expect(useWorkspaceStore.getState().redo()).toBe(true);
    expect(useWorkspaceStore.getState().workspace?.publishedTargets).toBeUndefined();
  });

  it('CurriculumMatrixView handleLinkExistingWorkspace locks closed workspaces, updates sync/outbox, preserves conflict, and delegates active workspace cleanly', async () => {
    mockFsStore.clear();
    useAuthSyncStore.setState({
      authStatus: 'authenticated',
      isTeacherVerified: true,
      user: {
        uid: 'uid-ryba',
        email: 'adam.ryba@skolakrizik.cz',
        displayName: 'Bc. Adam Ryba',
        emailVerified: true,
        role: 'teacher',
      },
      isOnline: true,
    });
    await useCurriculumStore.getState().hydratePlans();

    // 1. Closed synced workspace
    const closedSyncedCreated = await useLibraryStore.getState().createEmptyLesson({
      title: 'Matrix Closed Synced',
    });
    const closedSynced: WorkspaceBundle = structuredClone({
      ...closedSyncedCreated,
      workspace: {
        ...closedSyncedCreated.workspace,
        sync: {
          ...closedSyncedCreated.workspace.sync,
          ownerUid: 'uid-ryba',
          baseRevision: 1,
          localRevision: 1,
          syncStatus: 'synced' as const,
          lastSyncedHash: closedSyncedCreated.workspace.sync.contentHash,
          lastSyncedAt: '2026-11-22T07:00:00Z',
        },
      },
    });
    await driver.saveWorkspaceBundle(closedSynced);

    // 2. Closed conflicted workspace
    const closedConflictCreated = await useLibraryStore.getState().createEmptyLesson({
      title: 'Matrix Closed Conflict',
    });
    const closedConflict: WorkspaceBundle = structuredClone({
      ...closedConflictCreated,
      workspace: {
        ...closedConflictCreated.workspace,
        sync: {
          ...closedConflictCreated.workspace.sync,
          ownerUid: 'uid-ryba',
          baseRevision: 1,
          localRevision: 2,
          syncStatus: 'conflict' as const,
          conflictRemoteSnapshot: {
            contentHash: 'remote-hash',
            revision: 2,
            updatedAt: '2026-11-22T07:05:00Z',
            updatedByEmail: 'zbynek.suchy@skolakrizik.cz',
            payload: closedConflictCreated,
          },
        },
      },
    });
    await driver.saveWorkspaceBundle(closedConflict);

    // 3. Active workspace (baseRevision: 1, synced)
    const activeCreated = await useLibraryStore.getState().createEmptyLesson({
      title: 'Matrix Active Lesson',
    });
    const activeSynced: WorkspaceBundle = structuredClone({
      ...activeCreated,
      workspace: {
        ...activeCreated.workspace,
        sync: {
          ...activeCreated.workspace.sync,
          ownerUid: 'uid-ryba',
          baseRevision: 1,
          localRevision: 1,
          syncStatus: 'synced' as const,
          lastSyncedHash: activeCreated.workspace.sync.contentHash,
          lastSyncedAt: '2026-11-22T07:00:00Z',
        },
      },
    });
    await driver.saveWorkspaceBundle(activeSynced);
    // Clear creation outbox entries before testing link actions
    for (const item of await driver.listOutbox()) {
      await driver.removeOutbox(item.id);
    }

    await useWorkspaceStore.getState().openWorkspace(activeCreated.workspace.id);
    await useLibraryStore.getState().loadLibrary();

    // Prevent singleton 300ms scheduleDrain timer from draining outbox mid-test before local/outbox assertions
    getOutboxProcessorInstance().clearScheduledDrain();
    const scheduleDrainSpy = vi
      .spyOn(getOutboxProcessorInstance(), 'scheduleDrain')
      .mockImplementation(() => {});

    const clickLinkForTitle = async (targetTitle: string) => {
      await renderClientToHtml(
        createElement(
          NotificationProvider,
          null,
          createElement(CurriculumMatrixView, {
            items: useLibraryStore.getState().items,
            onOpenLesson: () => {},
          })
        ),
        {
          interact: async ({ container }) => {
            const linkOpenBtn = await waitFor(
              () =>
                container
                  .querySelectorAll('button')
                  .find((b) => b.textContent.includes('Propojit')),
              'CurriculumMatrixView Propojit button',
              3_000
            );
            await act(async () => {
              linkOpenBtn.dispatchEvent(
                new MouseEvent('click', { bubbles: true, cancelable: true })
              );
            });
            const wsBtn = await waitFor(
              () =>
                container
                  .querySelectorAll('button')
                  .find(
                    (b) =>
                      b.textContent.includes(targetTitle) && b.textContent.includes('Připojit →')
                  ),
              `CurriculumMatrixView link target button for ${targetTitle}`,
              3_000
            );
            await act(async () => {
              wsBtn.dispatchEvent(
                new MouseEvent('click', { bubbles: true, cancelable: true })
              );
            });
            await waitFor(
              () =>
                !container
                  .querySelectorAll('button')
                  .some((b) => b.textContent.includes('Připojit →')),
              `CurriculumMatrixView link picker closed after linking ${targetTitle}`,
              3_000
            );
          },
        }
      );
    };

    await clickLinkForTitle('Matrix Closed Synced');
    const closedSyncedAfter = await driver.loadWorkspaceBundle(closedSyncedCreated.workspace.id);
    expect(closedSyncedAfter?.workspace.curriculumRefs).toHaveLength(1);
    expect(closedSyncedAfter?.workspace.sync.localRevision).toBe(2);
    expect(closedSyncedAfter?.workspace.sync.syncStatus).toBe('local');
    expect(closedSyncedAfter?.workspace.sync.contentHash).toBe(
      computeBundleContentHash(closedSyncedAfter!)
    );
    const outboxAfterSyncedLink = await driver.listOutbox();
    expect(
      outboxAfterSyncedLink.filter((i) => i.entityId === closedSyncedCreated.workspace.id)
    ).toHaveLength(1);
    expect(scheduleDrainSpy).toHaveBeenCalledTimes(1);

    await clickLinkForTitle('Matrix Closed Conflict');
    const closedConflictAfter = await driver.loadWorkspaceBundle(closedConflictCreated.workspace.id);
    expect(closedConflictAfter?.workspace.curriculumRefs).toHaveLength(1);
    expect(closedConflictAfter?.workspace.sync.syncStatus).toBe('conflict');
    expect(
      (await driver.listOutbox()).filter((i) => i.entityId === closedConflictCreated.workspace.id)
    ).toHaveLength(0);
    expect(scheduleDrainSpy).toHaveBeenCalledTimes(1);

    await clickLinkForTitle('Matrix Active Lesson');
    expect(useWorkspaceStore.getState().workspace?.curriculumRefs).toHaveLength(1);
    expect(useWorkspaceStore.getState().workspace?.sync.baseRevision).toBe(1);
    const activeAfter = await driver.loadWorkspaceBundle(activeCreated.workspace.id);
    expect(activeAfter?.workspace.curriculumRefs).toHaveLength(1);
    expect(activeAfter?.workspace.sync.baseRevision).toBe(1);
    expect(activeAfter?.workspace.sync.syncStatus).toBe('local');
    expect(scheduleDrainSpy).toHaveBeenCalledTimes(2);
  });
});
