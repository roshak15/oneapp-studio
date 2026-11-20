import { createContext, useContext } from 'react';
import type { NotificationApi } from './store';

export const NotificationContext = createContext<NotificationApi | null>(null);

export function useNotifications(): NotificationApi {
  const notifications = useContext(NotificationContext);
  if (!notifications) throw new Error('useNotifications vyžaduje NotificationProvider.');
  return notifications;
}
