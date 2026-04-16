import { PrismaClient, NotificationType } from '@prisma/client';
import { sendWebPushOnly } from '../controllers/push.controller';
import { sendSSEToUser } from './sse.service';

const prisma = new PrismaClient();

export interface NotificationPayload {
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
}

/**
 * Single source of truth for all notifications:
 * 1. Persists to DB (so badges work even after reconnect)
 * 2. SSE toast with badgeRefresh signal (instant, while user is in app)
 * 3. Web Push only (no double SSE)
 */
export async function createNotification(
  userId: string,
  payload: NotificationPayload
): Promise<void> {
  // 1. Persist – always, even if user is offline
  await prisma.notification.create({
    data: {
      userId,
      type: payload.type,
      title: payload.title,
      message: payload.message,
      link: payload.link ?? null,
    },
  });

  // 2. Live SSE toast + badge refresh signal
  sendSSEToUser(userId, {
    type: 'notification',
    title: payload.title,
    body: payload.message,
    url: payload.link,
    badgeRefresh: true,
  });

  // 3. Web Push only (SSE already sent above – no double toast)
  await sendWebPushOnly(userId, {
    title: payload.title,
    body: payload.message,
    url: payload.link,
  });
}

export async function createNotificationForMany(
  userIds: string[],
  payload: NotificationPayload
): Promise<void> {
  if (userIds.length === 0) return;
  await Promise.allSettled(userIds.map(id => createNotification(id, payload)));
}

export async function createNotificationForAdmins(
  payload: NotificationPayload
): Promise<void> {
  const admins = await prisma.user.findMany({
    where: { role: 'ADMIN', isActive: true },
    select: { id: true },
  });
  await createNotificationForMany(admins.map(a => a.id), payload);
}
