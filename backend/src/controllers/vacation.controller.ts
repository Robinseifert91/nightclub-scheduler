import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import {
  createNotification,
  createNotificationForAdmins,
} from '../services/notification.service';

const prisma = new PrismaClient();

function fullName(user: { firstName: string; lastName: string; name: string }): string {
  return user.firstName && user.lastName
    ? `${user.firstName} ${user.lastName}`
    : user.name;
}

function formatDateDE(date: Date): string {
  return date.toLocaleDateString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

// ── Employee: Urlaubsantrag stellen ───────────────────────────────────────────
export async function createVacationRequest(req: Request, res: Response) {
  const userId = (req as any).user.id;
  const { startDate, endDate, note } = req.body as {
    startDate: string;
    endDate: string;
    note?: string;
  };

  if (!startDate || !endDate) {
    return res.status(400).json({ error: 'Start- und Enddatum erforderlich' });
  }

  const start = new Date(startDate + 'T00:00:00Z');
  const end = new Date(endDate + 'T00:00:00Z');

  if (isNaN(start.getTime()) || isNaN(end.getTime())) {
    return res.status(400).json({ error: 'Ungültiges Datum' });
  }
  if (end < start) {
    return res.status(400).json({ error: 'Enddatum muss nach Startdatum liegen' });
  }

  // Check for overlapping pending/approved requests
  const overlap = await prisma.vacationRequest.findFirst({
    where: {
      userId,
      status: { in: ['PENDING_APPROVAL', 'APPROVED'] },
      startDate: { lte: end },
      endDate: { gte: start },
    },
  });
  if (overlap) {
    return res.status(409).json({ error: 'Es gibt bereits einen Urlaubsantrag für diesen Zeitraum' });
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { firstName: true, lastName: true, name: true },
  });
  if (!user) return res.status(404).json({ error: 'Benutzer nicht gefunden' });

  const request = await prisma.vacationRequest.create({
    data: { userId, startDate: start, endDate: end, note: note ?? null },
    include: { user: { select: { firstName: true, lastName: true, name: true } } },
  });

  // Notify admins
  await createNotificationForAdmins({
    type: 'VACATION_REQUEST',
    title: '🏖️ Neuer Urlaubsantrag',
    message: `${fullName(user)} beantragt Urlaub vom ${formatDateDE(start)} bis ${formatDateDE(end)}.`,
    link: '/admin/requests',
  });

  return res.status(201).json(request);
}

// ── List vacation requests ────────────────────────────────────────────────────
export async function listVacationRequests(req: Request, res: Response) {
  const requestingUser = (req as any).user;

  if (requestingUser.role === 'ADMIN') {
    const { status } = req.query;
    const where = status ? { status: status as any } : {};
    const requests = await prisma.vacationRequest.findMany({
      where,
      include: {
        user: { select: { id: true, firstName: true, lastName: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return res.json(requests);
  }

  // Employee: own requests only
  const requests = await prisma.vacationRequest.findMany({
    where: { userId: requestingUser.id },
    orderBy: { createdAt: 'desc' },
  });
  return res.json(requests);
}

// ── Admin: Genehmigen ─────────────────────────────────────────────────────────
export async function approveVacationRequest(req: Request, res: Response) {
  const { id } = req.params;
  const { adminNote } = req.body as { adminNote?: string };

  const request = await prisma.vacationRequest.findUnique({
    where: { id },
    include: { user: { select: { id: true, firstName: true, lastName: true, name: true, status: true } } },
  });
  if (!request) return res.status(404).json({ error: 'Antrag nicht gefunden' });
  if (request.status !== 'PENDING_APPROVAL') {
    return res.status(400).json({ error: 'Antrag ist nicht mehr ausstehend' });
  }

  // Update request status
  const updated = await prisma.vacationRequest.update({
    where: { id },
    data: { status: 'APPROVED', adminNote: adminNote ?? null },
    include: { user: { select: { id: true, firstName: true, lastName: true, name: true } } },
  });

  // Update user status to Urlaub for the approved period
  await prisma.user.update({
    where: { id: request.userId },
    data: {
      status: 'Urlaub',
      statusFrom: request.startDate,
      statusUntil: request.endDate,
    },
  });

  // Clear plan089 assignments during the vacation period
  const affectedPlans = await prisma.weekly089Plan.findMany({
    where: {
      weekStart: { lte: request.endDate },
      weekEnd:   { gte: request.startDate },
    },
    select: { id: true },
  });
  if (affectedPlans.length > 0) {
    await prisma.plan089Assignment.updateMany({
      where: {
        planId: { in: affectedPlans.map(p => p.id) },
        userId: request.userId,
      },
      data: { userId: null },
    });
  }

  // Notify employee
  await createNotification(request.userId, {
    type: 'VACATION_APPROVED',
    title: '✅ Urlaub genehmigt',
    message: `Dein Urlaubsantrag vom ${formatDateDE(request.startDate)} bis ${formatDateDE(request.endDate)} wurde genehmigt.`,
    link: '/profile',
  });

  return res.json(updated);
}

// ── Admin: Ablehnen ───────────────────────────────────────────────────────────
export async function rejectVacationRequest(req: Request, res: Response) {
  const { id } = req.params;
  const { adminNote } = req.body as { adminNote?: string };

  const request = await prisma.vacationRequest.findUnique({
    where: { id },
    include: { user: { select: { id: true, firstName: true, lastName: true, name: true } } },
  });
  if (!request) return res.status(404).json({ error: 'Antrag nicht gefunden' });
  if (request.status !== 'PENDING_APPROVAL') {
    return res.status(400).json({ error: 'Antrag ist nicht mehr ausstehend' });
  }

  const updated = await prisma.vacationRequest.update({
    where: { id },
    data: { status: 'REJECTED', adminNote: adminNote ?? null },
    include: { user: { select: { id: true, firstName: true, lastName: true, name: true } } },
  });

  // Notify employee
  await createNotification(request.userId, {
    type: 'VACATION_REJECTED',
    title: '❌ Urlaub abgelehnt',
    message: `Dein Urlaubsantrag vom ${formatDateDE(request.startDate)} bis ${formatDateDE(request.endDate)} wurde abgelehnt.${adminNote ? ` Grund: ${adminNote}` : ''}`,
    link: '/profile',
  });

  return res.json(updated);
}

// ── Employee: Antrag zurückziehen ─────────────────────────────────────────────
export async function cancelVacationRequest(req: Request, res: Response) {
  const { id } = req.params;
  const userId = (req as any).user.id;
  const role = (req as any).user.role;

  const request = await prisma.vacationRequest.findUnique({ where: { id } });
  if (!request) return res.status(404).json({ error: 'Antrag nicht gefunden' });
  if (role !== 'ADMIN' && request.userId !== userId) {
    return res.status(403).json({ error: 'Zugriff verweigert' });
  }
  if (request.status !== 'PENDING_APPROVAL') {
    return res.status(400).json({ error: 'Nur ausstehende Anträge können zurückgezogen werden' });
  }

  await prisma.vacationRequest.update({
    where: { id },
    data: { status: 'CANCELLED' },
  });

  return res.json({ success: true });
}
