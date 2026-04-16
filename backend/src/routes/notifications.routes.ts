import { Router, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';
import { addSSEClient, removeSSEClient } from '../services/sse.service';
import { authenticate } from '../middleware/auth.middleware';

const router = Router();
const prisma = new PrismaClient();

// ── SSE Stream (no standard auth middleware – uses query token) ───────────────
router.get('/stream', (req: Request, res: Response) => {
  const token = req.query.token as string;
  if (!token) {
    res.status(401).json({ error: 'Token fehlt' });
    return;
  }

  let userId: string;
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as any;
    userId = decoded.id || decoded.userId;
    if (!userId) throw new Error('No userId in token');
  } catch {
    res.status(401).json({ error: 'Ungültiger Token' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  res.write(`data: ${JSON.stringify({ type: 'connected' })}\n\n`);

  const heartbeat = setInterval(() => {
    try {
      res.write(': heartbeat\n\n');
    } catch {
      clearInterval(heartbeat);
    }
  }, 25000);

  addSSEClient(userId, res);

  req.on('close', () => {
    clearInterval(heartbeat);
    removeSSEClient(userId, res);
  });
});

// ── Authenticated notification endpoints ──────────────────────────────────────
router.use(authenticate);

// GET /api/notifications – list recent notifications (max 50)
router.get('/', async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const notifications = await prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  return res.json(notifications);
});

// GET /api/notifications/unread-count – count + breakdown by category
router.get('/unread-count', async (req: Request, res: Response) => {
  const userId = (req as any).user.id;

  const unread = await prisma.notification.findMany({
    where: { userId, read: false },
    select: { type: true },
  });

  const total = unread.length;

  const requestingRole = (req as any).user?.role ?? 'EMPLOYEE';

  // Map notification types to nav sections
  const bySection: Record<string, number> = {
    swap: 0,
    profile: 0,
    dashboard: 0,
    calendar: 0,
    requests: 0,
  };

  for (const n of unread) {
    switch (n.type) {
      case 'SWAP_REQUEST':
      case 'SWAP_ACCEPTED':
        // Admins: goes to "Anfragen" page. Employees: goes to "Tausch"
        if (requestingRole === 'ADMIN') {
          bySection.requests++;
          bySection.dashboard++;
        } else {
          bySection.swap++;
        }
        break;
      case 'SWAP_APPROVED':
      case 'SWAP_REJECTED':
        bySection.swap++;
        break;
      case 'VACATION_APPROVED':
      case 'VACATION_REJECTED':
        bySection.profile++;
        break;
      case 'VACATION_REQUEST':
        bySection.requests++;
        bySection.dashboard++;
        break;
      case 'SCHEDULE_CHANGE':
        bySection.calendar++;
        bySection.dashboard++;
        break;
      default:
        bySection.dashboard++;
    }
  }

  // For admins: requests badge = actual pending request count (not just notifications)
  if (requestingRole === 'ADMIN') {
    const [pendingVacations, pendingSwaps] = await Promise.all([
      prisma.vacationRequest.count({ where: { status: 'PENDING_APPROVAL' } }),
      prisma.plan089SwapRequest.count({ where: { status: { in: ['PENDING', 'ACCEPTED'] } } }),
    ]);
    bySection.requests = pendingVacations + pendingSwaps;
  }

  return res.json({ total, bySection });
});

// PUT /api/notifications/read-all – mark all as read
router.put('/read-all', async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  await prisma.notification.updateMany({
    where: { userId, read: false },
    data: { read: true },
  });
  return res.json({ success: true });
});

// PUT /api/notifications/:id/read – mark one as read
router.put('/:id/read', async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const { id } = req.params;

  const notification = await prisma.notification.findUnique({ where: { id } });
  if (!notification || notification.userId !== userId) {
    return res.status(404).json({ error: 'Benachrichtigung nicht gefunden' });
  }

  await prisma.notification.update({ where: { id }, data: { read: true } });
  return res.json({ success: true });
});

// PUT /api/notifications/read-section – mark section as read
router.put('/read-section', async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const { section } = req.body as { section: string };

  const typeMap: Record<string, string[]> = {
    swap: ['SWAP_REQUEST', 'SWAP_ACCEPTED', 'SWAP_APPROVED', 'SWAP_REJECTED'],
    profile: ['VACATION_APPROVED', 'VACATION_REJECTED'],
    dashboard: ['VACATION_REQUEST', 'SWAP_REQUEST', 'SWAP_ACCEPTED', 'SCHEDULE_CHANGE', 'GENERAL'],
    calendar: ['SCHEDULE_CHANGE'],
    requests: ['SWAP_REQUEST', 'SWAP_ACCEPTED', 'VACATION_REQUEST'],
  };

  const types = typeMap[section];
  if (!types) return res.status(400).json({ error: 'Ungültiger Bereich' });

  await prisma.notification.updateMany({
    where: { userId, read: false, type: { in: types as any } },
    data: { read: true },
  });
  return res.json({ success: true });
});

export default router;
