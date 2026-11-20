import { initializeApp } from 'firebase/app';
import { getAuth, GithubAuthProvider, signInWithPopup, signOut } from 'firebase/auth';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSy_dummy_api_key_for_build",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "krizik-prezenter.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "krizik-prezenter",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "krizik-prezenter.appspot.com",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "123456789",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:12345:web:67890"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

export const githubProvider = new GithubAuthProvider();
// Přidáme scope repo, abychom mohli nahrávat do GitHub Pages rovnou přes tento token
githubProvider.addScope('repo');

export const signInWithGithub = async () => {
  return await signInWithPopup(auth, githubProvider);
};

export const logout = () => signOut(auth);
