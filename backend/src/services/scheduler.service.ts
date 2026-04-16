import { prisma } from '../lib/prisma';
import { AvailabilityStatus } from '@prisma/client';
import { isPreHoliday } from './holiday.service';

export interface Conflict {
  type: 'UNDERSTAFFED' | 'OVERSTAFFED' | 'DUPLICATE' | 'RULE_VIOLATION' | 'WEEKLY_CAP_EXCEEDED' | 'FEST_UNDERASSIGNED';
  shiftId: string;
  slotId?: string;
  message: string;
  severity: 'error' | 'warning';
}

export interface ScheduleGenerationResult {
  assignmentsCreated: number;
  conflicts: Conflict[];
  score: number;
  suggestions: string[];
}

interface CandidateScore {
  userId: string;
  score: number;
  reason: string[];
}

function calculateScore(
  employee: {
    id: string;
    positions: { id: string }[];
    fairnessStats: { totalShifts: number; weekendShifts: number } | null;
  },
  slotPositionId: string,
  availability: {
    status: AvailabilityStatus;
    preferredPositionId: string | null;
    preferredPartnerId: string | null;
  },
  maxShiftsInPool: number,
  assignedInShift: Set<string>,
  preferredPartnerAssigned: boolean
): CandidateScore | null {
  const reasons: string[] = [];

  // Hard constraints
  if (assignedInShift.has(employee.id)) return null;
  if (availability.status === AvailabilityStatus.UNAVAILABLE) return null;
  if (!employee.positions.some((p) => p.id === slotPositionId)) return null;

  let score = 0;

  // Availability score (0-40 points)
  if (availability.status === AvailabilityStatus.PREFERRED) {
    score += 40;
    reasons.push('Bevorzugt verfügbar (+40)');
  } else {
    score += 20;
    reasons.push('Verfügbar (+20)');
  }

  // Position preference (0-10 points)
  if (availability.preferredPositionId === slotPositionId) {
    score += 10;
    reasons.push('Wunschposition (+10)');
  }

  // Fairness bonus (0-20 points) — fewer historical shifts = higher score
  const totalShifts = employee.fairnessStats?.totalShifts ?? 0;
  const fairnessBonus =
    maxShiftsInPool > 0 ? Math.round(20 * (1 - totalShifts / (maxShiftsInPool + 1))) : 20;
  score += Math.max(0, fairnessBonus);
  if (fairnessBonus > 10) reasons.push(`Fairness-Bonus (+${fairnessBonus})`);

  // Partner preference (0-15 points)
  if (availability.preferredPartnerId && preferredPartnerAssigned) {
    score += 15;
    reasons.push('Wunschpartner anwesend (+15)');
  }

  return { userId: employee.id, score, reason: reasons };
}

/** Berechnet den benötigten Personalstand für eine Position an einem bestimmten Tag */
function computeRequiredStaff(
  position: { requiredStaffNormal: number; requiredStaffHoliday: number; excludeOnHoliday: boolean },
  date: Date
): number {
  const dow = date.getDay(); // 0=So, 5=Fr, 6=Sa
  const isFriSat = dow === 5 || dow === 6;
  const preHoliday = isPreHoliday(date);

  if (preHoliday && !position.excludeOnHoliday) return position.requiredStaffHoliday;
  if (isFriSat) return position.requiredStaffNormal + 1;
  return position.requiredStaffNormal;
}

/** Bestehende Funktion – unverändert für Rückwärtskompatibilität */
export async function generateScheduleAssignments(
  scheduleId: string
): Promise<ScheduleGenerationResult> {
  // Clear existing auto-generated assignments
  await prisma.assignment.deleteMany({
    where: { shiftId: { in: await getShiftIds(scheduleId) }, isManual: false },
  });

  const schedule = await prisma.weeklySchedule.findUnique({
    where: { id: scheduleId },
    include: {
      shifts: {
        include: {
          slots: { include: { position: true } },
        },
        orderBy: { date: 'asc' },
      },
    },
  });

  if (!schedule) throw new Error('Dienstplan nicht gefunden');

  const employees = await prisma.user.findMany({
    where: { role: 'EMPLOYEE', isActive: true },
    include: { positions: true, fairnessStats: true },
  });

  const availabilities = await prisma.availability.findMany({
    where: { date: { gte: schedule.weekStart, lte: schedule.weekEnd } },
  });

  const availMap = new Map<string, Map<string, (typeof availabilities)[0]>>();
  for (const emp of employees) availMap.set(emp.id, new Map());
  for (const avail of availabilities) {
    const dateStr = avail.date.toISOString().split('T')[0];
    availMap.get(avail.userId)?.set(dateStr, avail);
  }

  const maxShifts = Math.max(...employees.map((e) => e.fairnessStats?.totalShifts ?? 0), 1);
  const conflicts: Conflict[] = [];
  const suggestions: string[] = [];
  let totalAssigned = 0;

  const shiftAssignedUsers = new Map<string, Set<string>>();
  const sessionShiftCount = new Map<string, number>();
  employees.forEach((e) => sessionShiftCount.set(e.id, 0));

  const assignmentsToCreate: { userId: string; shiftId: string; slotId: string; score: number }[] = [];

  for (const shift of schedule.shifts) {
    const shiftDateStr = shift.date.toISOString().split('T')[0];
    const assignedSet = new Set<string>();
    shiftAssignedUsers.set(shift.id, assignedSet);

    for (const slot of shift.slots) {
      const candidates: CandidateScore[] = [];

      for (const emp of employees) {
        const avail = availMap.get(emp.id)?.get(shiftDateStr);
        if (!avail || avail.status === AvailabilityStatus.UNAVAILABLE) continue;
        if (!emp.positions.some((p) => p.id === slot.positionId)) continue;
        if (assignedSet.has(emp.id)) continue;

        const preferredPartnerAssigned = !!avail.preferredPartnerId && assignedSet.has(avail.preferredPartnerId);
        const historicalShifts = emp.fairnessStats?.totalShifts ?? 0;
        const sessionShifts = sessionShiftCount.get(emp.id) ?? 0;
        const combinedShifts = historicalShifts + sessionShifts * 2;

        const fakeEmp = {
          ...emp,
          fairnessStats: emp.fairnessStats
            ? { ...emp.fairnessStats, totalShifts: combinedShifts }
            : { totalShifts: combinedShifts, weekendShifts: 0 },
        };

        const result = calculateScore(fakeEmp, slot.positionId, avail, maxShifts + sessionShiftCount.size, assignedSet, preferredPartnerAssigned);
        if (result) candidates.push(result);
      }

      candidates.sort((a, b) => b.score - a.score);

      let filled = 0;
      for (const candidate of candidates) {
        if (filled >= slot.required) break;
        assignmentsToCreate.push({ userId: candidate.userId, shiftId: shift.id, slotId: slot.id, score: candidate.score });
        assignedSet.add(candidate.userId);
        filled++;
        totalAssigned++;
        sessionShiftCount.set(candidate.userId, (sessionShiftCount.get(candidate.userId) ?? 0) + 1);
      }

      if (filled < slot.required) {
        conflicts.push({
          type: 'UNDERSTAFFED', shiftId: shift.id, slotId: slot.id,
          message: `Unterbesetzt: ${filled}/${slot.required} für "${slot.position.name}" am ${formatDate(shift.date)}`,
          severity: 'error',
        });
        suggestions.push(`Für "${slot.position.name}" am ${formatDate(shift.date)}: ${slot.required - filled} weitere Mitarbeiter nötig.`);
      }
    }
  }

  if (assignmentsToCreate.length > 0) {
    await prisma.$transaction(
      assignmentsToCreate.map((a) =>
        prisma.assignment.upsert({
          where: { userId_shiftId: { userId: a.userId, shiftId: a.shiftId } },
          create: { userId: a.userId, shiftId: a.shiftId, slotId: a.slotId, score: a.score, isManual: false },
          update: { slotId: a.slotId, score: a.score, isManual: false },
        })
      )
    );
  }

  const totalRequired = schedule.shifts.reduce((acc, s) => acc + s.slots.reduce((a, sl) => a + sl.required, 0), 0);
  const fillRate = totalRequired > 0 ? totalAssigned / totalRequired : 1;
  const errorPenalty = conflicts.filter((c) => c.severity === 'error').length * 8;
  const warningPenalty = conflicts.filter((c) => c.severity === 'warning').length * 3;
  const score = Math.max(0, Math.round(fillRate * 100 - errorPenalty - warningPenalty));

  await prisma.weeklySchedule.update({ where: { id: scheduleId }, data: { score } });

  for (const [userId, count] of sessionShiftCount.entries()) {
    if (count > 0) {
      await prisma.fairnessStats.upsert({
        where: { userId },
        create: { userId, totalShifts: count, weekendShifts: 0, updatedAt: new Date() },
        update: { totalShifts: { increment: count }, updatedAt: new Date() },
      });
    }
  }

  return { assignmentsCreated: totalAssigned, conflicts, score, suggestions };
}

/**
 * Neue Funktion: Erstellt die vollständige Wochenstruktur (Shifts + Slots) und
 * weist dann alle Mitarbeiter intelligent zu (MINIJOB-Cap, FEST-Garantie, Feiertage).
 */
export async function generateWeeklyPlan(scheduleId: string): Promise<ScheduleGenerationResult> {
  const schedule = await prisma.weeklySchedule.findUnique({ where: { id: scheduleId } });
  if (!schedule) throw new Error('Dienstplan nicht gefunden');

  const allPositions = await prisma.position.findMany();
  const weekDays = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

  // Für jeden Tag der Woche Shift + Slots anlegen/aktualisieren
  for (let i = 0; i < 7; i++) {
    const date = new Date(schedule.weekStart);
    date.setDate(date.getDate() + i);
    const dayName = weekDays[i];

    // Shift für diesen Tag suchen oder anlegen
    let shift = await prisma.shift.findFirst({ where: { scheduleId, date } });
    if (!shift) {
      shift = await prisma.shift.create({
        data: { scheduleId, date, startTime: '21:00', endTime: '05:00', name: dayName },
      });
    }

    // ShiftSlots für alle Positionen anlegen/aktualisieren
    for (const position of allPositions) {
      const required = computeRequiredStaff(position, date);
      const existingSlot = await prisma.shiftSlot.findFirst({
        where: { shiftId: shift.id, positionId: position.id },
      });
      if (existingSlot) {
        await prisma.shiftSlot.update({ where: { id: existingSlot.id }, data: { required } });
      } else {
        await prisma.shiftSlot.create({ data: { shiftId: shift.id, positionId: position.id, required } });
      }
    }
  }

  // Alle auto-generierten Assignments löschen
  const shiftIds = await getShiftIds(scheduleId);
  await prisma.assignment.deleteMany({ where: { shiftId: { in: shiftIds }, isManual: false } });

  // Aktualisiertes Schedule laden
  const fullSchedule = await prisma.weeklySchedule.findUnique({
    where: { id: scheduleId },
    include: {
      shifts: {
        include: { slots: { include: { position: true } } },
        orderBy: { date: 'asc' },
      },
    },
  });
  if (!fullSchedule) throw new Error('Dienstplan nach Aufbau nicht gefunden');

  // Mitarbeiter laden mit allen neuen Feldern
  const employees = await prisma.user.findMany({
    where: { role: 'EMPLOYEE', isActive: true },
    include: { positions: true, fairnessStats: true },
  });

  const availabilities = await prisma.availability.findMany({
    where: { date: { gte: fullSchedule.weekStart, lte: fullSchedule.weekEnd } },
  });

  const availMap = new Map<string, Map<string, (typeof availabilities)[0]>>();
  for (const emp of employees) availMap.set(emp.id, new Map());
  for (const avail of availabilities) {
    availMap.get(avail.userId)?.set(avail.date.toISOString().split('T')[0], avail);
  }

  const maxShifts = Math.max(...employees.map((e) => e.fairnessStats?.totalShifts ?? 0), 1);
  const conflicts: Conflict[] = [];
  const suggestions: string[] = [];
  let totalAssigned = 0;

  const sessionShiftCount = new Map<string, number>();
  employees.forEach((e) => sessionShiftCount.set(e.id, 0));

  const assignmentsToCreate: { userId: string; shiftId: string; slotId: string; score: number }[] = [];
  // Für Duplicate-Prevention innerhalb einer Schicht
  const shiftAssignedUsers = new Map<string, Set<string>>();

  for (const shift of fullSchedule.shifts) {
    const shiftDateStr = shift.date.toISOString().split('T')[0];
    const shiftDate = new Date(shift.date);
    const dow = shiftDate.getDay();
    const isWeekendDay = dow === 5 || dow === 6 || dow === 0;
    const assignedSet = new Set<string>();
    shiftAssignedUsers.set(shift.id, assignedSet);

    for (const slot of shift.slots) {
      const candidates: CandidateScore[] = [];

      for (const emp of employees) {
        const avail = availMap.get(emp.id)?.get(shiftDateStr);
        if (!avail || avail.status === AvailabilityStatus.UNAVAILABLE) continue;
        if (!emp.positions.some((p) => p.id === slot.positionId)) continue;
        if (assignedSet.has(emp.id)) continue;

        // MINIJOB-Cap: harte Grenze
        const weeklyCount = sessionShiftCount.get(emp.id) ?? 0;
        const maxW = (emp as any).maxShiftsPerWeek as number | null;
        if (emp.employmentType === 'MINIJOB' && maxW != null && weeklyCount >= maxW) continue;

        const preferredPartnerAssigned = !!avail.preferredPartnerId && assignedSet.has(avail.preferredPartnerId);
        const historicalShifts = emp.fairnessStats?.totalShifts ?? 0;
        const sessionShifts = sessionShiftCount.get(emp.id) ?? 0;
        const combinedShifts = historicalShifts + sessionShifts * 2;

        const fakeEmp = {
          ...emp,
          fairnessStats: emp.fairnessStats
            ? { ...emp.fairnessStats, totalShifts: combinedShifts }
            : { totalShifts: combinedShifts, weekendShifts: 0 },
        };

        const result = calculateScore(fakeEmp, slot.positionId, avail, maxShifts + sessionShiftCount.size, assignedSet, preferredPartnerAssigned);
        if (!result) continue;

        let extraScore = result.score;

        // Wochenend-Präferenz
        if (isWeekendDay) {
          const pref = (emp as any).weekendPreference as string;
          const weekendShifts = emp.fairnessStats?.weekendShifts ?? 0;
          if (pref === 'PREFER_SAT' && dow === 6) extraScore += 15;
          if (pref === 'PREFER_SUN' && dow === 0) extraScore += 15;
          if (pref === 'MAX_ONE' && weekendShifts >= 1) extraScore -= 20;
        }

        // pairWith-Bonus (weiche Regel)
        const pairWith = (emp as any).pairWith as string[];
        if (pairWith && pairWith.some((partnerId) => assignedSet.has(partnerId))) {
          extraScore += 15;
        }

        candidates.push({ ...result, score: extraScore });
      }

      candidates.sort((a, b) => b.score - a.score);

      let filled = 0;
      for (const candidate of candidates) {
        if (filled >= slot.required) break;
        assignmentsToCreate.push({ userId: candidate.userId, shiftId: shift.id, slotId: slot.id, score: candidate.score });
        assignedSet.add(candidate.userId);
        filled++;
        totalAssigned++;
        sessionShiftCount.set(candidate.userId, (sessionShiftCount.get(candidate.userId) ?? 0) + 1);
      }

      if (filled < slot.required) {
        conflicts.push({
          type: 'UNDERSTAFFED', shiftId: shift.id, slotId: slot.id,
          message: `Unterbesetzt: ${filled}/${slot.required} für "${slot.position.name}" am ${formatDate(shift.date)}`,
          severity: 'error',
        });
        suggestions.push(`Für "${slot.position.name}" am ${formatDate(shift.date)}: ${slot.required - filled} weitere Mitarbeiter nötig.`);
      }
    }
  }

  // FEST-Auffüll-Pass: sicherstellen dass FEST-Mitarbeiter minShiftsPerWeek erreichen
  const festEmployees = employees.filter((e) => e.employmentType === 'FEST');
  for (const emp of festEmployees) {
    const minW = (emp as any).minShiftsPerWeek as number | null;
    if (!minW) continue;
    const currentCount = sessionShiftCount.get(emp.id) ?? 0;
    if (currentCount >= minW) continue;

    // Versuche freie Slots zu finden
    for (const shift of fullSchedule.shifts) {
      if ((sessionShiftCount.get(emp.id) ?? 0) >= minW) break;
      const assignedSet = shiftAssignedUsers.get(shift.id)!;
      if (assignedSet.has(emp.id)) continue;

      const shiftDateStr = shift.date.toISOString().split('T')[0];
      const avail = availMap.get(emp.id)?.get(shiftDateStr);
      if (!avail || avail.status === AvailabilityStatus.UNAVAILABLE) continue;

      for (const slot of shift.slots) {
        if (!emp.positions.some((p) => p.id === slot.positionId)) continue;
        // Prüfe ob Slot noch Platz hat (less assignments than required)
        const slotCount = assignmentsToCreate.filter((a) => a.shiftId === shift.id && a.slotId === slot.id).length;
        if (slotCount >= slot.required) continue;

        assignmentsToCreate.push({ userId: emp.id, shiftId: shift.id, slotId: slot.id, score: 0 });
        assignedSet.add(emp.id);
        sessionShiftCount.set(emp.id, (sessionShiftCount.get(emp.id) ?? 0) + 1);
        totalAssigned++;
        break;
      }
    }
  }

  // Bulk-Create
  if (assignmentsToCreate.length > 0) {
    await prisma.$transaction(
      assignmentsToCreate.map((a) =>
        prisma.assignment.upsert({
          where: { userId_shiftId: { userId: a.userId, shiftId: a.shiftId } },
          create: { userId: a.userId, shiftId: a.shiftId, slotId: a.slotId, score: a.score, isManual: false },
          update: { slotId: a.slotId, score: a.score, isManual: false },
        })
      )
    );
  }

  // Score berechnen
  const totalRequired = fullSchedule.shifts.reduce((acc, s) => acc + s.slots.reduce((a, sl) => a + sl.required, 0), 0);
  const fillRate = totalRequired > 0 ? totalAssigned / totalRequired : 1;
  const errorPenalty = conflicts.filter((c) => c.severity === 'error').length * 8;
  const warningPenalty = conflicts.filter((c) => c.severity === 'warning').length * 3;
  const score = Math.max(0, Math.round(fillRate * 100 - errorPenalty - warningPenalty));

  await prisma.weeklySchedule.update({ where: { id: scheduleId }, data: { score } });

  // FairnessStats aktualisieren
  for (const [userId, count] of sessionShiftCount.entries()) {
    if (count > 0) {
      const shiftsInWeek = fullSchedule.shifts.filter((s) => {
        const dow = s.date.getDay();
        return dow === 5 || dow === 6;
      });
      const weekendCount = assignmentsToCreate.filter(
        (a) => a.userId === userId && shiftsInWeek.some((s) => s.id === a.shiftId)
      ).length;

      await prisma.fairnessStats.upsert({
        where: { userId },
        create: { userId, totalShifts: count, weekendShifts: weekendCount, updatedAt: new Date() },
        update: { totalShifts: { increment: count }, weekendShifts: { increment: weekendCount }, updatedAt: new Date() },
      });
    }
  }

  // Wöchentliche Konflikte prüfen (FEST unter-/MINIJOB überschritten)
  for (const emp of employees) {
    const count = sessionShiftCount.get(emp.id) ?? 0;
    const maxW = (emp as any).maxShiftsPerWeek as number | null;
    const minW = (emp as any).minShiftsPerWeek as number | null;

    if (emp.employmentType === 'MINIJOB' && maxW != null && count > maxW) {
      conflicts.push({
        type: 'WEEKLY_CAP_EXCEEDED', shiftId: '',
        message: `${emp.name} (MINIJOB) hat ${count} Schichten – Maximum: ${maxW}`,
        severity: 'warning',
      });
    }
    if (emp.employmentType === 'FEST' && minW != null && count < minW) {
      conflicts.push({
        type: 'FEST_UNDERASSIGNED', shiftId: '',
        message: `${emp.name} (FEST) hat nur ${count} Schichten – Minimum: ${minW}`,
        severity: 'warning',
      });
    }
  }

  return { assignmentsCreated: totalAssigned, conflicts, score, suggestions };
}

/**
 * Neue Funktion: Berechnet nur einen einzelnen Tag neu (ohne den Rest der Woche zu ändern).
 */
export async function generateDayAssignments(
  scheduleId: string,
  date: Date
): Promise<{ assignmentsCreated: number; conflicts: Conflict[] }> {
  // Shift für diesen Tag finden
  const dateStart = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const shift = await prisma.shift.findFirst({
    where: { scheduleId, date: dateStart },
    include: { slots: { include: { position: true } } },
  });

  if (!shift) throw new Error(`Kein Shift für dieses Datum gefunden: ${dateStart.toISOString()}`);

  // Nur auto-generierte Assignments dieses Shifts löschen
  await prisma.assignment.deleteMany({ where: { shiftId: shift.id, isManual: false } });

  // Alle anderen Shifts der Woche (für weekly count)
  const allShiftIds = await getShiftIds(scheduleId);
  const otherShiftIds = allShiftIds.filter((id) => id !== shift.id);

  // Mitarbeiter laden
  const employees = await prisma.user.findMany({
    where: { role: 'EMPLOYEE', isActive: true },
    include: { positions: true, fairnessStats: true },
  });

  // Weekly counts ohne diesen Tag berechnen
  const weeklyCountByUser = new Map<string, number>();
  for (const emp of employees) {
    if (otherShiftIds.length > 0) {
      const count = await prisma.assignment.count({
        where: { userId: emp.id, shiftId: { in: otherShiftIds } },
      });
      weeklyCountByUser.set(emp.id, count);
    } else {
      weeklyCountByUser.set(emp.id, 0);
    }
  }

  // Verfügbarkeiten für diesen Tag
  const dateStr = dateStart.toISOString().split('T')[0];
  const availabilities = await prisma.availability.findMany({
    where: { date: dateStart },
  });
  const availByUser = new Map(availabilities.map((a) => [a.userId, a]));

  const maxShifts = Math.max(...employees.map((e) => e.fairnessStats?.totalShifts ?? 0), 1);
  const conflicts: Conflict[] = [];
  const assignedSet = new Set<string>();
  const assignmentsToCreate: { userId: string; shiftId: string; slotId: string; score: number }[] = [];

  const dow = dateStart.getDay();
  const isWeekendDay = dow === 5 || dow === 6 || dow === 0;

  for (const slot of shift.slots) {
    const candidates: CandidateScore[] = [];

    for (const emp of employees) {
      const avail = availByUser.get(emp.id);
      if (!avail || avail.status === AvailabilityStatus.UNAVAILABLE) continue;
      if (!emp.positions.some((p) => p.id === slot.positionId)) continue;
      if (assignedSet.has(emp.id)) continue;

      // MINIJOB-Cap (inkl. andere Schichten dieser Woche)
      const weeklyCount = weeklyCountByUser.get(emp.id) ?? 0;
      const maxW = (emp as any).maxShiftsPerWeek as number | null;
      if (emp.employmentType === 'MINIJOB' && maxW != null && weeklyCount >= maxW) continue;

      const preferredPartnerAssigned = !!avail.preferredPartnerId && assignedSet.has(avail.preferredPartnerId);
      const result = calculateScore(emp, slot.positionId, avail, maxShifts, assignedSet, preferredPartnerAssigned);
      if (!result) continue;

      let extraScore = result.score;

      // Wochenend-Präferenz
      if (isWeekendDay) {
        const pref = (emp as any).weekendPreference as string;
        const weekendShifts = emp.fairnessStats?.weekendShifts ?? 0;
        if (pref === 'PREFER_SAT' && dow === 6) extraScore += 15;
        if (pref === 'PREFER_SUN' && dow === 0) extraScore += 15;
        if (pref === 'MAX_ONE' && weekendShifts >= 1) extraScore -= 20;
      }

      // pairWith-Bonus
      const pairWith = (emp as any).pairWith as string[];
      if (pairWith && pairWith.some((id) => assignedSet.has(id))) extraScore += 15;

      candidates.push({ ...result, score: extraScore });
    }

    candidates.sort((a, b) => b.score - a.score);

    let filled = 0;
    for (const candidate of candidates) {
      if (filled >= slot.required) break;
      assignmentsToCreate.push({ userId: candidate.userId, shiftId: shift.id, slotId: slot.id, score: candidate.score });
      assignedSet.add(candidate.userId);
      filled++;
    }

    if (filled < slot.required) {
      conflicts.push({
        type: 'UNDERSTAFFED', shiftId: shift.id, slotId: slot.id,
        message: `Unterbesetzt: ${filled}/${slot.required} für "${slot.position.name}" am ${formatDate(dateStart)}`,
        severity: 'error',
      });
    }
  }

  if (assignmentsToCreate.length > 0) {
    await prisma.$transaction(
      assignmentsToCreate.map((a) =>
        prisma.assignment.upsert({
          where: { userId_shiftId: { userId: a.userId, shiftId: a.shiftId } },
          create: { userId: a.userId, shiftId: a.shiftId, slotId: a.slotId, score: a.score, isManual: false },
          update: { slotId: a.slotId, score: a.score, isManual: false },
        })
      )
    );
  }

  return { assignmentsCreated: assignmentsToCreate.length, conflicts };
}

export async function detectConflicts(scheduleId: string): Promise<Conflict[]> {
  const conflicts: Conflict[] = [];
  const shiftIds = await getShiftIds(scheduleId);

  const shifts = await prisma.shift.findMany({
    where: { id: { in: shiftIds } },
    include: {
      slots: { include: { position: true } },
      assignments: { include: { user: true, slot: true } },
    },
  });

  for (const shift of shifts) {
    for (const slot of shift.slots) {
      const slotAssignments = shift.assignments.filter((a) => a.slotId === slot.id);
      const count = slotAssignments.length;

      if (count < slot.required) {
        conflicts.push({
          type: 'UNDERSTAFFED', shiftId: shift.id, slotId: slot.id,
          message: `Unterbesetzt: ${count}/${slot.required} für "${slot.position.name}" am ${formatDate(shift.date)}`,
          severity: 'error',
        });
      }

      if (count > slot.position.maxPerShift) {
        conflicts.push({
          type: 'OVERSTAFFED', shiftId: shift.id, slotId: slot.id,
          message: `Überbesetzt: ${count}/${slot.position.maxPerShift} max für "${slot.position.name}" am ${formatDate(shift.date)}`,
          severity: 'warning',
        });
      }
    }

    const dateStr = shift.date.toISOString().split('T')[0];
    for (const assignment of shift.assignments) {
      const avail = await prisma.availability.findUnique({
        where: { userId_date: { userId: assignment.userId, date: shift.date } },
      });
      if (avail?.status === AvailabilityStatus.UNAVAILABLE) {
        conflicts.push({
          type: 'RULE_VIOLATION', shiftId: shift.id,
          message: `${assignment.user.name} ist am ${dateStr} als NICHT verfügbar markiert, aber eingeteilt`,
          severity: 'error',
        });
      }
    }
  }

  return conflicts;
}

async function getShiftIds(scheduleId: string): Promise<string[]> {
  const shifts = await prisma.shift.findMany({ where: { scheduleId }, select: { id: true } });
  return shifts.map((s) => s.id);
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' }).format(new Date(date));
}
