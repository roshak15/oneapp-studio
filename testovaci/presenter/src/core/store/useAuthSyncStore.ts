import { create } from 'zustand';
import type { SyncStatus } from '../types/workspace';
import { isEmbeddedBrowser, isOnline } from '../utils/browserEnv';
import {
  logoutSessionOnly,
  subscribeToAuthState,
  type AuthStatus,
  type TeacherUser,
} from '../../services/auth/authService';
import { getStorageBackendKind, getStorageClient } from '../../services/storage/idbClient';

export type SyncBadgeKind = 'local_draft' | 'saved_offline' | 'synced';

interface AuthSyncState {
  authStatus: AuthStatus;
  user: TeacherUser | null;
  syncBadge: SyncBadgeKind;
  syncStatus: SyncStatus;
  lastSavedAt: string | null;
  lastSyncedAt: string | null;
  pendingOutboxCount: number;
  isOnline: boolean;
  isEmbeddedBrowser: boolean;
  storageBackend: 'indexeddb' | 'memory';
  initEnvironmentListeners: () => () => void;
  setAuthSession: (user: TeacherUser | null, status?: AuthStatus) => void;
  logout: () => Promise<void>;
  setSyncBadge: (badge: SyncBadgeKind) => void;
  markSavedOffline: (savedAt: string) => void;
  setSyncStatus: (status: SyncStatus) => void;
  setStorageBackend: (kind: 'indexeddb' | 'memory') => void;
  refreshOutboxCount: () => Promise<void>;
}

export const useAuthSyncStore = create<AuthSyncState>((set) => ({
  authStatus: 'guest',
  user: null,
  syncBadge: 'local_draft',
  syncStatus: 'local',
  lastSavedAt: null,
  lastSyncedAt: null,
  pendingOutboxCount: 0,
  isOnline: isOnline(),
  isEmbeddedBrowser: isEmbeddedBrowser(),
  storageBackend: getStorageBackendKind(),

  initEnvironmentListeners: () => {
    set({
      isOnline: isOnline(),
      isEmbeddedBrowser: isEmbeddedBrowser(),
      storageBackend: getStorageBackendKind(),
    });

    const unsubAuth = subscribeToAuthState((user, authStatus) => {
      set({ user, authStatus });
    });

    const handleOnline = () => set({ isOnline: true });
    const handleOffline = () => set({ isOnline: false });

    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
    }

    return () => {
      unsubAuth();
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      }
    };
  },

  setAuthSession: (user, status) =>
    set({
      user,
      authStatus: status ?? (user ? 'authenticated' : 'guest'),
    }),

  logout: async () => {
    await logoutSessionOnly();
    set({
      authStatus: 'guest',
      user: null,
      syncBadge: 'saved_offline',
      syncStatus: 'local',
    });
  },

  setSyncBadge: (syncBadge) => set({ syncBadge }),

  markSavedOffline: (lastSavedAt) =>
    set((state) => ({
      lastSavedAt,
      syncBadge: state.syncStatus === 'synced' ? 'synced' : 'saved_offline',
    })),

  setSyncStatus: (syncStatus) =>
    set({
      syncStatus,
      syncBadge:
        syncStatus === 'synced'
          ? 'synced'
          : syncStatus === 'local'
            ? 'saved_offline'
            : 'local_draft',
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
