import { Request, Response } from 'express';
import webpush from 'web-push';
import { PrismaClient } from '@prisma/client';
import { sendSSEToUser, sendSSEToUsers } from '../services/sse.service';

const prisma = new PrismaClient();

let vapidReady = false;

function ensureVapid(): boolean {
  if (vapidReady) return true;
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) {
    return false;
  }
  webpush.setVapidDetails(
    process.env.VAPID_MAILTO || 'mailto:admin@club.de',
    pub,
    priv
  );
  vapidReady = true;
  return true;
}

// ── API Handlers ──────────────────────────────────────────────────────────────

export async function getVapidPublicKey(_req: Request, res: Response) {
  return res.json({ publicKey: process.env.VAPID_PUBLIC_KEY ?? null });
}

export async function subscribePush(req: Request, res: Response) {
  const userId = (req as any).user.id;
  const { endpoint, keys } = req.body as {
    endpoint: string;
    keys: { p256dh: string; auth: string };
  };

  if (!endpoint || !keys?.p256dh || !keys?.auth) {
    return res.status(400).json({ error: 'Ungültige Push-Subscription' });
  }

  await (prisma.pushSubscription as any).upsert({
    where: { userId_endpoint: { userId, endpoint } },
    create: { userId, endpoint, p256dh: keys.p256dh, auth: keys.auth },
    update: { p256dh: keys.p256dh, auth: keys.auth },
  });

  return res.json({ success: true });
}

export async function unsubscribePush(req: Request, res: Response) {
  const userId = (req as any).user.id;
  const { endpoint } = req.body as { endpoint: string };

  await (prisma.pushSubscription as any).deleteMany({ where: { userId, endpoint } });
  return res.json({ success: true });
}

// ── Push helpers (called from other controllers) ──────────────────────────────

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
}

/** Returns true if the user is currently in an active Krank/Urlaub period */
async function isUserBlocked(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { status: true, statusFrom: true, statusUntil: true },
  });
  if (!user) return false;
  if (user.status !== 'Krank' && user.status !== 'Urlaub') return false;
  const now = new Date();
  if (user.statusFrom && user.statusUntil) {
    return now >= user.statusFrom && now <= user.statusUntil;
  }
  return true; // Status set but no dates → treat as blocked
}

/** Sends only the Web Push (no SSE). Used by notification.service to avoid double SSE. */
export async function sendWebPushOnly(userId: string, payload: PushPayload): Promise<void> {
  if (await isUserBlocked(userId)) return;
  if (!ensureVapid()) return;
  const subs = await (prisma.pushSubscription as any).findMany({ where: { userId } });
  await Promise.allSettled(
    subs.map((sub: any) =>
      webpush
        .sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify(payload)
        )
        .catch(async (e: any) => {
          if (e.statusCode === 410 || e.statusCode === 404) {
            await (prisma.pushSubscription as any).delete({ where: { id: sub.id } }).catch(() => {});
          }
        })
    )
  );
}

export async function sendPushToUser(userId: string, payload: PushPayload): Promise<void> {
  if (await isUserBlocked(userId)) return; // No notification when Krank/Urlaub

  // ── 1. Live SSE toast (instant, if user is currently in the app) ──────────
  sendSSEToUser(userId, { type: 'notification', ...payload });

  // ── 2. Web Push (background, when app is closed / screen locked) ──────────
  await sendWebPushOnly(userId, payload);
}

export async function sendPushToUsers(userIds: string[], payload: PushPayload): Promise<void> {
  if (userIds.length === 0) return;
  await Promise.allSettled(userIds.map(id => sendPushToUser(id, payload)));
}

export async function sendPushToAdmins(payload: PushPayload): Promise<void> {
  const admins = await prisma.user.findMany({
    where: { role: 'ADMIN', isActive: true },
    select: { id: true },
  });
  await sendPushToUsers(admins.map(a => a.id), payload);
}
