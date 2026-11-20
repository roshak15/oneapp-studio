import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { ErrorBoundary } from './ErrorBoundary.tsx';
import { NotificationProvider } from '../shared/ui/notifications/NotificationProvider.tsx';
import { AppRouter } from './router.tsx';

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

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <NotificationProvider>
        <AppRouter />
      </NotificationProvider>
    </ErrorBoundary>
  </StrictMode>
);
