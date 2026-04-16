import { Response } from 'express';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth.middleware';
import {
  createNotification,
  createNotificationForAdmins,
} from '../services/notification.service';

export async function getSwapRequests(req: AuthRequest, res: Response): Promise<void> {
  try {
    const isAdmin = req.user!.role === 'ADMIN';

    const swaps = await prisma.swapRequest.findMany({
      where: isAdmin ? {} : { fromUserId: req.user!.id },
      include: {
        fromUser: { select: { id: true, name: true } },
        toUser: { select: { id: true, name: true } },
        assignment: {
          include: {
            shift: true,
            slot: { include: { position: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json(swaps);
  } catch (error) {
    console.error('GetSwapRequests error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}

export async function createSwapRequest(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { assignmentId, toUserId, reason } = req.body;

    if (!assignmentId) {
      res.status(400).json({ error: 'assignmentId erforderlich' });
      return;
    }

    const assignment = await prisma.assignment.findUnique({
      where: { id: assignmentId },
      include: { shift: true },
    });

    if (!assignment) {
      res.status(404).json({ error: 'Schicht nicht gefunden' });
      return;
    }

    if (assignment.userId !== req.user!.id) {
      res.status(403).json({ error: 'Nur eigene Schichten können zum Tausch angeboten werden' });
      return;
    }

    // Check no pending swap already exists
    const existing = await prisma.swapRequest.findFirst({
      where: { assignmentId, status: 'PENDING' },
    });
    if (existing) {
      res.status(409).json({ error: 'Für diese Schicht gibt es bereits eine offene Tauschanfrage' });
      return;
    }

    const swap = await prisma.swapRequest.create({
      data: {
        fromUserId: req.user!.id,
        toUserId: toUserId ?? null,
        assignmentId,
        reason,
      },
      include: {
        fromUser: { select: { id: true, name: true } },
        toUser: { select: { id: true, name: true } },
        assignment: {
          include: {
            shift: true,
            slot: { include: { position: true } },
          },
        },
      },
    });

    // Notify admins
    try {
      const shiftDate = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', timeZone: 'UTC' }).format(new Date(swap.assignment.shift.date));
      await createNotificationForAdmins({
        type: 'SWAP_REQUEST',
        title: '⇄ Neue Tauschanfrage',
        message: `${swap.fromUser.name}: ${swap.assignment.shift.name} am ${shiftDate}`,
        link: '/admin/requests',
      });
    } catch { /* non-fatal */ }

    res.status(201).json(swap);
  } catch (error) {
    console.error('CreateSwapRequest error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}

export async function approveSwapRequest(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { adminNote } = req.body;

    const swap = await prisma.swapRequest.findUnique({
      where: { id: req.params.id },
      include: { assignment: true },
    });

    if (!swap) {
      res.status(404).json({ error: 'Tauschanfrage nicht gefunden' });
      return;
    }

    if (swap.status !== 'PENDING') {
      res.status(400).json({ error: 'Tauschanfrage ist nicht mehr offen' });
      return;
    }

    await prisma.$transaction(async (tx) => {
      // Update swap status
      await tx.swapRequest.update({
        where: { id: req.params.id },
        data: { status: 'APPROVED', adminNote },
      });

      // Mark original assignment as SWAPPED
      await tx.assignment.update({
        where: { id: swap.assignmentId },
        data: { status: 'SWAPPED' },
      });

      // If target user specified, create new assignment for them
      if (swap.toUserId) {
        const original = swap.assignment;
        await tx.assignment.upsert({
          where: { userId_shiftId: { userId: swap.toUserId, shiftId: original.shiftId } },
          create: {
            userId: swap.toUserId,
            shiftId: original.shiftId,
            slotId: original.slotId,
            isManual: true,
            notes: `Tausch von ${swap.fromUserId}`,
          },
          update: {
            slotId: original.slotId,
            isManual: true,
          },
        });
      }
    });

    const updated = await prisma.swapRequest.findUnique({
      where: { id: req.params.id },
      include: {
        fromUser: { select: { id: true, name: true } },
        toUser: { select: { id: true, name: true } },
        assignment: { include: { shift: true, slot: { include: { position: true } } } },
      },
    });

    // Notify employee
    try {
      if (updated) {
        await createNotification(updated.fromUserId, {
          type: 'SWAP_APPROVED',
          title: '✅ Tausch genehmigt!',
          message: `Dein Schichttausch wurde vom Admin genehmigt.`,
          link: '/swap',
        });
      }
    } catch { /* non-fatal */ }

    res.json(updated);
  } catch (error) {
    console.error('ApproveSwapRequest error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}

export async function rejectSwapRequest(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { adminNote } = req.body;

    const swap = await prisma.swapRequest.update({
      where: { id: req.params.id },
      data: { status: 'REJECTED', adminNote },
      include: {
        fromUser: { select: { id: true, name: true } },
        assignment: { include: { shift: true, slot: { include: { position: true } } } },
      },
    });

    // Notify employee
    try {
      await createNotification(swap.fromUserId, {
        type: 'SWAP_REJECTED',
        title: '❌ Tausch abgelehnt',
        message: `Deine Tauschanfrage wurde abgelehnt.${adminNote ? ' Grund: ' + adminNote : ''}`,
        link: '/swap',
      });
    } catch { /* non-fatal */ }

    res.json(swap);
  } catch (error) {
    console.error('RejectSwapRequest error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}

export async function cancelSwapRequest(req: AuthRequest, res: Response): Promise<void> {
  try {
    const swap = await prisma.swapRequest.findUnique({ where: { id: req.params.id } });

    if (!swap) {
      res.status(404).json({ error: 'Nicht gefunden' });
      return;
    }

    if (swap.fromUserId !== req.user!.id && req.user!.role !== 'ADMIN') {
      res.status(403).json({ error: 'Zugriff verweigert' });
      return;
    }

    await prisma.swapRequest.update({
      where: { id: req.params.id },
      data: { status: 'CANCELLED' },
    });

    res.json({ message: 'Tauschanfrage storniert' });
  } catch (error) {
    console.error('CancelSwapRequest error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}
