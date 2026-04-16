import { Response } from 'express';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth.middleware';

export async function getMyAvailability(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { from, to } = req.query;
    const userId = req.user!.id;

    const where: any = { userId };
    if (from && to) {
      where.date = {
        gte: new Date(from as string),
        lte: new Date(to as string),
      };
    }

    const availability = await prisma.availability.findMany({
      where,
      orderBy: { date: 'asc' },
    });

    res.json(availability);
  } catch (error) {
    console.error('GetMyAvailability error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}

export async function getAllAvailability(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { weekStart } = req.params;
    const start = new Date(weekStart);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);

    const availability = await prisma.availability.findMany({
      where: { date: { gte: start, lte: end } },
      include: {
        user: { select: { id: true, name: true, firstName: true, lastName: true, positions: true } },
      },
      orderBy: [{ date: 'asc' }, { user: { name: 'asc' } }],
    });

    res.json(availability);
  } catch (error) {
    console.error('GetAllAvailability error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}

export async function setAvailability(req: AuthRequest, res: Response): Promise<void> {
  try {
    const {
      date, status, preferredPositionId, preferredPartnerId,
      preferredBar, shiftPreference, notes,
    } = req.body;
    const userId = req.user!.id;

    if (!date || !status) {
      res.status(400).json({ error: 'Datum und Status erforderlich' });
      return;
    }

    const validStatuses = ['AVAILABLE', 'UNAVAILABLE', 'PREFERRED'];
    if (!validStatuses.includes(status)) {
      res.status(400).json({ error: 'Ungültiger Status' });
      return;
    }

    const availability = await prisma.availability.upsert({
      where: { userId_date: { userId, date: new Date(date) } },
      update: {
        status,
        preferredPositionId: preferredPositionId ?? null,
        preferredPartnerId: preferredPartnerId ?? null,
        preferredBar: preferredBar ?? null,
        shiftPreference: shiftPreference ?? null,
        notes: notes ?? null,
      },
      create: {
        userId,
        date: new Date(date),
        status,
        preferredPositionId: preferredPositionId ?? null,
        preferredPartnerId: preferredPartnerId ?? null,
        preferredBar: preferredBar ?? null,
        shiftPreference: shiftPreference ?? null,
        notes: notes ?? null,
      },
    });

    res.json(availability);
  } catch (error) {
    console.error('SetAvailability error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}

export async function setBulkAvailability(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { entries } = req.body;
    const userId = req.user!.id;

    if (!Array.isArray(entries) || entries.length === 0) {
      res.status(400).json({ error: 'Einträge erforderlich' });
      return;
    }

    const results = await Promise.all(
      entries.map((entry: any) =>
        prisma.availability.upsert({
          where: { userId_date: { userId, date: new Date(entry.date) } },
          update: {
            status: entry.status,
            preferredPositionId: entry.preferredPositionId ?? null,
            preferredPartnerId: entry.preferredPartnerId ?? null,
            preferredBar: entry.preferredBar ?? null,
            shiftPreference: entry.shiftPreference ?? null,
            notes: entry.notes ?? null,
          },
          create: {
            userId,
            date: new Date(entry.date),
            status: entry.status,
            preferredPositionId: entry.preferredPositionId ?? null,
            preferredPartnerId: entry.preferredPartnerId ?? null,
            preferredBar: entry.preferredBar ?? null,
            shiftPreference: entry.shiftPreference ?? null,
            notes: entry.notes ?? null,
          },
        })
      )
    );

    res.json(results);
  } catch (error) {
    console.error('SetBulkAvailability error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}

export async function deleteAvailability(req: AuthRequest, res: Response): Promise<void> {
  try {
    const avail = await prisma.availability.findUnique({ where: { id: req.params.id } });

    if (!avail) {
      res.status(404).json({ error: 'Nicht gefunden' });
      return;
    }

    if (avail.userId !== req.user!.id && req.user!.role !== 'ADMIN') {
      res.status(403).json({ error: 'Zugriff verweigert' });
      return;
    }

    await prisma.availability.delete({ where: { id: req.params.id } });
    res.json({ message: 'Gelöscht' });
  } catch (error) {
    console.error('DeleteAvailability error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}
