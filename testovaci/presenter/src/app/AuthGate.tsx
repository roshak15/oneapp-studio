import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, User, GithubAuthProvider } from 'firebase/auth';
import { auth, signInWithGithub, logout } from '../services/auth/firebase';

const ALLOWED_GITHUB_USERNAME = import.meta.env.VITE_GITHUB_PAGES_OWNER || 'filiphanel-art';

export const AuthGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        const userInfo = (currentUser as unknown as { reloadUserInfo?: { screenName?: string } })?.reloadUserInfo;
        const screenName = userInfo?.screenName || currentUser.displayName;
        if (!screenName || screenName.toLowerCase() !== ALLOWED_GITHUB_USERNAME.toLowerCase()) {
          await logout();
          setUser(null);
          setError(`Přístup odepřen. Účet ${screenName || 'neznámý'} nemá oprávnění.`);
          setLoading(false);
          return;
        }
      }
      setUser(currentUser);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  const handleLogin = async () => {
    try {
      setError(null);
      setLoading(true);
      const result = await signInWithGithub();
      
      const userInfo = (result.user as unknown as { reloadUserInfo?: { screenName?: string } })?.reloadUserInfo;
      const screenName = userInfo?.screenName || result.user.displayName;
      
      if (!screenName || screenName.toLowerCase() !== ALLOWED_GITHUB_USERNAME.toLowerCase()) {
         await logout();
         setUser(null);
         setError(`Přístup odepřen. Účet ${screenName || 'neznámý'} nemá oprávnění.`);
         setLoading(false);
      } else {
         const credential = GithubAuthProvider.credentialFromResult(result);
         if (credential?.accessToken) {
           localStorage.setItem('GITHUB_OAUTH_TOKEN', credential.accessToken);
         }
         setUser(result.user);
         setLoading(false);
      }
    } catch (e: unknown) {
      const errMsg = e instanceof Error ? e.message : 'Chyba při přihlašování';
      setError(errMsg);
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-main)] text-[var(--text-primary)]">
        <div className="animate-pulse">Ověřování přístupu...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-[var(--bg-main)] text-[var(--text-primary)] p-4">
         <h1 className="text-3xl font-bold mb-4">Křižík Prezenter</h1>
         <p className="mb-8 text-[var(--text-secondary)]">Přístup povolen pouze pro ověřeného uživatele (sso na github {ALLOWED_GITHUB_USERNAME}).</p>
         <button onClick={handleLogin} className="px-6 py-3 bg-[var(--primary)] text-white rounded-lg font-bold shadow-lg hover:opacity-90">
            Přihlásit se přes GitHub
         </button>
         {error && <p className="text-red-500 mt-6 max-w-md text-center">{error}</p>}
      </div>
    );
  }

  return <>{children}</>;
};
