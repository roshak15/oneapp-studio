import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import type { Functions } from 'firebase/functions';

export const DUMMY_FIREBASE_API_KEY = 'AIzaSy_dummy_api_key_for_build';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || DUMMY_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'krizik-prezenter.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'krizik-prezenter',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'krizik-prezenter.appspot.com',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '123456789',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:12345:web:67890',
};

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedFirestore: Firestore | null = null;
let cachedFunctions: Functions | null = null;

export function isFirebaseConfigured(): boolean {
  const key = (import.meta.env.VITE_FIREBASE_API_KEY || firebaseConfig.apiKey || '').trim();
  return Boolean(key && key !== DUMMY_FIREBASE_API_KEY);
}

export function getFirebaseApp(): FirebaseApp | null {
  if (cachedApp) return cachedApp;
  try {
    const existing = getApps();
    cachedApp = existing.length > 0 ? existing[0] : initializeApp(firebaseConfig);
    return cachedApp;
  } catch {
    return null;
  }
}

export function getFirebaseAuth(): Auth | null {
  if (cachedAuth) return cachedAuth;
  try {
    const app = getFirebaseApp();
    if (!app) return null;
    cachedAuth = getAuth(app);
    return cachedAuth;
  } catch {
    return null;
  }
}

export function getFirebaseFirestore(): Firestore | null {
  if (cachedFirestore) return cachedFirestore;
  try {
    const app = getFirebaseApp();
    if (!app) return null;
    cachedFirestore = getFirestore(app);
    return cachedFirestore;
  } catch {
    return null;
  }
}

/**
 * Lazy-load Firebase Functions SDK only when needed (e.g. student quiz submission),
 * keeping initial bundle chunks lean.
 */
export async function getFirebaseFunctions(region = 'us-central1'): Promise<Functions | null> {
  if (cachedFunctions) return cachedFunctions;
  try {
    const app = getFirebaseApp();
    if (!app) return null;
    const { getFunctions } = await import('firebase/functions');
    cachedFunctions = getFunctions(app, region);
    return cachedFunctions;
  } catch {
    return null;
  }
}
