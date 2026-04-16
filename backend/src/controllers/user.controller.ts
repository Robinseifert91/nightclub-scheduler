import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth.middleware';

export async function getAllUsers(req: AuthRequest, res: Response): Promise<void> {
  try {
    // Auto-Reset: abgelaufene Krank/Urlaub-Status → Aktiv
    const now = new Date();
    await prisma.user.updateMany({
      where: { status: { in: ['Krank', 'Urlaub'] }, statusUntil: { lt: now } },
      data: { status: 'Aktiv', statusFrom: null, statusUntil: null },
    });

    const users = await prisma.user.findMany({
      where: { role: 'EMPLOYEE' },
      include: { positions: true, fairnessStats: true },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
    });
    res.json(users.map(({ password: _, ...u }) => u));
  } catch (error) {
    console.error('GetAllUsers error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}

export async function getUserById(req: Request, res: Response): Promise<void> {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.params.id },
      include: {
        positions: true,
        fairnessStats: true,
        assignments: {
          include: { shift: true, slot: { include: { position: true } } },
          orderBy: { shift: { date: 'desc' } },
          take: 20,
        },
      },
    });

    if (!user) {
      res.status(404).json({ error: 'Benutzer nicht gefunden' });
      return;
    }

    const { password: _, ...safeUser } = user;
    res.json(safeUser);
  } catch (error) {
    console.error('GetUserById error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}

export async function createUser(req: AuthRequest, res: Response): Promise<void> {
  try {
    const {
      firstName = '', lastName = '', email, password, phone,
      positionIds, employmentType, minShiftsPerWeek, maxShiftsPerWeek,
      weekendPreference, pairWith,
      status = 'Aktiv', statusFrom, statusUntil,
    } = req.body;

    if (!email || !password) {
      res.status(400).json({ error: 'E-Mail und Passwort erforderlich' });
      return;
    }

    const name = [firstName, lastName].filter(Boolean).join(' ') || email;

    const existing = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (existing) {
      res.status(409).json({ error: 'E-Mail bereits vergeben' });
      return;
    }

    const hashed = await bcrypt.hash(password, 12);
    const user = await prisma.user.create({
      data: {
        email: email.toLowerCase(),
        name,
        firstName,
        lastName,
        password: hashed,
        phone,
        status,
        ...(statusFrom && { statusFrom: new Date(statusFrom) }),
        ...(statusUntil && { statusUntil: new Date(statusUntil) }),
        ...(employmentType && { employmentType }),
        ...(maxShiftsPerWeek != null && { maxShiftsPerWeek: Number(maxShiftsPerWeek) }),
        ...(minShiftsPerWeek != null && { minShiftsPerWeek: Number(minShiftsPerWeek) }),
        ...(weekendPreference && { weekendPreference }),
        ...(pairWith && { pairWith }),
        positions: positionIds ? { connect: positionIds.map((id: string) => ({ id })) } : undefined,
      },
      include: { positions: true },
    });

    await prisma.fairnessStats.create({
      data: { userId: user.id, updatedAt: new Date() },
    });

    const { password: _, ...safeUser } = user;
    res.status(201).json(safeUser);
  } catch (error) {
    console.error('CreateUser error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}

export async function updateUser(req: Request, res: Response): Promise<void> {
  try {
    const {
      firstName, lastName, phone, positionIds, isActive,
      employmentType, minShiftsPerWeek, maxShiftsPerWeek,
      weekendPreference, pairWith,
      status, statusFrom, statusUntil,
    } = req.body;

    // Validate: Krank/Urlaub require date range
    if ((status === 'Krank' || status === 'Urlaub') && (!statusFrom || !statusUntil)) {
      res.status(400).json({ error: `Status „${status}" erfordert Zeitraum (Von und Bis Datum)` });
      return;
    }

    // Recalculate name from firstName/lastName if provided
    let nameUpdate: string | undefined;
    if (firstName !== undefined || lastName !== undefined) {
      const existing = await prisma.user.findUnique({
        where: { id: req.params.id },
        select: { firstName: true, lastName: true },
      });
      const fn = firstName !== undefined ? firstName : (existing?.firstName ?? '');
      const ln = lastName !== undefined ? lastName : (existing?.lastName ?? '');
      nameUpdate = [fn, ln].filter(Boolean).join(' ') || existing?.firstName || '';
    }

    const user = await prisma.user.update({
      where: { id: req.params.id },
      data: {
        ...(firstName !== undefined && { firstName }),
        ...(lastName !== undefined && { lastName }),
        ...(nameUpdate !== undefined && { name: nameUpdate }),
        ...(phone !== undefined && { phone }),
        ...(isActive !== undefined && { isActive }),
        ...(employmentType !== undefined && { employmentType }),
        ...(minShiftsPerWeek !== undefined && { minShiftsPerWeek: minShiftsPerWeek === null ? null : Number(minShiftsPerWeek) }),
        ...(maxShiftsPerWeek !== undefined && { maxShiftsPerWeek: maxShiftsPerWeek === null ? null : Number(maxShiftsPerWeek) }),
        ...(weekendPreference !== undefined && { weekendPreference }),
        ...(pairWith !== undefined && { pairWith }),
        ...(status !== undefined && { status }),
        ...(statusFrom !== undefined && { statusFrom: statusFrom ? new Date(statusFrom) : null }),
        ...(statusUntil !== undefined && { statusUntil: statusUntil ? new Date(statusUntil) : null }),
        ...(positionIds && {
          positions: { set: positionIds.map((id: string) => ({ id })) },
        }),
      },
      include: { positions: true, fairnessStats: true },
    });

    const { password: _, ...safeUser } = user;
    res.json(safeUser);
  } catch (error) {
    console.error('UpdateUser error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}

export async function deleteUser(req: Request, res: Response): Promise<void> {
  try {
    await prisma.user.update({
      where: { id: req.params.id },
      data: { isActive: false },
    });
    res.json({ message: 'Mitarbeiter deaktiviert' });
  } catch (error) {
    console.error('DeleteUser error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}

export async function getUserAssignments(req: Request, res: Response): Promise<void> {
  try {
    const assignments = await prisma.assignment.findMany({
      where: { userId: req.params.id },
      include: {
        shift: { include: { schedule: true } },
        slot: { include: { position: true } },
      },
      orderBy: { shift: { date: 'desc' } },
      take: 50,
    });
    res.json(assignments);
  } catch (error) {
    console.error('GetUserAssignments error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}

export async function getPositions(_req: Request, res: Response): Promise<void> {
  try {
    const positions = await prisma.position.findMany({ orderBy: { name: 'asc' } });
    res.json(positions);
  } catch (error) {
    console.error('GetPositions error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}
