/**
 * Tenká kompatibilní vrstva nad `firebaseApp.ts` a `authService.ts`.
 * Odstraněn blokující GitHub OAuth `signInWithPopup` se scope `repo` — aplikace
 * startuje v local-first režimu hosta bez `<AuthGate>`.
 */
import { getFirebaseApp, getFirebaseAuth } from './firebaseApp';
import { logoutSessionOnly } from './authService';

export const app = getFirebaseApp();
export const auth = getFirebaseAuth();
export const logout = logoutSessionOnly;
