import React, { StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { ErrorBoundary } from './ErrorBoundary.tsx';
import { AuthGate } from './components/AuthGate.tsx';

// Auto-recovery při aktualizaci aplikace na serveru (nové hashe chunků)
window.addEventListener('vite:preloadError', () => {
  console.warn('Detekována nová verze aplikace na serveru, obnovuji stránku...');
  const reloadKey = 'spse_last_chunk_preload_reload';
  const lastReload = sessionStorage.getItem(reloadKey);
  const now = Date.now();
  if (!lastReload || now - Number(lastReload) > 10000) {
    sessionStorage.setItem(reloadKey, String(now));
    window.location.reload();
  }
});

// Lazy load hlavní aplikace zajistí, že se API klíče a zbytek aplikace nestáhnou 
// klientovi dřív, než projde přihlášením přes GitHub SSO.
// eslint-disable-next-line react-refresh/only-export-components
const App = React.lazy(() => import('./App.tsx'));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <AuthGate>
        <Suspense fallback={
          <div className="flex min-h-screen items-center justify-center bg-[var(--bg-main)] text-[var(--text-primary)]">
            <div className="animate-pulse">Načítání Křižík Prezenter...</div>
          </div>
        }>
          <App />
        </Suspense>
      </AuthGate>
    </ErrorBoundary>
  </StrictMode>,
);
