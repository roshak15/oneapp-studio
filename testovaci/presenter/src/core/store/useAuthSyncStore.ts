import { create } from 'zustand';
import type { SyncStatus } from '../types/workspace';
import { isEmbeddedBrowser, isOnline } from '../utils/browserEnv';
import {
  logoutSessionOnly,
  resolveGoogleRedirectResult,
  resolveStudentGoogleRedirectResult,
  signInStudentWithGoogleWorkspace,
  signInWithGoogleWorkspace,
  subscribeToAuthState,
  subscribeToStudentAuthState,
  type AuthStatus,
  type StudentUser,
  type TeacherUser,
} from '../../services/auth/authService';
import { getStorageBackendKind, getStorageClient } from '../../services/storage/idbClient';
import { createFirestoreSyncTransport } from '../../services/sync/firestoreAdapter';
import { reconcileGuestWorkspace } from '../../services/sync/mergeEngine';
import {
  SyncOutboxProcessor,
  type SyncAuthContextProvider,
} from '../../services/sync/syncOutboxProcessor';

export type SyncBadgeKind =
  | 'local_draft'
  | 'saved_offline'
  | 'syncing'
  | 'synced'
  | 'conflict';

interface AuthSyncState {
  authStatus: AuthStatus;
  user: TeacherUser | null;
  isTeacherVerified: boolean;
  authError: string | null;
  isSigningIn: boolean;
  studentUser: StudentUser | null;
  studentAuthError: string | null;
  isStudentSigningIn: boolean;
  syncBadge: SyncBadgeKind;
  syncStatus: SyncStatus;
  lastSavedAt: string | null;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
  pendingOutboxCount: number;
  isOnline: boolean;
  isEmbeddedBrowser: boolean;
  embeddedBannerDismissed: boolean;
  storageBackend: 'indexeddb' | 'memory';
  initEnvironmentListeners: () => () => void;
  initStudentAuthListeners: () => () => void;
  setAuthSession: (
    user: TeacherUser | null,
    status?: AuthStatus,
    options?: { teacherVerified?: boolean }
  ) => void;
  signInWithSchoolGoogle: (options?: { forceRedirect?: boolean }) => Promise<void>;
  signInStudentSchoolGoogle: (options?: { forceRedirect?: boolean }) => Promise<void>;
  dismissAuthError: () => void;
  dismissStudentAuthError: () => void;
  dismissEmbeddedBanner: () => void;
  triggerSyncNow: () => Promise<void>;
  reconcileAndSyncOnLogin: (user: TeacherUser) => Promise<void>;
  logout: () => Promise<void>;
  setSyncBadge: (badge: SyncBadgeKind) => void;
  markSavedOffline: (savedAt: string) => void;
  setSyncStatus: (status: SyncStatus) => void;
  setStorageBackend: (kind: 'indexeddb' | 'memory') => void;
  refreshOutboxCount: () => Promise<void>;
}

let sharedOutboxProcessor: SyncOutboxProcessor | null = null;
let reconciledSessionKey: string | null = null;

function mapSyncStatusToBadge(syncStatus: SyncStatus): SyncBadgeKind {
  switch (syncStatus) {
    case 'synced':
      return 'synced';
    case 'syncing':
      return 'syncing';
    case 'conflict':
      return 'conflict';
    case 'local':
    default:
      return 'saved_offline';
  }
}

async function notifyWorkspaceStoresRefreshed(targetWorkspaceId?: string): Promise<void> {
  try {
    const [{ useLibraryStore }, { useWorkspaceStore }] = await Promise.all([
      import('./useLibraryStore'),
      import('./useWorkspaceStore'),
    ]);
    await useLibraryStore.getState().loadLibrary();
    const wsStore = useWorkspaceStore.getState();
    if (
      wsStore.activeWorkspaceId &&
      (!targetWorkspaceId || wsStore.activeWorkspaceId === targetWorkspaceId)
    ) {
      await wsStore.refreshActiveWorkspaceFromStorage();
    }
  } catch {
    /* ignore in isolated unit tests */
  }
}

export function getOutboxProcessorInstance(): SyncOutboxProcessor {
  if (!sharedOutboxProcessor) {
    const authProvider: SyncAuthContextProvider = {
      isAuthenticatedTeacher: () => {
        const s = useAuthSyncStore.getState();
        return s.authStatus === 'authenticated' && s.isTeacherVerified && Boolean(s.user);
      },
      getUser: () => {
        const u = useAuthSyncStore.getState().user;
        return u ? { uid: u.uid, email: u.email } : null;
      },
      isOnline: () => useAuthSyncStore.getState().isOnline,
    };

    sharedOutboxProcessor = new SyncOutboxProcessor(
      getStorageClient,
      createFirestoreSyncTransport(),
      authProvider,
      {
        onCountChanged: (pendingOutboxCount) => {
          useAuthSyncStore.setState({ pendingOutboxCount });
        },
        onSynced: (lastSyncedAt) => {
          useAuthSyncStore.setState({
            lastSyncedAt,
            lastSyncError: null,
            syncStatus: 'synced',
            syncBadge: 'synced',
          });
        },
        onConflict: () => {
          useAuthSyncStore.setState({
            syncStatus: 'conflict',
            syncBadge: 'conflict',
          });
        },
        onError: (lastSyncError) => {
          useAuthSyncStore.setState({ lastSyncError });
        },
        onWorkspaceUpdated: (workspaceId) => {
          void notifyWorkspaceStoresRefreshed(workspaceId);
        },
      }
    );
  }
  return sharedOutboxProcessor;
}

export const useAuthSyncStore = create<AuthSyncState>((set, get) => ({
  authStatus: 'guest',
  user: null,
  isTeacherVerified: false,
  authError: null,
  isSigningIn: false,
  studentUser: null,
  studentAuthError: null,
  isStudentSigningIn: false,
  syncBadge: 'local_draft',
  syncStatus: 'local',
  lastSavedAt: null,
  lastSyncedAt: null,
  lastSyncError: null,
  pendingOutboxCount: 0,
  isOnline: isOnline(),
  isEmbeddedBrowser: isEmbeddedBrowser(),
  embeddedBannerDismissed: false,
  storageBackend: getStorageBackendKind(),

  initEnvironmentListeners: () => {
    set({
      isOnline: isOnline(),
      isEmbeddedBrowser: isEmbeddedBrowser(),
      storageBackend: getStorageBackendKind(),
    });

    const processor = getOutboxProcessorInstance();
    void get().refreshOutboxCount();

    void resolveGoogleRedirectResult().then((res) => {
      if (res.error) {
        set({ authError: res.error });
      }
      if (res.user) {
        set({
          user: res.user,
          authStatus: 'authenticated',
          isTeacherVerified: res.teacherVerified,
          authError: null,
        });
        if (res.teacherVerified) {
          void get().reconcileAndSyncOnLogin(res.user);
        }
      }
    });

    const unsubAuth = subscribeToAuthState((user, authStatus, meta) => {
      const teacherVerified = Boolean(meta?.teacherVerified);
      set({
        user,
        authStatus,
        isTeacherVerified: teacherVerified,
        ...(meta?.error ? { authError: meta.error } : {}),
      });

      if (authStatus === 'authenticated' && user && teacherVerified) {
        void get().reconcileAndSyncOnLogin(user);
      } else if (authStatus === 'guest') {
        reconciledSessionKey = null;
      }
    });

    const handleOnline = () => {
      set({ isOnline: true });
      if (get().authStatus === 'authenticated' && get().isTeacherVerified) {
        void processor.drainOutbox();
      }
    };
    const handleOffline = () => set({ isOnline: false });

    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
    }

    return () => {
      unsubAuth();
      processor.clearScheduledDrain();
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      }
    };
  },

  initStudentAuthListeners: () => {
    set({
      isOnline: isOnline(),
      isEmbeddedBrowser: isEmbeddedBrowser(),
    });

    void resolveStudentGoogleRedirectResult().then((res) => {
      if (res.error) {
        set({ studentAuthError: res.error });
      }
      if (res.user) {
        set({
          studentUser: res.user,
          studentAuthError: null,
        });
      }
    });

    const unsubStudent = subscribeToStudentAuthState((studentUser, meta) => {
      set({
        studentUser,
        ...(meta?.error
          ? { studentAuthError: meta.error }
          : studentUser
            ? { studentAuthError: null }
            : {}),
      });
    });

    return () => {
      unsubStudent();
    };
  },

  setAuthSession: (user, status, options) => {
    const resolvedStatus = status ?? (user ? 'authenticated' : 'guest');
    const teacherVerified =
      options?.teacherVerified ?? (resolvedStatus === 'authenticated' && Boolean(user));
    set({
      user,
      authStatus: resolvedStatus,
      isTeacherVerified: teacherVerified,
    });
  },

  signInWithSchoolGoogle: async (options) => {
    set({ isSigningIn: true, authError: null });
    try {
      const result = await signInWithGoogleWorkspace(options);
      if (result.status === 'authenticated') {
        set({
          user: result.user,
          authStatus: 'authenticated',
          isTeacherVerified: true,
          authError: null,
        });
        await get().reconcileAndSyncOnLogin(result.user);
      } else if (result.status === 'rejected' || result.status === 'error' || result.status === 'redirect_blocked') {
        set({ authError: result.message });
      }
    } finally {
      set({ isSigningIn: false });
    }
  },

  signInStudentSchoolGoogle: async (options) => {
    set({ isStudentSigningIn: true, studentAuthError: null });
    try {
      const result = await signInStudentWithGoogleWorkspace(options);
      if (result.status === 'authenticated') {
        set({
          studentUser: result.user,
          studentAuthError: null,
        });
      } else if (
        result.status === 'rejected' ||
        result.status === 'error' ||
        result.status === 'redirect_blocked'
      ) {
        set({ studentAuthError: result.message });
      }
    } finally {
      set({ isStudentSigningIn: false });
    }
  },

  dismissAuthError: () => set({ authError: null }),

  dismissStudentAuthError: () => set({ studentAuthError: null }),

  dismissEmbeddedBanner: () => set({ embeddedBannerDismissed: true }),

  reconcileAndSyncOnLogin: async (user) => {
    const sessionKey = `${user.uid}:${user.email}`;
    if (reconciledSessionKey === sessionKey) return;
    reconciledSessionKey = sessionKey;

    try {
      set({ syncStatus: 'syncing', syncBadge: 'syncing', lastSyncError: null });
      const transport = createFirestoreSyncTransport();
      const summary = await reconcileGuestWorkspace(user.uid, user.email, {
        displayName: user.displayName,
        transport,
      });

      const processor = getOutboxProcessorInstance();
      const drainRes = await processor.drainOutbox({ ignoreBackoff: true });

      const hasConflict = summary.conflictsCount > 0 || drainRes.conflicts > 0;
      const now = new Date().toISOString();
      await get().refreshOutboxCount();
      const pendingCount = get().pendingOutboxCount;

      if (hasConflict) {
        set({ syncStatus: 'conflict', syncBadge: 'conflict' });
      } else if (pendingCount === 0) {
        set({ syncStatus: 'synced', syncBadge: 'synced', lastSyncedAt: now });
      } else {
        set({ syncStatus: 'syncing', syncBadge: 'syncing' });
      }

      await notifyWorkspaceStoresRefreshed();
    } catch (err) {
      reconciledSessionKey = null;
      const msg = err instanceof Error ? err.message : String(err);
      set({
        lastSyncError: msg,
        syncStatus: 'local',
        syncBadge: 'saved_offline',
      });
    }
  },

  triggerSyncNow: async () => {
    const s = get();
    if (s.authStatus !== 'authenticated' || !s.isTeacherVerified || !s.user) {
      return;
    }
    set({ syncStatus: 'syncing', syncBadge: 'syncing', lastSyncError: null });
    try {
      const processor = getOutboxProcessorInstance();
      const res = await processor.drainOutbox({ ignoreBackoff: true });
      await get().refreshOutboxCount();
      if (res.conflicts > 0) {
        set({ syncStatus: 'conflict', syncBadge: 'conflict' });
      } else if (get().pendingOutboxCount === 0 && res.failed === 0) {
        set({
          syncStatus: 'synced',
          syncBadge: 'synced',
          lastSyncedAt: new Date().toISOString(),
        });
      } else {
        set({ syncStatus: 'local', syncBadge: 'saved_offline' });
      }
      await notifyWorkspaceStoresRefreshed();
    } catch (err) {
      set({
        lastSyncError: err instanceof Error ? err.message : String(err),
        syncStatus: 'local',
        syncBadge: 'saved_offline',
      });
    }
  },

  logout: async () => {
    reconciledSessionKey = null;
    await logoutSessionOnly();
    set({
      authStatus: 'guest',
      user: null,
      isTeacherVerified: false,
      authError: null,
      studentUser: null,
      studentAuthError: null,
      lastSyncError: null,
      syncBadge: 'saved_offline',
      syncStatus: 'local',
    });
  },

  setSyncBadge: (syncBadge) => set({ syncBadge }),

  markSavedOffline: (lastSavedAt) =>
    set((state) => ({
      lastSavedAt,
      syncBadge:
        state.syncStatus === 'synced'
          ? 'synced'
          : state.syncStatus === 'conflict'
            ? 'conflict'
            : 'saved_offline',
    })),

  setSyncStatus: (syncStatus) =>
    set({
      syncStatus,
      syncBadge: mapSyncStatusToBadge(syncStatus),
    }),

  setStorageBackend: (storageBackend) => set({ storageBackend }),

  refreshOutboxCount: async () => {
    try {
      const client = await getStorageClient();
      const outbox = await client.listOutbox();
      set({
        pendingOutboxCount: outbox.length,
        storageBackend: client.kind,
      });
    } catch {
      /* ignore */
    }
  },
}));
