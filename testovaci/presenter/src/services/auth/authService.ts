import {
  GoogleAuthProvider,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
  type User,
  type UserCredential,
} from 'firebase/auth';
import { doc, getDoc, type Firestore } from 'firebase/firestore';
import { isEmbeddedBrowser } from '../../core/utils/browserEnv';
import {
  getFirebaseAuth,
  getFirebaseFirestore,
  isFirebaseConfigured,
} from './firebaseApp';

export const SCHOOL_DOMAIN = 'skolakrizik.cz';
export const REDIRECT_PENDING_KEY = 'oneapp_auth_redirect_pending';

export interface TeacherUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  emailVerified?: boolean;
  role?: 'teacher' | 'admin';
}

export interface StudentUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  emailVerified: boolean;
}

export type AuthStatus = 'guest' | 'authenticated';

export type AllowlistResult =
  | { ok: true; role: 'teacher' | 'admin' }
  | {
      ok: false;
      reason: 'invalid_domain' | 'unverified_email' | 'not_allowlisted' | 'offline';
      message: string;
    };

export interface AuthServiceDeps {
  getAuth?: () => Auth | null;
  getFirestore?: () => Firestore | null;
  isConfigured?: () => boolean;
  isEmbedded?: () => boolean;
  signInWithPopup?: (auth: Auth, provider: GoogleAuthProvider) => Promise<UserCredential>;
  signInWithRedirect?: (auth: Auth, provider: GoogleAuthProvider) => Promise<void>;
  getRedirectResult?: (auth: Auth) => Promise<UserCredential | null>;
  signOut?: (auth: Auth) => Promise<void>;
  onAuthStateChanged?: (
    auth: Auth,
    next: (user: User | null) => void,
    error?: (err: unknown) => void
  ) => () => void;
  fetchTeacherDoc?: (
    email: string
  ) => Promise<{ exists: boolean; data?: { active?: boolean; role?: string } }>;
}

export function isVerifiedSchoolEmail(
  email?: string | null,
  emailVerified?: boolean
): boolean {
  const normalized = (email || '').trim().toLowerCase();
  return Boolean(emailVerified && normalized.endsWith(`@${SCHOOL_DOMAIN}`));
}

export function createSchoolGoogleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({
    hd: SCHOOL_DOMAIN,
    prompt: 'select_account',
  });
  provider.addScope('email');
  provider.addScope('profile');
  return provider;
}

function mapFirebaseUser(
  user: User | null,
  role: 'teacher' | 'admin' = 'teacher'
): TeacherUser | null {
  if (!user) return null;
  const email = (user.email || '').trim().toLowerCase();
  return {
    uid: user.uid,
    email,
    displayName: user.displayName || email || 'Učitel',
    emailVerified: Boolean(user.emailVerified),
    role,
    ...(user.photoURL ? { photoURL: user.photoURL } : {}),
  };
}

function defaultFetchTeacherDoc(firestore: Firestore | null) {
  return async (email: string) => {
    if (!firestore) {
      const err = new Error('Firestore offline');
      (err as { code?: string }).code = 'unavailable';
      throw err;
    }
    const ref = doc(firestore, 'teachers', email);
    const snap = await getDoc(ref);
    return {
      exists: snap.exists(),
      data: snap.exists()
        ? (snap.data() as { active?: boolean; role?: string })
        : undefined,
    };
  };
}

function isOfflineFirestoreError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = String((err as { code?: unknown }).code || '').toLowerCase();
  const message = String((err as { message?: unknown }).message || '').toLowerCase();
  return (
    code === 'unavailable' ||
    code === 'failed-precondition' ||
    message.includes('offline') ||
    message.includes('network')
  );
}

export async function verifyTeacherAllowlist(
  user: User,
  deps?: AuthServiceDeps
): Promise<AllowlistResult> {
  const email = (user.email || '').trim().toLowerCase();
  if (!email.endsWith(`@${SCHOOL_DOMAIN}`)) {
    return {
      ok: false,
      reason: 'invalid_domain',
      message: `Přihlášení je povoleno pouze pro školní účty @${SCHOOL_DOMAIN}.`,
    };
  }
  if (!user.emailVerified) {
    return {
      ok: false,
      reason: 'unverified_email',
      message: 'Školní e-mail není ověřený.',
    };
  }

  const fetchDoc =
    deps?.fetchTeacherDoc ||
    defaultFetchTeacherDoc((deps?.getFirestore || getFirebaseFirestore)());

  try {
    const snap = await fetchDoc(email);
    if (!snap.exists || snap.data?.active !== true) {
      const auth = (deps?.getAuth || getFirebaseAuth)();
      if (auth) {
        try {
          await (deps?.signOut || signOut)(auth);
        } catch {
          /* ignore signOut errors */
        }
      }
      return {
        ok: false,
        reason: 'not_allowlisted',
        message: `Účet ${email} není aktivní v seznamu vyučujících (/teachers).`,
      };
    }

    const role = snap.data?.role === 'admin' ? 'admin' : 'teacher';
    return { ok: true, role };
  } catch (err) {
    if (isOfflineFirestoreError(err)) {
      return {
        ok: false,
        reason: 'offline',
        message: 'Offline režim — ověření seznamu učitelů vyčká na připojení.',
      };
    }
    const auth = (deps?.getAuth || getFirebaseAuth)();
    if (auth) {
      try {
        await (deps?.signOut || signOut)(auth);
      } catch {
        /* ignore signOut errors */
      }
    }
    return {
      ok: false,
      reason: 'not_allowlisted',
      message: `Ověření účtu ${email} se nezdařilo.`,
    };
  }
}

export type GoogleSignInResult =
  | { status: 'authenticated'; user: TeacherUser }
  | { status: 'redirect_started' }
  | { status: 'cancelled' }
  | { status: 'redirect_blocked'; message: string }
  | { status: 'rejected'; reason: string; message: string }
  | { status: 'error'; message: string };

function setRedirectPendingFlag(): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(REDIRECT_PENDING_KEY, '1');
    }
  } catch {
    /* ignore */
  }
}

function clearRedirectPendingFlag(): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(REDIRECT_PENDING_KEY);
    }
  } catch {
    /* ignore */
  }
}

export async function signInWithGoogleWorkspace(
  options?: { forceRedirect?: boolean },
  deps?: AuthServiceDeps
): Promise<GoogleSignInResult> {
  const configured = (deps?.isConfigured || isFirebaseConfigured)();
  if (!configured) {
    return { status: 'error', message: 'Firebase není nakonfigurováno.' };
  }

  const auth = (deps?.getAuth || getFirebaseAuth)();
  if (!auth) {
    return { status: 'error', message: 'Firebase Auth není dostupné.' };
  }

  const provider = createSchoolGoogleProvider();
  const embedded = (deps?.isEmbedded || isEmbeddedBrowser)();
  const doRedirect = deps?.signInWithRedirect || signInWithRedirect;
  const doPopup = deps?.signInWithPopup || signInWithPopup;

  const tryRedirect = async (): Promise<GoogleSignInResult> => {
    setRedirectPendingFlag();
    try {
      await doRedirect(auth, provider);
      return { status: 'redirect_started' };
    } catch (err) {
      clearRedirectPendingFlag();
      return {
        status: 'redirect_blocked',
        message:
          err instanceof Error
            ? err.message
            : 'Přihlášení přesměrováním bylo v tomto prohlížeči zablokováno.',
      };
    }
  };

  if (embedded || options?.forceRedirect) {
    return tryRedirect();
  }

  try {
    const credential = await doPopup(auth, provider);
    const allow = await verifyTeacherAllowlist(credential.user, deps);
    if (!allow.ok && allow.reason !== 'offline') {
      return { status: 'rejected', reason: allow.reason, message: allow.message };
    }
    const role = allow.ok ? allow.role : 'teacher';
    const mapped = mapFirebaseUser(credential.user, role);
    if (!mapped) {
      return { status: 'error', message: 'Nepodařilo se načíst profil učitele.' };
    }
    return { status: 'authenticated', user: mapped };
  } catch (err) {
    const code =
      err && typeof err === 'object' ? String((err as { code?: unknown }).code || '') : '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      return tryRedirect();
    }
    if (
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request'
    ) {
      return { status: 'cancelled' };
    }
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Přihlášení přes Google selhalo.',
    };
  }
}

export async function resolveGoogleRedirectResult(
  deps?: AuthServiceDeps
): Promise<{ user: TeacherUser | null; error: string | null; teacherVerified: boolean }> {
  const configured = (deps?.isConfigured || isFirebaseConfigured)();
  if (!configured) {
    return { user: null, error: null, teacherVerified: false };
  }
  const auth = (deps?.getAuth || getFirebaseAuth)();
  if (!auth) {
    return { user: null, error: null, teacherVerified: false };
  }

  try {
    const res = await (deps?.getRedirectResult || getRedirectResult)(auth);
    clearRedirectPendingFlag();
    if (!res?.user) {
      return { user: null, error: null, teacherVerified: false };
    }
    const allow = await verifyTeacherAllowlist(res.user, deps);
    if (!allow.ok) {
      if (allow.reason === 'offline') {
        return {
          user: mapFirebaseUser(res.user, 'teacher'),
          error: null,
          teacherVerified: false,
        };
      }
      return { user: null, error: allow.message, teacherVerified: false };
    }
    return {
      user: mapFirebaseUser(res.user, allow.role),
      error: null,
      teacherVerified: true,
    };
  } catch (err) {
    clearRedirectPendingFlag();
    return {
      user: null,
      error: err instanceof Error ? err.message : 'Dokončení přihlášení selhalo.',
      teacherVerified: false,
    };
  }
}

/**
 * Přihlásí se k odběru změn autentizace bez blokování startu aplikace.
 * Výchozí režim je vždy local-first host ('guest').
 */
export function subscribeToAuthState(
  onChange: (
    user: TeacherUser | null,
    status: AuthStatus,
    meta?: { error?: string; teacherVerified?: boolean }
  ) => void,
  deps?: AuthServiceDeps
): () => void {
  const configured = (deps?.isConfigured || isFirebaseConfigured)();
  if (!configured) {
    onChange(null, 'guest', { teacherVerified: false });
    return () => {};
  }

  const auth = (deps?.getAuth || getFirebaseAuth)();
  if (!auth) {
    onChange(null, 'guest', { teacherVerified: false });
    return () => {};
  }

  const subscribe = deps?.onAuthStateChanged || onAuthStateChanged;
  let active = true;

  try {
    const unsub = subscribe(
      auth,
      (firebaseUser) => {
        if (!active) return;
        if (!firebaseUser) {
          onChange(null, 'guest', { teacherVerified: false });
          return;
        }

        void (async () => {
          const allow = await verifyTeacherAllowlist(firebaseUser, deps);
          if (!active) return;

          if (!allow.ok) {
            if (allow.reason === 'offline') {
              onChange(mapFirebaseUser(firebaseUser, 'teacher'), 'authenticated', {
                teacherVerified: false,
              });
              return;
            }
            if (allow.reason === 'invalid_domain' || allow.reason === 'unverified_email') {
              try {
                await (deps?.signOut || signOut)(auth);
              } catch {
                /* ignore */
              }
            }
            if (!active) return;
            onChange(null, 'guest', {
              error: allow.message,
              teacherVerified: false,
            });
            return;
          }

          onChange(mapFirebaseUser(firebaseUser, allow.role), 'authenticated', {
            teacherVerified: true,
          });
        })();
      },
      () => {
        if (!active) return;
        onChange(null, 'guest', { teacherVerified: false });
      }
    );

    return () => {
      active = false;
      unsub();
    };
  } catch {
    onChange(null, 'guest', { teacherVerified: false });
    return () => {};
  }
}

export async function getCurrentIdToken(
  forceRefresh = false,
  deps?: AuthServiceDeps
): Promise<string | null> {
  const auth = (deps?.getAuth || getFirebaseAuth)();
  const currentUser = auth?.currentUser;
  if (!currentUser) return null;
  try {
    return await currentUser.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

function mapFirebaseStudentUser(user: User | null): StudentUser | null {
  if (!user) return null;
  const email = (user.email || '').trim().toLowerCase();
  return {
    uid: user.uid,
    email,
    displayName: user.displayName || email || 'Student',
    emailVerified: Boolean(user.emailVerified),
    ...(user.photoURL ? { photoURL: user.photoURL } : {}),
  };
}

export type StudentSignInResult =
  | { status: 'authenticated'; user: StudentUser }
  | { status: 'redirect_started' }
  | { status: 'cancelled' }
  | { status: 'redirect_blocked'; message: string }
  | { status: 'rejected'; reason: 'invalid_domain' | 'unverified_email'; message: string }
  | { status: 'error'; message: string };

async function validateAndMapStudentUser(
  user: User,
  auth: Auth,
  deps?: AuthServiceDeps
): Promise<
  | { ok: true; user: StudentUser }
  | { ok: false; reason: 'invalid_domain' | 'unverified_email'; message: string }
> {
  const email = (user.email || '').trim().toLowerCase();
  if (!email.endsWith(`@${SCHOOL_DOMAIN}`)) {
    try {
      await (deps?.signOut || signOut)(auth);
    } catch {
      /* ignore signOut errors */
    }
    return {
      ok: false,
      reason: 'invalid_domain',
      message: `Přihlášení je povoleno pouze pro školní účty @${SCHOOL_DOMAIN}.`,
    };
  }
  if (!user.emailVerified) {
    try {
      await (deps?.signOut || signOut)(auth);
    } catch {
      /* ignore signOut errors */
    }
    return {
      ok: false,
      reason: 'unverified_email',
      message: 'Školní e-mail není ověřený.',
    };
  }
  const mapped = mapFirebaseStudentUser(user);
  if (!mapped) {
    return {
      ok: false,
      reason: 'invalid_domain',
      message: 'Nepodařilo se načíst školní profil studenta.',
    };
  }
  return { ok: true, user: mapped };
}

/**
 * Přihlášení studenta školním Google Workspace účtem (`@skolakrizik.cz`) pro zkouškové kvízy.
 * Na rozdíl od `signInWithGoogleWorkspace` nevyžaduje záznam v `/teachers/{email}` a neodhlásí studenta.
 */
export async function signInStudentWithGoogleWorkspace(
  options?: { forceRedirect?: boolean },
  deps?: AuthServiceDeps
): Promise<StudentSignInResult> {
  const configured = (deps?.isConfigured || isFirebaseConfigured)();
  if (!configured) {
    return { status: 'error', message: 'Firebase není nakonfigurováno.' };
  }

  const auth = (deps?.getAuth || getFirebaseAuth)();
  if (!auth) {
    return { status: 'error', message: 'Firebase Auth není dostupné.' };
  }

  const provider = createSchoolGoogleProvider();
  const embedded = (deps?.isEmbedded || isEmbeddedBrowser)();
  const doRedirect = deps?.signInWithRedirect || signInWithRedirect;
  const doPopup = deps?.signInWithPopup || signInWithPopup;

  const tryRedirect = async (): Promise<StudentSignInResult> => {
    setRedirectPendingFlag();
    try {
      await doRedirect(auth, provider);
      return { status: 'redirect_started' };
    } catch (err) {
      clearRedirectPendingFlag();
      return {
        status: 'redirect_blocked',
        message:
          err instanceof Error
            ? err.message
            : 'Přihlášení přesměrováním bylo v tomto prohlížeči zablokováno.',
      };
    }
  };

  if (embedded || options?.forceRedirect) {
    return tryRedirect();
  }

  try {
    const credential = await doPopup(auth, provider);
    const verified = await validateAndMapStudentUser(credential.user, auth, deps);
    if (!verified.ok) {
      return { status: 'rejected', reason: verified.reason, message: verified.message };
    }
    return { status: 'authenticated', user: verified.user };
  } catch (err) {
    const code =
      err && typeof err === 'object' ? String((err as { code?: unknown }).code || '') : '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      return tryRedirect();
    }
    if (
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request'
    ) {
      return { status: 'cancelled' };
    }
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Přihlášení přes Google selhalo.',
    };
  }
}

export async function resolveStudentGoogleRedirectResult(
  deps?: AuthServiceDeps
): Promise<{ user: StudentUser | null; error: string | null }> {
  const configured = (deps?.isConfigured || isFirebaseConfigured)();
  if (!configured) {
    return { user: null, error: null };
  }
  const auth = (deps?.getAuth || getFirebaseAuth)();
  if (!auth) {
    return { user: null, error: null };
  }

  try {
    const res = await (deps?.getRedirectResult || getRedirectResult)(auth);
    clearRedirectPendingFlag();
    if (!res?.user) {
      return { user: null, error: null };
    }
    const verified = await validateAndMapStudentUser(res.user, auth, deps);
    if (!verified.ok) {
      return { user: null, error: verified.message };
    }
    return { user: verified.user, error: null };
  } catch (err) {
    clearRedirectPendingFlag();
    return {
      user: null,
      error: err instanceof Error ? err.message : 'Dokončení přihlášení selhalo.',
    };
  }
}

export function subscribeToStudentAuthState(
  onChange: (user: StudentUser | null, meta?: { error?: string }) => void,
  deps?: AuthServiceDeps
): () => void {
  const configured = (deps?.isConfigured || isFirebaseConfigured)();
  if (!configured) {
    onChange(null);
    return () => {};
  }

  const auth = (deps?.getAuth || getFirebaseAuth)();
  if (!auth) {
    onChange(null);
    return () => {};
  }

  const subscribe = deps?.onAuthStateChanged || onAuthStateChanged;
  let active = true;

  try {
    const unsub = subscribe(
      auth,
      (firebaseUser) => {
        if (!active) return;
        if (!firebaseUser) {
          onChange(null);
          return;
        }
        void (async () => {
          const verified = await validateAndMapStudentUser(firebaseUser, auth, deps);
          if (!active) return;
          if (!verified.ok) {
            onChange(null, { error: verified.message });
            return;
          }
          onChange(verified.user);
        })();
      },
      () => {
        if (!active) return;
        onChange(null);
      }
    );

    return () => {
      active = false;
      unsub();
    };
  } catch {
    onChange(null);
    return () => {};
  }
}

/**
 * Odhlásí pouze aktivní relaci a smaže přechodný OAuth token.
 * NIKDY nevolá `window.location.reload()` a NIKDY nemaže IndexedDB ani lokální projekty.
 */
export async function logoutSessionOnly(deps?: AuthServiceDeps): Promise<void> {
  const auth = (deps?.getAuth || getFirebaseAuth)();
  if (auth) {
    try {
      await (deps?.signOut || signOut)(auth);
    } catch {
      /* offline nebo neinicializované Firebase Auth — pokračujeme bezpečně lokálně */
    }
  }

  clearRedirectPendingFlag();

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem('GITHUB_OAUTH_TOKEN');
    }
  } catch {
    /* ignore */
  }
}

/**
 * Dynamicky vypočítá iniciály učitele podle zobrazovaného jména nebo e-mailu.
 * Nikdy nevrací hardcoded hodnoty konkrétní osoby.
 */
export function getProfileInitials(displayName?: string, email?: string): string {
  const name = (displayName || '').trim();
  if (name) {
    const parts = name.split(/\s+/).filter(Boolean);
    const meaningful = parts.filter(
      (part) => !/^(mgr\.|ing\.|bc\.|phd\.|ph\.d\.|rn\.dr\.|paeddr\.)$/i.test(part)
    );
    const source = meaningful.length > 0 ? meaningful : parts;
    if (source.length >= 2) {
      return `${source[0][0]}${source[source.length - 1][0]}`.toUpperCase();
    }
    if (source.length === 1) {
      return source[0].slice(0, 2).toUpperCase();
    }
  }

  const mail = (email || '').trim();
  if (mail) {
    const localPart = mail.split('@')[0] || mail;
    const segments = localPart.split(/[._-]+/).filter(Boolean);
    if (segments.length >= 2) {
      return `${segments[0][0]}${segments[1][0]}`.toUpperCase();
    }
    return localPart.slice(0, 2).toUpperCase();
  }

  return 'U';
}
