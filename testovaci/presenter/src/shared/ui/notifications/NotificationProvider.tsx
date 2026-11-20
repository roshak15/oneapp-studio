import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { NotificationContext } from './useNotifications';
import { createNotificationStore, type NotificationKind } from './store';

const KIND_STYLE: Record<NotificationKind, string> = {
  error: 'border-[var(--error)]',
  success: 'border-[var(--success)]',
  info: 'border-[var(--primary)]',
};

const KIND_LABEL: Record<NotificationKind, string> = {
  error: 'Chyba',
  success: 'Hotovo',
  info: 'Informace',
};

export function NotificationProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createNotificationStore);
  const notifications = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);

  useEffect(() => {
    store.resume();
    return store.dispose;
  }, [store]);

  return (
    <NotificationContext.Provider value={store}>
      {children}
      {/* Trvale přítomný stavový region hlásí nové zprávy bez přesouvání fokusu. */}
      <section
        aria-label="Oznámení"
        role="status"
        aria-live="polite"
        aria-atomic="false"
        aria-relevant="additions text"
        className="pointer-events-none fixed bottom-4 right-4 z-[100] flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md flex-col gap-3 overflow-y-auto print:hidden"
      >
        {notifications.map((notification) => {
          const Icon = notification.kind === 'error'
            ? AlertCircle
            : notification.kind === 'success' ? CheckCircle2 : Info;
          return (
            <div
              key={notification.id}
              className={`pointer-events-auto flex items-start gap-3 rounded-xl border bg-[var(--bg-surface)] p-4 text-sm text-[var(--text-primary)] shadow-2xl ${KIND_STYLE[notification.kind]}`}
            >
              <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{KIND_LABEL[notification.kind]}</p>
                <p className="mt-1 whitespace-pre-wrap break-words">{notification.message}</p>
              </div>
              <button
                type="button"
                onClick={() => store.dismiss(notification.id)}
                aria-label={`Zavřít oznámení: ${notification.message}`}
                className="shrink-0 rounded p-1 text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </section>
    </NotificationContext.Provider>
  );
}
