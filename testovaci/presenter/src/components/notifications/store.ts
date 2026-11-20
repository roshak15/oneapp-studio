export type NotificationKind = 'success' | 'error' | 'info';

export interface NotificationInput {
  message: string;
  kind?: NotificationKind;
  /** null ponechá oznámení otevřené; chyby jsou trvalé vždy. */
  durationMs?: number | null;
}

export interface NotificationItem {
  id: string;
  message: string;
  kind: NotificationKind;
  durationMs: number | null;
}

export type NotificationAction =
  | { type: 'add'; notification: NotificationItem }
  | { type: 'dismiss'; id: string }
  | { type: 'clear' };

export function notificationReducer(
  state: readonly NotificationItem[],
  action: NotificationAction,
): readonly NotificationItem[] {
  switch (action.type) {
    case 'add':
      return [...state, action.notification];
    case 'dismiss':
      return state.some((item) => item.id === action.id)
        ? state.filter((item) => item.id !== action.id)
        : state;
    case 'clear':
      return state.length ? [] : state;
  }
}

const DEFAULT_DURATION_MS = 6000;

/** Samostatný stav umožňuje testování oznámení i časovačů bez DOM a Reactu. */
export function createNotificationStore() {
  let state: readonly NotificationItem[] = [];
  let sequence = 0;
  let active = true;
  const listeners = new Set<() => void>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();

  const update = (action: NotificationAction) => {
    const next = notificationReducer(state, action);
    if (next === state) return;
    state = next;
    listeners.forEach((listener) => listener());
  };

  const dismiss = (id: string) => {
    const timer = timers.get(id);
    if (timer !== undefined) clearTimeout(timer);
    timers.delete(id);
    update({ type: 'dismiss', id });
  };

  const notify = (input: NotificationInput): string => {
    const id = `notification-${++sequence}`;
    // Dokončený asynchronní příkaz po odpojení provideru nesmí vytvořit nový časovač.
    if (!active) return id;
    const kind = input.kind ?? 'info';
    const requestedDuration = input.durationMs;
    const durationMs = kind === 'error' || requestedDuration === null
      ? null
      : requestedDuration !== undefined && Number.isFinite(requestedDuration) && requestedDuration > 0
        ? requestedDuration
        : DEFAULT_DURATION_MS;
    update({ type: 'add', notification: { id, message: input.message, kind, durationMs } });
    if (durationMs !== null) timers.set(id, setTimeout(() => dismiss(id), durationMs));
    return id;
  };

  return {
    notify,
    dismiss,
    success: (message: string) => notify({ message, kind: 'success' }),
    error: (message: string) => notify({ message, kind: 'error' }),
    info: (message: string) => notify({ message, kind: 'info' }),
    getSnapshot: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    /** Opětovné připojení podporuje kontrolní cyklus efektů v React StrictMode. */
    resume: () => { active = true; },
    dispose: () => {
      active = false;
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
      update({ type: 'clear' });
    },
  };
}

export type NotificationStore = ReturnType<typeof createNotificationStore>;
export type NotificationApi = Pick<NotificationStore, 'notify' | 'dismiss' | 'success' | 'error' | 'info'>;
