import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth.middleware';
import { generateScheduleAssignments, detectConflicts, generateWeeklyPlan, generateDayAssignments } from '../services/scheduler.service';
import { exportToExcel, exportToPDF } from '../services/export.service';

export async function getAllSchedules(_req: Request, res: Response): Promise<void> {
  try {
    const schedules = await prisma.weeklySchedule.findMany({
      include: {
        shifts: {
          include: {
            _count: { select: { assignments: true } },
          },
        },
      },
      orderBy: { weekStart: 'desc' },
    });
    res.json(schedules);
  } catch (error) {
    console.error('GetAllSchedules error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}

export async function getScheduleById(req: Request, res: Response): Promise<void> {
  try {
    const schedule = await prisma.weeklySchedule.findUnique({
      where: { id: req.params.id },
      include: {
        shifts: {
          include: {
            slots: { include: { position: true } },
            assignments: {
              include: {
                user: { select: { id: true, name: true, positions: true } },
                slot: { include: { position: true } },
              },
            },
          },
          orderBy: { date: 'asc' },
        },
      },
    });

    if (!schedule) {
      res.status(404).json({ error: 'Dienstplan nicht gefunden' });
      return;
    }

    const conflicts = await detectConflicts(req.params.id);
    res.json({ ...schedule, conflicts });
  } catch (error) {
    console.error('GetScheduleById error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}

export async function createSchedule(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { weekStart, shifts } = req.body;

    if (!weekStart || !shifts || !Array.isArray(shifts)) {
      res.status(400).json({ error: 'weekStart und shifts erforderlich' });
      return;
    }

    const start = new Date(weekStart);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);

    const existing = await prisma.weeklySchedule.findUnique({ where: { weekStart: start } });
    if (existing) {
      res.status(409).json({ error: 'Für diese Woche existiert bereits ein Dienstplan' });
      return;
    }

    const schedule = await prisma.weeklySchedule.create({
      data: {
        weekStart: start,
        weekEnd: end,
        shifts: {
          create: shifts.map((s: any) => ({
            date: new Date(s.date),
            startTime: s.startTime,
            endTime: s.endTime,
            name: s.name,
            slots: {
              create: s.slots.map((sl: any) => ({
                positionId: sl.positionId,
                required: sl.required,
              })),
            },
          })),
        },
      },
      include: {
        shifts: { include: { slots: { include: { position: true } } } },
      },
    });

    res.status(201).json(schedule);
  } catch (error) {
    console.error('CreateSchedule error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}

export async function generateSchedule(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    const result = await generateScheduleAssignments(id);
    res.json(result);
  } catch (error) {
    console.error('GenerateSchedule error:', error);
    res.status(500).json({ error: 'Server-Fehler beim Generieren' });
  }
}

export async function publishSchedule(req: Request, res: Response): Promise<void> {
  try {
    const schedule = await prisma.weeklySchedule.update({
      where: { id: req.params.id },
      data: { status: 'PUBLISHED', publishedAt: new Date() },
    });
    res.json(schedule);
  } catch (error) {
    console.error('PublishSchedule error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}

export async function archiveSchedule(req: Request, res: Response): Promise<void> {
  try {
    const schedule = await prisma.weeklySchedule.update({
      where: { id: req.params.id },
      data: { status: 'ARCHIVED' },
    });
    res.json(schedule);
  } catch (error) {
    console.error('ArchiveSchedule error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}

export async function updateSchedule(req: Request, res: Response): Promise<void> {
  try {
    const { notes } = req.body;
    const schedule = await prisma.weeklySchedule.update({
      where: { id: req.params.id },
      data: { notes },
    });
    res.json(schedule);
  } catch (error) {
    console.error('UpdateSchedule error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}

export async function deleteSchedule(req: Request, res: Response): Promise<void> {
  try {
    await prisma.weeklySchedule.delete({ where: { id: req.params.id } });
    res.json({ message: 'Dienstplan gelöscht' });
  } catch (error) {
    console.error('DeleteSchedule error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}

export async function createAssignment(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { userId, shiftId, slotId } = req.body;

    if (!userId || !shiftId || !slotId) {
      res.status(400).json({ error: 'userId, shiftId und slotId erforderlich' });
      return;
    }

    const assignment = await prisma.assignment.upsert({
      where: { userId_shiftId: { userId, shiftId } },
      create: { userId, shiftId, slotId, isManual: true },
      update: { slotId, isManual: true },
      include: {
        user: { select: { id: true, name: true } },
        slot: { include: { position: true } },
      },
    });

    res.json(assignment);
  } catch (error) {
    console.error('CreateAssignment error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}

export async function deleteAssignment(req: Request, res: Response): Promise<void> {
  try {
    await prisma.assignment.delete({ where: { id: req.params.id } });
    res.json({ message: 'Zuweisung entfernt' });
  } catch (error) {
    console.error('DeleteAssignment error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}

export async function moveAssignment(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { assignmentId, newSlotId, newShiftId } = req.body;

    const existing = await prisma.assignment.findUnique({ where: { id: assignmentId } });
    if (!existing) {
      res.status(404).json({ error: 'Zuweisung nicht gefunden' });
      return;
    }

    // Check no duplicate in target shift
    if (newShiftId && newShiftId !== existing.shiftId) {
      const conflict = await prisma.assignment.findUnique({
        where: { userId_shiftId: { userId: existing.userId, shiftId: newShiftId } },
      });
      if (conflict) {
        res.status(409).json({ error: 'Mitarbeiter ist bereits in dieser Schicht eingeteilt' });
        return;
      }
    }

    const updated = await prisma.assignment.update({
      where: { id: assignmentId },
      data: {
        slotId: newSlotId ?? existing.slotId,
        shiftId: newShiftId ?? existing.shiftId,
        isManual: true,
      },
      include: {
        user: { select: { id: true, name: true } },
        slot: { include: { position: true } },
      },
    });

    res.json(updated);
  } catch (error) {
    console.error('MoveAssignment error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}

export async function getScheduleConflicts(req: Request, res: Response): Promise<void> {
  try {
    const conflicts = await detectConflicts(req.params.id);
    res.json(conflicts);
  } catch (error) {
    console.error('GetConflicts error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}

export async function exportScheduleExcel(req: Request, res: Response): Promise<void> {
  try {
    await exportToExcel(req.params.id, res);
  } catch (error) {
    console.error('ExportExcel error:', error);
    res.status(500).json({ error: 'Export-Fehler' });
  }
}

export async function exportSchedulePDF(req: Request, res: Response): Promise<void> {
  try {
    await exportToPDF(req.params.id, res);
  } catch (error) {
    console.error('ExportPDF error:', error);
    res.status(500).json({ error: 'Export-Fehler' });
  }
}

export async function generateWeekPlan(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    const result = await generateWeeklyPlan(id);
    res.json(result);
  } catch (error) {
    console.error('GenerateWeekPlan error:', error);
    res.status(500).json({ error: 'Server-Fehler beim Wochenplan-Generieren' });
  }
}

export async function generateDay(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    const { date } = req.body;
    if (!date) {
      res.status(400).json({ error: 'date erforderlich (YYYY-MM-DD)' });
      return;
    }
    const result = await generateDayAssignments(id, new Date(date));
    res.json(result);
  } catch (error) {
    console.error('GenerateDay error:', error);
    res.status(500).json({ error: 'Server-Fehler beim Tages-Generieren' });
  }
}

export async function getDashboardStats(_req: Request, res: Response): Promise<void> {
  try {
    const today = new Date();
    const weekStart = new Date(today);
    weekStart.setDate(today.getDate() - today.getDay() + 1);
    weekStart.setHours(0, 0, 0, 0);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6);

    const [totalEmployees, publishedSchedules, latestSchedule, pendingSwaps] = await Promise.all([
      prisma.user.count({ where: { role: 'EMPLOYEE', isActive: true } }),
      prisma.weeklySchedule.count({ where: { status: 'PUBLISHED' } }),
      prisma.weeklySchedule.findFirst({
        where: { weekStart: { gte: weekStart } },
        orderBy: { weekStart: 'asc' },
        include: {
          shifts: {
            include: {
              slots: true,
              assignments: true,
            },
          },
        },
      }),
      prisma.swapRequest.count({ where: { status: 'PENDING' } }),
    ]);

    const fairnessStats = await prisma.fairnessStats.findMany({
      include: { user: { select: { name: true } } },
      orderBy: { totalShifts: 'desc' },
      take: 10,
    });

    const conflicts = latestSchedule
      ? await detectConflicts(latestSchedule.id)
      : [];

    res.json({
      totalEmployees,
      publishedSchedules,
      pendingSwaps,
      currentWeek: latestSchedule
        ? {
            id: latestSchedule.id,
            status: latestSchedule.status,
            score: latestSchedule.score,
            conflicts: conflicts.length,
            understaffedDays: conflicts.filter((c) => c.type === 'UNDERSTAFFED').length,
            overstaffedDays: conflicts.filter((c) => c.type === 'OVERSTAFFED').length,
          }
        : null,
      fairnessStats,
    });
  } catch (error) {
    console.error('GetDashboardStats error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}
