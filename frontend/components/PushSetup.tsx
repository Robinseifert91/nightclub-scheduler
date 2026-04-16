'use client';

import { useEffect, useRef } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { api } from '@/lib/api';

function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const arr = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) {
    arr[i] = rawData.charCodeAt(i);
  }
  return arr.buffer;
}

export default function PushSetup() {
  const { user } = useAuth();
  const setupDone = useRef(false);

  useEffect(() => {
    if (!user || setupDone.current) return;
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;

    setupDone.current = true;

    async function setup() {
      try {
        const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });

        const { publicKey } = await (api as any).push.getPublicKey();
        if (!publicKey) return;

        // Check existing subscription
        const existing = await reg.pushManager.getSubscription();
        if (existing) {
          // Re-send subscription to backend in case it expired
          await (api as any).push.subscribe(existing.toJSON());
          return;
        }

        const permission = await Notification.requestPermission();
        if (permission !== 'granted') return;

        const subscription = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });

        await (api as any).push.subscribe(subscription.toJSON());
      } catch (e) {
        // Non-fatal – push notifications are optional
        console.debug('Push setup:', e);
      }
    }

    setup();
  }, [user]);

  return null;
}
