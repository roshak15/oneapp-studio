import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import type { Auth, User, UserCredential } from 'firebase/auth';

import {
  createSchoolGoogleProvider,
  resolveGoogleRedirectResult,
  resolveStudentGoogleRedirectResult,
  signInStudentWithGoogleWorkspace,
  signInWithGoogleWorkspace,
  subscribeToAuthState,
  subscribeToStudentAuthState,
  verifyTeacherAllowlist,
  type AuthServiceDeps,
} from '../services/auth/authService';
import { useAuthSyncStore } from '../core/store/useAuthSyncStore';
import { useLibraryStore } from '../core/store/useLibraryStore';
import {
  createInMemoryStorageDriver,
  resetStorageClientForTests,
  setStorageDriverForTests,
} from '../services/storage/idbClient';
import { NotificationProvider } from '../shared/ui/notifications';
import { AppShell } from '../app/AppShell';
import { StudentShell } from '../app/StudentShell';
import { renderClientToHtml } from './testDomHelper';

function fakeUser(overrides: Partial<User> = {}): User {
  return {
    uid: 'uid-ryba',
    email: 'Adam.Ryba@skolakrizik.cz',
    displayName: 'Bc. Adam Ryba',
    emailVerified: true,
    ...overrides,
  } as unknown as User;
}

describe('Phase 3 Track A — Google Workspace SSO (@skolakrizik.cz)', () => {
  beforeEach(() => {
    setStorageDriverForTests(createInMemoryStorageDriver());
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetStorageClientForTests();
  });

  it('configures GoogleAuthProvider with hd: skolakrizik.cz and prompt: select_account', () => {
    const provider = createSchoolGoogleProvider();
    const customParams = (provider as unknown as { customParameters?: Record<string, string> })
      .customParameters;
    expect(customParams?.hd).toBe('skolakrizik.cz');
    expect(customParams?.prompt).toBe('select_account');
  });

  it('routes embedded browsers directly to signInWithRedirect and never calls signInWithPopup', async () => {
    const popupMock = vi.fn();
    const redirectMock = vi.fn().mockResolvedValue(undefined);
    const deps: AuthServiceDeps = {
      isConfigured: () => true,
      getAuth: () => ({} as Auth),
      isEmbedded: () => true,
      signInWithPopup: popupMock,
      signInWithRedirect: redirectMock,
    };

    const res = await signInWithGoogleWorkspace(undefined, deps);
    expect(res.status).toBe('redirect_started');
    expect(redirectMock).toHaveBeenCalledOnce();
    expect(popupMock).not.toHaveBeenCalled();
  });

  it('uses signInWithPopup on desktop, falls back to signInWithRedirect on auth/popup-blocked, and stays guest on popup-closed-by-user', async () => {
    const redirectMock = vi.fn().mockResolvedValue(undefined);
    const popupBlockedMock = vi.fn().mockRejectedValue({ code: 'auth/popup-blocked' });

    const resFallback = await signInWithGoogleWorkspace(undefined, {
      isConfigured: () => true,
      getAuth: () => ({} as Auth),
      isEmbedded: () => false,
      signInWithPopup: popupBlockedMock,
      signInWithRedirect: redirectMock,
    });
    expect(resFallback.status).toBe('redirect_started');
    expect(redirectMock).toHaveBeenCalledOnce();

    const popupClosedMock = vi.fn().mockRejectedValue({ code: 'auth/popup-closed-by-user' });
    const resCancelled = await signInWithGoogleWorkspace(undefined, {
      isConfigured: () => true,
      getAuth: () => ({} as Auth),
      isEmbedded: () => false,
      signInWithPopup: popupClosedMock,
      signInWithRedirect: vi.fn(),
    });
    expect(resCancelled.status).toBe('cancelled');
  });

  it('resolves redirect credentials via resolveGoogleRedirectResult and checks /teachers/{email}', async () => {
    const user = fakeUser({ email: 'Zbynek.Suchy@skolakrizik.cz', uid: 'uid-suchy' });
    const res = await resolveGoogleRedirectResult({
      isConfigured: () => true,
      getAuth: () => ({} as Auth),
      getRedirectResult: async () => ({ user } as UserCredential),
      fetchTeacherDoc: async (email) => ({
        exists: email === 'zbynek.suchy@skolakrizik.cz',
        data: { active: true, role: 'teacher' },
      }),
    });

    expect(res.error).toBeNull();
    expect(res.teacherVerified).toBe(true);
    expect(res.user?.email).toBe('zbynek.suchy@skolakrizik.cz');
    expect(res.user?.role).toBe('teacher');
  });

  it('supports multiple teachers in /teachers/{email}, rejects non-allowlisted or unverified accounts, and preserves IDB without reload', async () => {
    const driver = createInMemoryStorageDriver();
    setStorageDriverForTests(driver);
    const created = await useLibraryStore.getState().createEmptyLesson({ title: 'Lokální práce' });

    const signOutMock = vi.fn().mockResolvedValue(undefined);
    const allowlist = new Map([
      ['adam.ryba@skolakrizik.cz', { active: true, role: 'teacher' }],
      ['zbynek.suchy@skolakrizik.cz', { active: true, role: 'teacher' }],
      ['filip.hanel@skolakrizik.cz', { active: true, role: 'admin' }],
    ]);

    const fetchTeacherDoc = async (email: string) => {
      const rec = allowlist.get(email);
      return rec ? { exists: true, data: rec } : { exists: false };
    };

    const okRyba = await verifyTeacherAllowlist(
      fakeUser({ email: 'adam.ryba@skolakrizik.cz' }),
      { fetchTeacherDoc, signOut: signOutMock, getAuth: () => ({} as Auth) }
    );
    expect(okRyba).toEqual({ ok: true, role: 'teacher' });

    const rejectedUnverified = await verifyTeacherAllowlist(
      fakeUser({ email: 'adam.ryba@skolakrizik.cz', emailVerified: false }),
      { fetchTeacherDoc, signOut: signOutMock, getAuth: () => ({} as Auth) }
    );
    expect(rejectedUnverified.ok).toBe(false);
    if (!rejectedUnverified.ok) expect(rejectedUnverified.reason).toBe('unverified_email');

    const rejectedNotListed = await verifyTeacherAllowlist(
      fakeUser({ email: 'cizi.ucitel@skolakrizik.cz' }),
      { fetchTeacherDoc, signOut: signOutMock, getAuth: () => ({} as Auth) }
    );
    expect(rejectedNotListed.ok).toBe(false);
    expect(signOutMock).toHaveBeenCalled();

    // subscribeToAuthState rejection leaves IDB untouched
    let callbackRes: { status: string; error?: string } | null = null;
    subscribeToAuthState(
      (_user, status, meta) => {
        callbackRes = { status, error: meta?.error };
      },
      {
        isConfigured: () => true,
        getAuth: () => ({} as Auth),
        onAuthStateChanged: (_auth, next) => {
          next(fakeUser({ email: 'external@gmail.com' }));
          return () => {};
        },
        signOut: signOutMock,
        fetchTeacherDoc,
      }
    );

    await new Promise((r) => setTimeout(r, 15));
    expect(callbackRes).toEqual({
      status: 'guest',
      error: 'Přihlášení je povoleno pouze pro školní účty @skolakrizik.cz.',
    });
    const stillInIdb = await driver.loadWorkspaceBundle(created.workspace.id);
    expect(stillInIdb?.workspace.title).toBe('Lokální práce');
  });

  it('AppShell renders non-blocking embedded-browser banner with .oneapp.json export/import when guest in embedded browser', async () => {
    const html = await renderClientToHtml(
      createElement(
        NotificationProvider,
        null,
        createElement(
          MemoryRouter,
          { initialEntries: ['/library'] },
          createElement(AppShell)
        )
      ),
      {
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit/605.1.15 FBAN/FBAV',
        afterMount: () => {
          useAuthSyncStore.setState({
            authStatus: 'guest',
            user: null,
            isEmbeddedBrowser: true,
            embeddedBannerDismissed: false,
            syncBadge: 'saved_offline',
          });
        },
      }
    );

    expect(html).toContain('Otevřít přihlášení v systémovém prohlížeči');
    expect(html).toContain('Exportovat .oneapp.json');
    expect(html).toContain('Importovat .oneapp.json');
    expect(html).toContain('Pokusit se přihlásit (redirect)');
  });

  it('Student @skolakrizik.cz SSO succeeds without /teachers/{email} or signOut, while rejecting non-school/unverified accounts', async () => {
    const signOutMock = vi.fn().mockResolvedValue(undefined);
    const fetchTeacherMock = vi.fn();

    const studentUser = fakeUser({
      uid: 'stu-1',
      email: 'Karel.Novak@skolakrizik.cz',
      displayName: 'Karel Novák',
      emailVerified: true,
    });

    const okRes = await signInStudentWithGoogleWorkspace(undefined, {
      isConfigured: () => true,
      getAuth: () => ({} as Auth),
      isEmbedded: () => false,
      signInWithPopup: async () => ({ user: studentUser } as UserCredential),
      signOut: signOutMock,
      fetchTeacherDoc: fetchTeacherMock,
    });

    expect(okRes.status).toBe('authenticated');
    if (okRes.status === 'authenticated') {
      expect(okRes.user.email).toBe('karel.novak@skolakrizik.cz');
      expect(okRes.user.uid).toBe('stu-1');
    }
    expect(fetchTeacherMock).not.toHaveBeenCalled();
    expect(signOutMock).not.toHaveBeenCalled();

    // Redirect result for student
    const redirectRes = await resolveStudentGoogleRedirectResult({
      isConfigured: () => true,
      getAuth: () => ({} as Auth),
      getRedirectResult: async () => ({ user: studentUser } as UserCredential),
      signOut: signOutMock,
    });
    expect(redirectRes.error).toBeNull();
    expect(redirectRes.user?.email).toBe('karel.novak@skolakrizik.cz');
    expect(signOutMock).not.toHaveBeenCalled();

    // Non-school domain is rejected and signed out
    const gmailRes = await signInStudentWithGoogleWorkspace(undefined, {
      isConfigured: () => true,
      getAuth: () => ({} as Auth),
      isEmbedded: () => false,
      signInWithPopup: async () =>
        ({ user: fakeUser({ email: 'student@gmail.com', emailVerified: true }) } as UserCredential),
      signOut: signOutMock,
    });
    expect(gmailRes.status).toBe('rejected');
    expect(signOutMock).toHaveBeenCalledOnce();

    // Unverified @skolakrizik.cz is rejected and signed out
    signOutMock.mockClear();
    const unverifiedRes = await signInStudentWithGoogleWorkspace(undefined, {
      isConfigured: () => true,
      getAuth: () => ({} as Auth),
      isEmbedded: () => false,
      signInWithPopup: async () =>
        ({ user: fakeUser({ email: 'jan@skolakrizik.cz', emailVerified: false }) } as UserCredential),
      signOut: signOutMock,
    });
    expect(unverifiedRes.status).toBe('rejected');
    expect(signOutMock).toHaveBeenCalledOnce();

    // subscribeToStudentAuthState keeps verified student signed in without /teachers lookup
    let observedStudent: string | null = null;
    subscribeToStudentAuthState(
      (u) => {
        observedStudent = u?.email ?? null;
      },
      {
        isConfigured: () => true,
        getAuth: () => ({} as Auth),
        onAuthStateChanged: (_auth, next) => {
          next(studentUser);
          return () => {};
        },
        signOut: signOutMock,
      }
    );
    await new Promise((r) => setTimeout(r, 15));
    expect(observedStudent).toBe('karel.novak@skolakrizik.cz');
  });

  it('StudentShell initializes student auth listener without triggering teacher sync/outbox, and verifyTeacherAllowlist signs out on permission-denied', async () => {
    const reconcileSpy = vi.fn();
    useAuthSyncStore.setState({
      authStatus: 'guest',
      user: null,
      studentUser: null,
      studentAuthError: null,
      isTeacherVerified: false,
      reconcileAndSyncOnLogin: reconcileSpy,
    });

    const studentHtml = await renderClientToHtml(
      createElement(
        MemoryRouter,
        { initialEntries: ['/play'] },
        createElement(StudentShell)
      )
    );
    expect(studentHtml).toContain('Studentský portál');
    expect(reconcileSpy).not.toHaveBeenCalled();

    // P4.4: verifyTeacherAllowlist signs out on non-offline permission-denied, keeps session on offline
    const signOutMock = vi.fn().mockResolvedValue(undefined);
    const permDenied = await verifyTeacherAllowlist(fakeUser(), {
      getAuth: () => ({} as Auth),
      signOut: signOutMock,
      fetchTeacherDoc: async () => {
        const err = new Error('Missing or insufficient permissions');
        (err as { code?: string }).code = 'permission-denied';
        throw err;
      },
    });
    expect(permDenied.ok).toBe(false);
    if (!permDenied.ok) expect(permDenied.reason).toBe('not_allowlisted');
    expect(signOutMock).toHaveBeenCalledOnce();

    signOutMock.mockClear();
    const offlineErr = await verifyTeacherAllowlist(fakeUser(), {
      getAuth: () => ({} as Auth),
      signOut: signOutMock,
      fetchTeacherDoc: async () => {
        const err = new Error('Client is offline');
        (err as { code?: string }).code = 'unavailable';
        throw err;
      },
    });
    expect(offlineErr.ok).toBe(false);
    if (!offlineErr.ok) expect(offlineErr.reason).toBe('offline');
    expect(signOutMock).not.toHaveBeenCalled();
  });
});
