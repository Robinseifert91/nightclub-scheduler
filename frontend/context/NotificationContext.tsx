'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';

interface NotificationState {
  total: number;
  bySection: Record<string, number>; // swap, profile, dashboard, calendar
}

interface NotificationContextValue {
  unread: NotificationState;
  refresh: () => void;
  markSectionRead: (section: string) => void;
}

const defaultState: NotificationState = { total: 0, bySection: {} };

const NotificationContext = createContext<NotificationContextValue>({
  unread: defaultState,
  refresh: () => {},
  markSectionRead: () => {},
});

export function useNotifications() {
  return useContext(NotificationContext);
}

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [unread, setUnread] = useState<NotificationState>(defaultState);
  const refreshRef = useRef<() => void>(() => {});

  const refresh = useCallback(async () => {
    if (!user) return;
    try {
      const data = await api.notifications.unreadCount();
      setUnread({ total: data.total, bySection: data.bySection });
    } catch {
      // silently ignore
    }
  }, [user]);

  // Keep ref in sync for SSE handler
  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);

  // Fetch on mount + user change
  useEffect(() => {
    if (user) refresh();
    else setUnread(defaultState);
  }, [user, refresh]);

  // Listen for badgeRefresh SSE events via custom window event
  useEffect(() => {
    const handler = () => refreshRef.current();
    window.addEventListener('nc:badge-refresh', handler);
    return () => window.removeEventListener('nc:badge-refresh', handler);
  }, []);

  const markSectionRead = useCallback(
    async (section: string) => {
      try {
        await api.notifications.readSection(section);
        await refresh();
      } catch {
        // silently ignore
      }
    },
    [refresh]
  );

  return (
    <NotificationContext.Provider value={{ unread, refresh, markSectionRead }}>
      {children}
    </NotificationContext.Provider>
  );
}
