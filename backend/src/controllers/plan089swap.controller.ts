import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import {
  createNotification,
  createNotificationForMany,
  createNotificationForAdmins,
} from '../services/notification.service';
import { getDashboardStats } from './schedule.controller';

const prisma = new PrismaClient();

// ── Category helpers ──────────────────────────────────────────────────────────

function getCategory(rowKey: string): string {
  if (rowKey === 'BL_FR' || rowKey === 'BL_SP') return 'BL';
  if (rowKey === 'SRV1' || rowKey === 'SRV2' || rowKey === 'SRV3') return 'Service';
  return 'Bar';
}

function rowKeysForCategory(category: string): string[] {
  const ALL_ROWS = [
    'M1_FR', 'M1_SP', 'M2_FR', 'M2_SP',
    'BAR5_1', 'BAR4_FR', 'BAR4_SP', 'BAR4_SRV',
    'DJ_FR', 'DJ_SP', 'BAR1_1', 'BAUCH',
    'GARTEN1', 'SCHNAPS',
    'SRV1', 'SRV2', 'SRV3',
    'BL_FR', 'BL_SP',
  ];
  return ALL_ROWS.filter(k => getCategory(k) === category);
}

const swapInclude = {
  fromUser: { select: { id: true, firstName: true, lastName: true, name: true, status: true } },
  toUser:   { select: { id: true, firstName: true, lastName: true, name: true } },
};

const MONTHS_DE = ['Jan','Feb','Mär','Apr','Mai','Jun','Jul','Aug','Sep','Okt','Nov','Dez'];
const DAY_DE    = ['So','Mo','Di','Mi','Do','Fr','Sa'];

function formatDateLabel(planWeekStart: string, dayIndex: number): string {
  const d = new Date(planWeekStart + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + dayIndex);
  return `${DAY_DE[d.getUTCDay()]}. ${d.getUTCDate()}. ${MONTHS_DE[d.getUTCMonth()]}`;
}

// ── List swap requests ────────────────────────────────────────────────────────

export async function listSwapRequests(req: Request, res: Response) {
  const user = (req as any).user;
  const where = user.role === 'ADMIN' ? {} : { fromUserId: user.id };

  const swaps = await prisma.plan089SwapRequest.findMany({
    where,
    include: {
      ...swapInclude,
      plan: { select: { id: true, weekStart: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  return res.json(swaps);
}

// ── Get eligible partners / replacements ──────────────────────────────────────

export async function getEligiblePartners(req: Request, res: Response) {
  const { planId, rowKey, dayIndex: dayIndexStr, mode } = req.query as Record<string, string>;
  const fromUserId = (req as any).user.id;
  const dayIndex = parseInt(dayIndexStr, 10);

  if (!planId || !rowKey || isNaN(dayIndex) || !mode) {
    return res.status(400).json({ error: 'planId, rowKey, dayIndex, mode erforderlich' });
  }

  const category = getCategory(rowKey);
  const catRowKeys = rowKeysForCategory(category);

  if (mode === 'SWAP') {
    // Employees who have an assignment in the same category on that day
    const assignments = await prisma.plan089Assignment.findMany({
      where: {
        planId,
        rowKey: { in: catRowKeys },
        dayIndex,
        AND: [{ userId: { not: null } }, { userId: { not: fromUserId } }],
      },
      include: {
        user: { select: { id: true, firstName: true, lastName: true, name: true } },
      },
    });
    return res.json(assignments.map(a => a.user).filter(Boolean));
  } else {
    // GIVEAWAY: active employees not already assigned in this category that day
    const taken = await prisma.plan089Assignment.findMany({
      where: { planId, rowKey: { in: catRowKeys }, dayIndex, userId: { not: null } },
      select: { userId: true },
    });
    const takenIds = taken.map(t => t.userId).filter(Boolean) as string[];

    const eligible = await prisma.user.findMany({
      where: {
        id: { notIn: [...takenIds, fromUserId] },
        status: 'Aktiv',
        isActive: true,
        role: 'EMPLOYEE',
      },
      select: { id: true, firstName: true, lastName: true, name: true },
      orderBy: { firstName: 'asc' },
    });
    return res.json(eligible);
  }
}

// ── Create swap / giveaway request ────────────────────────────────────────────

export async function createSwapRequest(req: Request, res: Response) {
  const fromUserId = (req as any).user.id;
  const { planId, rowKey, dayIndex, mode, reason, selectedPartnerId } = req.body as {
    planId: string; rowKey: string; dayIndex: number; mode: string;
    reason?: string; selectedPartnerId?: string;
  };

  if (!planId || !rowKey || dayIndex === undefined || !mode || !reason?.trim()) {
    return res.status(400).json({ error: 'planId, rowKey, dayIndex, mode und reason (Pflichtfeld) erforderlich' });
  }
  if (mode !== 'SWAP' && mode !== 'GIVEAWAY') {
    return res.status(400).json({ error: 'mode muss SWAP oder GIVEAWAY sein' });
  }

  // Status check: can't swap if Krank/Urlaub
  const fromUser = await prisma.user.findUnique({
    where: { id: fromUserId },
    select: { firstName: true, status: true, statusFrom: true, statusUntil: true },
  });
  if (fromUser && (fromUser.status === 'Krank' || fromUser.status === 'Urlaub')) {
    const plan = await prisma.weekly089Plan.findUnique({ where: { id: planId }, select: { weekStart: true } });
    if (plan) {
      const shiftDate = new Date(plan.weekStart.getTime() + dayIndex * 86400000);
      const sf = fromUser.statusFrom ? new Date(fromUser.statusFrom) : null;
      const su = fromUser.statusUntil ? new Date(fromUser.statusUntil) : null;
      if (!sf || !su || (shiftDate >= sf && shiftDate <= su)) {
        return res.status(403).json({
          error: `Du bist in diesem Zeitraum als ${fromUser.status} eingetragen und kannst keine Tauschanfragen stellen`,
        });
      }
    }
  }

  // Verify the assignment belongs to this user
  const assignment = await prisma.plan089Assignment.findFirst({
    where: { planId, rowKey, dayIndex, userId: fromUserId },
  });
  if (!assignment) {
    return res.status(403).json({ error: 'Du hast keine Schicht an diesem Tag/Position' });
  }

  // Check no pending request already exists
  const existing = await prisma.plan089SwapRequest.findFirst({
    where: { planId, rowKey, dayIndex, fromUserId, status: { in: ['PENDING', 'ACCEPTED'] } },
  });
  if (existing) {
    return res.status(409).json({ error: 'Es gibt bereits eine offene Anfrage für diese Schicht' });
  }

  const createData: any = { planId, rowKey, dayIndex, fromUserId, mode, reason: reason.trim() };
  if (mode === 'SWAP' && selectedPartnerId) {
    createData.toUserId = selectedPartnerId;
  }

  const swapReq = await prisma.plan089SwapRequest.create({
    data: createData,
    include: {
      ...swapInclude,
      plan: { select: { id: true, weekStart: true } },
    },
  });

  // ── Push Notifications ─────────────────────────────────────────────────────
  try {
    const fromUserObj = (swapReq as any).fromUser;
    const weekStart   = (swapReq as any).plan.weekStart.toISOString().split('T')[0];
    const dateLabel   = formatDateLabel(weekStart, dayIndex);
    const rowLabel    = rowKey;

    if (mode === 'SWAP') {
      const notifyIds: string[] = [];
      if (selectedPartnerId) {
        notifyIds.push(selectedPartnerId);
      } else {
        const category   = getCategory(rowKey);
        const catRowKeys = rowKeysForCategory(category);
        const partners   = await prisma.plan089Assignment.findMany({
          where: { planId, rowKey: { in: catRowKeys }, dayIndex, AND: [{ userId: { not: null } }, { userId: { not: fromUserId } }] },
          select: { userId: true },
        });
        notifyIds.push(...partners.map(p => p.userId!).filter(Boolean));
      }
      if (notifyIds.length > 0) {
        await createNotificationForMany(notifyIds, {
          type: 'SWAP_REQUEST',
          title: '⇄ Tauschanfrage',
          message: `${fromUserObj.firstName} möchte am ${dateLabel} tauschen (${rowLabel})`,
          link: '/swap',
        });
      }
    } else {
      // GIVEAWAY: notify eligible employees
      const category   = getCategory(rowKey);
      const catRowKeys = rowKeysForCategory(category);
      const taken      = await prisma.plan089Assignment.findMany({
        where: { planId, rowKey: { in: catRowKeys }, dayIndex, userId: { not: null } },
        select: { userId: true },
      });
      const takenIds = taken.map(t => t.userId).filter(Boolean) as string[];
      const eligible = await prisma.user.findMany({
        where: {
          id: { notIn: [...takenIds, fromUserId] },
          status: 'Aktiv',
          isActive: true,
          role: 'EMPLOYEE',
        },
        select: { id: true },
      });
      if (eligible.length > 0) {
        await createNotificationForMany(eligible.map(u => u.id), {
          type: 'SWAP_REQUEST',
          title: '➜ Schicht zu vergeben',
          message: `${fromUserObj.firstName} gibt Schicht am ${dateLabel} ab. Interesse?`,
          link: '/swap',
        });
      }
    }

    // Always notify admins
    await createNotificationForAdmins({
      type: 'SWAP_REQUEST',
      title: mode === 'SWAP' ? '⇄ Neue Tauschanfrage' : '➜ Neue Abgabeanfrage',
      message: `${fromUserObj.firstName}: ${dateLabel} · ${rowLabel}`,
      link: '/admin/requests',
    });
  } catch (e) {
    console.error('Notification error in createSwapRequest:', e);
  }

  return res.status(201).json(swapReq);
}

// ── Accept a swap request (targeted employee) ─────────────────────────────────

export async function acceptSwapRequest(req: Request, res: Response) {
  const { id }   = req.params;
  const toUserId = (req as any).user.id;

  const swapReq = await prisma.plan089SwapRequest.findUnique({
    where: { id },
    include: {
      ...swapInclude,
      plan: { select: { weekStart: true } },
    },
  });
  if (!swapReq) return res.status(404).json({ error: 'Anfrage nicht gefunden' });
  if (swapReq.status !== 'PENDING') {
    return res.status(400).json({ error: 'Anfrage ist nicht mehr ausstehend' });
  }
  if (swapReq.mode !== 'SWAP') {
    return res.status(400).json({ error: 'Nur SWAP-Anfragen können angenommen werden' });
  }
  if (swapReq.toUserId && swapReq.toUserId !== toUserId) {
    return res.status(403).json({ error: 'Diese Anfrage ist nicht an dich gerichtet' });
  }

  const updated = await prisma.plan089SwapRequest.update({
    where: { id },
    data: { status: 'ACCEPTED', toUserId },
    include: {
      ...swapInclude,
      plan: { select: { weekStart: true } },
    },
  });

  // ── Push: notify requester and admin ──────────────────────────────────────
  try {
    const accepter  = await prisma.user.findUnique({ where: { id: toUserId }, select: { firstName: true } });
    const weekStart = (updated as any).plan.weekStart.toISOString().split('T')[0];
    const dateLabel = formatDateLabel(weekStart, swapReq.dayIndex);

    await createNotification(swapReq.fromUserId, {
      type: 'SWAP_ACCEPTED',
      title: '✅ Tauschanfrage angenommen',
      message: `${accepter?.firstName ?? 'Jemand'} hat deine Anfrage für ${dateLabel} angenommen. Warte auf Admin-Genehmigung.`,
      link: '/swap',
    });

    await createNotificationForAdmins({
      type: 'SWAP_ACCEPTED',
      title: '✅ Tausch bereit zur Genehmigung',
      message: `${(swapReq as any).fromUser.firstName} ↔ ${accepter?.firstName ?? '?'} am ${dateLabel}`,
      link: '/admin/requests',
    });
  } catch (e) {
    console.error('Notification error in acceptSwapRequest:', e);
  }

  return res.json(updated);
}

// ── Approve swap / giveaway (admin only) ──────────────────────────────────────

export async function approveSwapRequest(req: Request, res: Response) {
  const { id } = req.params;
  const { adminNote, toUserId: bodyToUserId } = req.body as { adminNote?: string; toUserId?: string };

  const swapReq = await prisma.plan089SwapRequest.findUnique({
    where: { id },
    include: {
      ...swapInclude,
      plan: { select: { weekStart: true } },
    },
  });
  if (!swapReq) return res.status(404).json({ error: 'Anfrage nicht gefunden' });
  if (swapReq.status !== 'PENDING' && swapReq.status !== 'ACCEPTED') {
    return res.status(400).json({ error: 'Anfrage kann nicht genehmigt werden' });
  }

  const finalToUserId = swapReq.mode === 'SWAP'
    ? (swapReq.toUserId ?? bodyToUserId ?? null)
    : (bodyToUserId ?? null);

  await prisma.$transaction(async (tx) => {
    if (swapReq.mode === 'SWAP' && finalToUserId) {
      // Find toUser's current assignment in the same category on that day
      const category   = getCategory(swapReq.rowKey);
      const catRowKeys = rowKeysForCategory(category);
      const toAssignment = await tx.plan089Assignment.findFirst({
        where: {
          planId: swapReq.planId,
          rowKey: { in: catRowKeys },
          dayIndex: swapReq.dayIndex,
          userId: finalToUserId,
        },
      });
      // Swap the two slots
      await tx.plan089Assignment.update({
        where: { planId_rowKey_dayIndex: { planId: swapReq.planId, rowKey: swapReq.rowKey, dayIndex: swapReq.dayIndex } },
        data: { userId: finalToUserId },
      });
      if (toAssignment) {
        await tx.plan089Assignment.update({
          where: { id: toAssignment.id },
          data: { userId: swapReq.fromUserId },
        });
      }
    } else if (swapReq.mode === 'GIVEAWAY') {
      // Assign the slot to the new user or unassign
      await tx.plan089Assignment.update({
        where: { planId_rowKey_dayIndex: { planId: swapReq.planId, rowKey: swapReq.rowKey, dayIndex: swapReq.dayIndex } },
        data: { userId: finalToUserId },
      });
    }

    await tx.plan089SwapRequest.update({
      where: { id },
      data: {
        status: 'APPROVED',
        toUserId: finalToUserId,
        adminNote: adminNote ?? null,
      },
    });
  });

  const result = await prisma.plan089SwapRequest.findUnique({
    where: { id },
    include: {
      ...swapInclude,
      plan: { select: { weekStart: true } },
    },
  });

  // ── Push: notify both users ────────────────────────────────────────────────
  try {
    const notifyIds = [swapReq.fromUserId, finalToUserId]
      .filter((v): v is string => !!v)
      .filter((v, i, a) => a.indexOf(v) === i);
    const weekStart = (result as any)?.plan?.weekStart?.toISOString().split('T')[0] ?? '';
    const dateLabel = weekStart ? formatDateLabel(weekStart, swapReq.dayIndex) : swapReq.dayIndex.toString();

    await createNotificationForMany(notifyIds, {
      type: 'SWAP_APPROVED',
      title: '✅ Tausch genehmigt!',
      message: `Dein Schichttausch am ${dateLabel} wurde vom Admin genehmigt.`,
      link: '/swap',
    });
  } catch (e) {
    console.error('Notification error in approveSwapRequest:', e);
  }

  return res.json(result);
}

// ── Reject swap request (admin only) ──────────────────────────────────────────

export async function rejectSwapRequest(req: Request, res: Response) {
  const { id } = req.params;
  const { adminNote } = req.body as { adminNote?: string };

  const swapReq = await prisma.plan089SwapRequest.findUnique({
    where: { id },
    include: { fromUser: { select: { id: true, firstName: true } } },
  });
  if (!swapReq) return res.status(404).json({ error: 'Anfrage nicht gefunden' });
  if (swapReq.status !== 'PENDING' && swapReq.status !== 'ACCEPTED') {
    return res.status(400).json({ error: 'Anfrage kann nicht abgelehnt werden' });
  }

  const updated = await prisma.plan089SwapRequest.update({
    where: { id },
    data: { status: 'REJECTED', adminNote: adminNote ?? null },
    include: {
      ...swapInclude,
      plan: { select: { weekStart: true } },
    },
  });

  // ── Push: notify requester ────────────────────────────────────────────────
  try {
    const weekStart = (updated as any).plan?.weekStart?.toISOString().split('T')[0] ?? '';
    const dateLabel = weekStart ? formatDateLabel(weekStart, swapReq.dayIndex) : '';
    await createNotification(swapReq.fromUserId, {
      type: 'SWAP_REJECTED',
      title: '❌ Tausch abgelehnt',
      message: `Deine Anfrage für ${dateLabel} wurde abgelehnt.${adminNote ? ' Grund: ' + adminNote : ''}`,
      link: '/swap',
    });
  } catch (e) {
    console.error('Notification error in rejectSwapRequest:', e);
  }

  return res.json(updated);
}

// ── Cancel swap request (employee or admin) ───────────────────────────────────

export async function cancelSwapRequest(req: Request, res: Response) {
  const { id }  = req.params;
  const userId  = (req as any).user.id;
  const role    = (req as any).user.role;

  const swapReq = await prisma.plan089SwapRequest.findUnique({ where: { id } });
  if (!swapReq) return res.status(404).json({ error: 'Anfrage nicht gefunden' });
  if (role !== 'ADMIN' && swapReq.fromUserId !== userId) {
    return res.status(403).json({ error: 'Zugriff verweigert' });
  }
  if (swapReq.status === 'APPROVED' || swapReq.status === 'CANCELLED') {
    return res.status(400).json({ error: 'Genehmigte oder stornierte Anfragen können nicht mehr abgebrochen werden' });
  }

  await prisma.plan089SwapRequest.update({
    where: { id },
    data: { status: 'CANCELLED' },
  });

  return res.json({ success: true });
}
