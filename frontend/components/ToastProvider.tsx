'use client';

import React, { createContext, useContext, useCallback, useEffect, useRef, useState } from 'react';
import { ToastContainer, ToastData } from './Toast';
import { useAuth } from '@/hooks/useAuth';
import { api } from '@/lib/api';

interface ToastContextValue {
  addToast: (title: string, body: string, url?: string) => void;
}

const ToastContext = createContext<ToastContextValue>({ addToast: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

export default function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastData[]>([]);
  const { user } = useAuth();
  const esRef = useRef<EventSource | null>(null);
  const loginToastShownRef = useRef<string | null>(null); // userId of last shown login toast

  const addToast = useCallback((title: string, body: string, url?: string) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts(prev => [...prev.slice(-2), { id, title, body, url }]); // max 3
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  // ── Login/app-open: show unread toast ─────────────────────────────────────
  useEffect(() => {
    if (!user) {
      loginToastShownRef.current = null;
      return;
    }
    // Only show once per user session
    if (loginToastShownRef.current === user.id) return;
    loginToastShownRef.current = user.id;

    api.notifications.unreadCount().then(data => {
      if (data.total > 0) {
        addToast(
          '🔔 Neue Benachrichtigungen',
          `Du hast ${data.total} ungelesene Benachrichtigung${data.total === 1 ? '' : 'en'}.`
        );
      }
    }).catch(() => {});
  }, [user, addToast]);

  // ── SSE connection ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!user) {
      esRef.current?.close();
      esRef.current = null;
      return;
    }

    const token = typeof window !== 'undefined' ? localStorage.getItem('nc_token') : null;
    if (!token) return;

    // Use relative path → goes through Next.js rewrite → works on all devices (mobile, PWA, desktop)
    const url = `/api/notifications/stream?token=${encodeURIComponent(token)}`;

    if (esRef.current) {
      esRef.current.close();
    }

    function connect() {
      const es = new EventSource(url);
      esRef.current = es;

      es.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'connected') return;
          if (data.type === 'notification' && data.title) {
            addToast(data.title, data.body ?? '', data.url);
          }
          // Trigger badge count refresh in NotificationContext
          if (data.badgeRefresh) {
            window.dispatchEvent(new Event('nc:badge-refresh'));
          }
        } catch {
          // ignore malformed messages
        }
      };

      es.onerror = () => {
        es.close();
        esRef.current = null;
        setTimeout(() => {
          if (user) connect();
        }, 5000);
      };
    }

    connect();

    return () => {
      esRef.current?.close();
      esRef.current = null;
    };
  }, [user, addToast]);

  return (
    <ToastContext.Provider value={{ addToast }}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </ToastContext.Provider>
  );
}
