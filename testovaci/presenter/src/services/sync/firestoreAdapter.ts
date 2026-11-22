import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
import type {
  LessonDocument,
  PresentationDeck,
  QuizBank,
  SourceMaterial,
} from '../../core/types/content';
import type { CurriculumPlan } from '../../core/types/curriculum';
import { canonicalToLegacyBundle } from '../../core/types/legacy';
import type { ProjectWorkspace, WorkspaceBundle } from '../../core/types/workspace';
import { getFirebaseFirestore } from '../auth/firebaseApp';
import { computeBundleContentHash } from './bundleHash';

export interface RemoteWorkspaceMeta {
  workspaceId: string;
  serverRevision: number;
  contentHash: string;
  ownerUid: string;
  visibility: ProjectWorkspace['sync']['visibility'];
  updatedAt: string;
  updatedByEmail: string;
  deletedAt: string | null;
}

export interface RemoteWorkspaceRecord {
  meta: RemoteWorkspaceMeta;
  bundle: WorkspaceBundle;
}

export type PushWorkspaceResult =
  | {
      status: 'ok';
      serverRevision: number;
      syncedAt: string;
      contentHash: string;
    }
  | {
      status: 'conflict';
      remoteMeta: RemoteWorkspaceMeta;
      remoteBundle: WorkspaceBundle;
    };

export interface RemoteSyncTransport {
  pushWorkspaceBundle(
    bundle: WorkspaceBundle,
    opts: {
      uid: string;
      email: string;
      expectedBaseRevision: number | null;
      forceOverwrite?: boolean;
    }
  ): Promise<PushWorkspaceResult>;
  fetchUserAndSharedWorkspaces(uid: string): Promise<RemoteWorkspaceRecord[]>;
  softDeleteRemoteWorkspace(
    workspaceId: string,
    uid: string,
    email: string,
    deletedAt: string
  ): Promise<void>;
  pushPlan?(
    plan: CurriculumPlan,
    opts: { uid: string; email: string }
  ): Promise<void>;
  fetchPlans?(): Promise<CurriculumPlan[]>;
}

/**
 * Rekurzivně odstraní `undefined` hodnoty, protože Firestore SDK `undefined` odmítá.
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (value === null || value === undefined) {
    return value;
  }
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value instanceof Date) {
    return value;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

export function stripLegacySnapshotFromWorkspace(
  workspace: ProjectWorkspace
): Omit<ProjectWorkspace, 'legacySnapshot'> {
  const copy = { ...workspace };
  delete copy.legacySnapshot;
  return copy;
}

export function reconstructBundleWithLegacySnapshot(
  bundle: WorkspaceBundle
): WorkspaceBundle {
  if (bundle.decks.length <= 1 && !bundle.workspace.legacySnapshot) {
    const legacy = canonicalToLegacyBundle(bundle);
    return {
      ...bundle,
      workspace: {
        ...bundle.workspace,
        legacySnapshot: legacy,
      },
    };
  }
  return bundle;
}

interface FirestoreWorkspaceDoc extends Omit<ProjectWorkspace, 'legacySnapshot'> {
  serverRevision: number;
  contentHash: string;
  ownerUid: string;
  visibility: ProjectWorkspace['sync']['visibility'];
  updatedAt: string;
  updatedByEmail: string;
  deletedAt: string | null;
}

async function readRemoteBundleFromSubcollections(
  db: Firestore,
  workspaceId: string,
  wsData: FirestoreWorkspaceDoc
): Promise<RemoteWorkspaceRecord> {
  const [sourcesSnap, docsSnap, decksSnap, quizzesSnap] = await Promise.all([
    getDocs(collection(db, 'workspaces', workspaceId, 'sources')),
    getDocs(collection(db, 'workspaces', workspaceId, 'documents')),
    getDocs(collection(db, 'workspaces', workspaceId, 'decks')),
    getDocs(collection(db, 'workspaces', workspaceId, 'quizBanks')),
  ]);

  const sources = sourcesSnap.docs.map((d) => d.data() as SourceMaterial);
  const docs = docsSnap.docs.map((d) => d.data() as LessonDocument);
  const allowedDeckIds =
    Array.isArray(wsData.deckIds) && wsData.deckIds.length > 0
      ? new Set(wsData.deckIds)
      : null;
  const decks = decksSnap.docs
    .map((d) => d.data() as PresentationDeck)
    .filter((d) => !allowedDeckIds || allowedDeckIds.has(d.id))
    .sort((a, b) => a.lessonPartIndex - b.lessonPartIndex);
  const quizBanks = quizzesSnap.docs.map((d) => d.data() as QuizBank);

  const serverRevision = Number(wsData.serverRevision || 1);
  const updatedAt = wsData.updatedAt || wsData.sync?.updatedAt || new Date().toISOString();
  const contentHash = wsData.contentHash || wsData.sync?.contentHash || '';

  const workspace: ProjectWorkspace = {
    id: wsData.id || workspaceId,
    title: wsData.title || 'Lekce',
    subjectTheme: wsData.subjectTheme || 'os',
    authors: Array.isArray(wsData.authors) ? wsData.authors : [],
    tags: Array.isArray(wsData.tags) ? wsData.tags : [],
    curriculumRefs: Array.isArray(wsData.curriculumRefs) ? wsData.curriculumRefs : [],
    sourceIds: Array.isArray(wsData.sourceIds) ? wsData.sourceIds : [],
    documentIds: Array.isArray(wsData.documentIds) ? wsData.documentIds : [],
    deckIds: Array.isArray(wsData.deckIds) ? wsData.deckIds : [],
    ...(wsData.quizBankId ? { quizBankId: wsData.quizBankId } : {}),
    cmdLabAssignments: Array.isArray(wsData.cmdLabAssignments)
      ? wsData.cmdLabAssignments
      : [],
    ...(wsData.publishedTargets ? { publishedTargets: wsData.publishedTargets } : {}),
    sync: {
      ...(wsData.sync || {}),
      localDraftId: wsData.sync?.localDraftId || workspaceId,
      deviceId: wsData.sync?.deviceId || 'cloud',
      ownerUid: wsData.ownerUid || wsData.sync?.ownerUid || 'guest',
      visibility: wsData.visibility || wsData.sync?.visibility || 'private',
      contentHash,
      baseRevision: serverRevision,
      localRevision: wsData.sync?.localRevision ?? serverRevision,
      updatedAt,
      syncStatus: 'synced',
      lastSyncedHash: contentHash,
      lastSyncedAt: updatedAt,
      deletedAt: wsData.deletedAt ?? wsData.sync?.deletedAt ?? null,
    },
  };

  const primaryDoc: LessonDocument =
    docs.find((d) => workspace.documentIds.includes(d.id)) ||
    docs[0] || {
      id: workspace.documentIds[0] || `${workspaceId}-doc`,
      projectId: workspaceId,
      title: workspace.title,
      summary: '',
      learningObjectives: [],
      sections: [],
      citationIds: [],
      sync: { ...workspace.sync },
    };

  const sourceMaterial =
    sources.find((s) => workspace.sourceIds.includes(s.id)) || sources[0];
  const quizBank =
    quizBanks.find((q) => q.id === workspace.quizBankId) || quizBanks[0];

  const bundle = reconstructBundleWithLegacySnapshot({
    workspace,
    document: primaryDoc,
    decks,
    ...(sourceMaterial ? { sourceMaterial } : {}),
    ...(quizBank ? { quizBank } : {}),
  });

  const meta: RemoteWorkspaceMeta = {
    workspaceId,
    serverRevision,
    contentHash: contentHash || computeBundleContentHash(bundle),
    ownerUid: workspace.sync.ownerUid,
    visibility: workspace.sync.visibility,
    updatedAt,
    updatedByEmail: wsData.updatedByEmail || '',
    deletedAt: wsData.deletedAt ?? null,
  };

  return { meta, bundle };
}

export function createFirestoreSyncTransport(
  getDb: () => Firestore | null = getFirebaseFirestore
): RemoteSyncTransport {
  return {
    async pushWorkspaceBundle(bundle, opts) {
      const db = getDb();
      if (!db) {
        throw new Error('Firestore není dostupné.');
      }

      const workspaceId = bundle.workspace.id;
      const wsRef = doc(db, 'workspaces', workspaceId);
      const bundleHash = computeBundleContentHash(bundle);
      const syncedAt = new Date().toISOString();

      let conflictMeta: RemoteWorkspaceMeta | null = null;
      let conflictData: FirestoreWorkspaceDoc | null = null;
      let committedRevision = 1;

      await runTransaction(db, async (tx) => {
        const snap = await tx.get(wsRef);
        const existingData = snap.exists()
          ? (snap.data() as FirestoreWorkspaceDoc)
          : null;

        if (existingData && !opts.forceOverwrite) {
          const remoteRev = Number(existingData.serverRevision || 1);
          const expected = opts.expectedBaseRevision ?? 0;
          if (expected === 0 || remoteRev !== expected) {
            conflictMeta = {
              workspaceId,
              serverRevision: remoteRev,
              contentHash: existingData.contentHash || '',
              ownerUid: existingData.ownerUid || '',
              visibility: existingData.visibility || 'private',
              updatedAt: existingData.updatedAt || syncedAt,
              updatedByEmail: existingData.updatedByEmail || '',
              deletedAt: existingData.deletedAt ?? null,
            };
            conflictData = existingData;
            return;
          }
        }

        const nextRevision = (existingData?.serverRevision ?? 0) + 1;
        committedRevision = nextRevision;

        const cleanWorkspace = stripLegacySnapshotFromWorkspace(bundle.workspace);
        const ownerUid = existingData?.ownerUid || opts.uid;
        const visibility = cleanWorkspace.sync.visibility || 'private';

        const wsDocPayload = stripUndefinedDeep<FirestoreWorkspaceDoc>({
          ...cleanWorkspace,
          serverRevision: nextRevision,
          contentHash: bundleHash,
          ownerUid,
          visibility,
          updatedAt: syncedAt,
          updatedByEmail: opts.email.toLowerCase(),
          deletedAt: cleanWorkspace.sync.deletedAt ?? null,
          sync: {
            ...cleanWorkspace.sync,
            ownerUid,
            contentHash: bundleHash,
            baseRevision: nextRevision,
            syncStatus: 'synced',
            lastSyncedHash: bundleHash,
            lastSyncedAt: syncedAt,
            updatedAt: syncedAt,
            conflictRemoteSnapshot: undefined,
          },
        });

        tx.set(wsRef, wsDocPayload);

        const docRef = doc(db, 'workspaces', workspaceId, 'documents', bundle.document.id);
        tx.set(
          docRef,
          stripUndefinedDeep({
            ...bundle.document,
            projectId: workspaceId,
          })
        );

        const activeDeckIds = bundle.decks.map((d) => d.id);
        const staleDeckIds = (existingData?.deckIds ?? []).filter(
          (id) => !activeDeckIds.includes(id)
        );
        for (const staleDeckId of staleDeckIds) {
          tx.delete(doc(db, 'workspaces', workspaceId, 'decks', staleDeckId));
        }

        for (const deck of bundle.decks) {
          const deckRef = doc(db, 'workspaces', workspaceId, 'decks', deck.id);
          tx.set(
            deckRef,
            stripUndefinedDeep({
              ...deck,
              projectId: workspaceId,
            })
          );
        }

        if (bundle.sourceMaterial) {
          const srcRef = doc(
            db,
            'workspaces',
            workspaceId,
            'sources',
            bundle.sourceMaterial.id
          );
          tx.set(
            srcRef,
            stripUndefinedDeep({
              ...bundle.sourceMaterial,
              projectId: workspaceId,
            })
          );
        }

        if (bundle.quizBank) {
          const qbRef = doc(
            db,
            'workspaces',
            workspaceId,
            'quizBanks',
            bundle.quizBank.id
          );
          tx.set(
            qbRef,
            stripUndefinedDeep({
              ...bundle.quizBank,
              projectId: workspaceId,
            })
          );
        }
      });

      if (conflictMeta && conflictData) {
        const remoteRecord = await readRemoteBundleFromSubcollections(
          db,
          workspaceId,
          conflictData
        );
        return {
          status: 'conflict',
          remoteMeta: remoteRecord.meta,
          remoteBundle: remoteRecord.bundle,
        };
      }

      return {
        status: 'ok',
        serverRevision: committedRevision,
        syncedAt,
        contentHash: bundleHash,
      };
    },

    async fetchUserAndSharedWorkspaces(uid) {
      const db = getDb();
      if (!db) return [];

      const wsCol = collection(db, 'workspaces');
      const [ownSnap, sharedSnap] = await Promise.all([
        getDocs(query(wsCol, where('ownerUid', '==', uid))),
        getDocs(query(wsCol, where('visibility', 'in', ['school_shared', 'published']))),
      ]);

      const merged = new Map<string, FirestoreWorkspaceDoc>();
      for (const snap of [...ownSnap.docs, ...sharedSnap.docs]) {
        merged.set(snap.id, snap.data() as FirestoreWorkspaceDoc);
      }

      const records: RemoteWorkspaceRecord[] = [];
      for (const [workspaceId, wsData] of merged.entries()) {
        records.push(await readRemoteBundleFromSubcollections(db, workspaceId, wsData));
      }
      return records;
    },

    async softDeleteRemoteWorkspace(workspaceId, uid, email, deletedAt) {
      const db = getDb();
      if (!db) throw new Error('Firestore není dostupné.');
      const wsRef = doc(db, 'workspaces', workspaceId);

      await runTransaction(db, async (tx) => {
        const snap = await tx.get(wsRef);
        if (!snap.exists()) return;
        const data = snap.data() as FirestoreWorkspaceDoc;
        const nextRevision = Number(data.serverRevision || 0) + 1;
        tx.set(
          wsRef,
          stripUndefinedDeep({
            ...data,
            ownerUid: data.ownerUid || uid,
            serverRevision: nextRevision,
            deletedAt,
            updatedAt: deletedAt,
            updatedByEmail: email.toLowerCase(),
            sync: {
              ...data.sync,
              baseRevision: nextRevision,
              deletedAt,
              updatedAt: deletedAt,
            },
          })
        );
      });
    },

    async pushPlan(plan, opts) {
      const db = getDb();
      if (!db) throw new Error('Firestore není dostupné.');
      const planRef = doc(db, 'plans', plan.id);
      const existingSnap = await getDoc(planRef);
      const existingOwner = existingSnap.exists()
        ? (existingSnap.data() as { ownerUid?: string }).ownerUid
        : undefined;
      const now = new Date().toISOString();
      await setDoc(
        planRef,
        stripUndefinedDeep({
          ...plan,
          ownerUid: existingOwner || opts.uid,
          updatedByEmail: opts.email.toLowerCase(),
          sync: {
            ...plan.sync,
            ownerUid: existingOwner || opts.uid,
            updatedAt: now,
            syncStatus: 'synced',
          },
        })
      );
    },

    async fetchPlans() {
      const db = getDb();
      if (!db) return [];
      const snap = await getDocs(collection(db, 'plans'));
      return snap.docs.map((d) => d.data() as CurriculumPlan);
    },
  };
}
