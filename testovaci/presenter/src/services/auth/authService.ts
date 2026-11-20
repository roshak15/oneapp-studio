import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { getFirebaseAuth } from './firebaseApp';

export interface TeacherUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
}

export type AuthStatus = 'guest' | 'authenticated';

function mapFirebaseUser(user: User | null): TeacherUser | null {
  if (!user) return null;
  return {
    uid: user.uid,
    email: user.email || '',
    displayName: user.displayName || user.email || 'Učitel',
    ...(user.photoURL ? { photoURL: user.photoURL } : {}),
  };
}

/**
 * Přihlásí se k odběru změn autentizace bez blokování startu aplikace.
 * Výchozí režim je vždy local-first host ('guest').
 */
export function subscribeToAuthState(
  onChange: (user: TeacherUser | null, status: AuthStatus) => void
): () => void {
  const auth = getFirebaseAuth();
  if (!auth) {
    onChange(null, 'guest');
    return () => {};
  }

  try {
    return onAuthStateChanged(
      auth,
      (firebaseUser) => {
        const mapped = mapFirebaseUser(firebaseUser);
        onChange(mapped, mapped ? 'authenticated' : 'guest');
      },
      () => {
        onChange(null, 'guest');
      }
    );
  } catch {
    onChange(null, 'guest');
    return () => {};
  }
}

/**
 * Odhlásí pouze aktivní relaci a smaže přechodný OAuth token.
 * NIKDY nevolá `window.location.reload()` a NIKDY nemaže IndexedDB ani lokální projekty.
 */
export async function logoutSessionOnly(): Promise<void> {
  const auth = getFirebaseAuth();
  if (auth) {
    try {
      await signOut(auth);
    } catch {
      /* offline nebo neinicializované Firebase Auth — pokračujeme bezpečně lokálně */
    }
  }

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
