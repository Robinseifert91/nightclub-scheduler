import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { sendPushToUser, sendPushToUsers } from './push.controller';

const prisma = new PrismaClient();

// Verbindliche Aktivierungsregeln nach Wochentag (0=Mo … 5=Sa)
// SRV3 ist dauerhaft ausgeschlossen und erscheint in keiner Liste.
const ACTIVE_BY_DAY: Record<number, string[]> = {
  0: [ // Montag
    'M1_FR', 'M2_SP',
    'BAR4_FR', 'BAR4_SP', 'BAR4_SRV',
    'DJ_FR',
    'SRV1',
    'BL_FR', 'BL_SP',
  ],
  1: [ // Dienstag = Montag + M1_SP, SCHNAPS
    'M1_FR', 'M1_SP', 'M2_SP',
    'BAR4_FR', 'BAR4_SP', 'BAR4_SRV',
    'DJ_FR',
    'SRV1', 'SCHNAPS',
    'BL_FR', 'BL_SP',
  ],
  2: [ // Mittwoch = Dienstag + GARTEN1
    'M1_FR', 'M1_SP', 'M2_SP',
    'BAR4_FR', 'BAR4_SP', 'BAR4_SRV',
    'DJ_FR',
    'SRV1', 'SCHNAPS', 'GARTEN1',
    'BL_FR', 'BL_SP',
  ],
  3: [ // Donnerstag = Mittwoch + BAR1_1, BAR5_1, SRV2, BAUCH
    'M1_FR', 'M1_SP', 'M2_SP',
    'BAR5_1',
    'BAR4_FR', 'BAR4_SP', 'BAR4_SRV',
    'DJ_FR',
    'BAR1_1', 'BAUCH',
    'GARTEN1', 'SCHNAPS',
    'SRV1', 'SRV2',
    'BL_FR', 'BL_SP',
  ],
  4: [ // Freitag = Donnerstag + M2_FR, DJ_SP
    'M1_FR', 'M1_SP', 'M2_FR', 'M2_SP',
    'BAR5_1',
    'BAR4_FR', 'BAR4_SP', 'BAR4_SRV',
    'DJ_FR', 'DJ_SP',
    'BAR1_1', 'BAUCH',
    'GARTEN1', 'SCHNAPS',
    'SRV1', 'SRV2',
    'BL_FR', 'BL_SP',
  ],
  5: [ // Samstag = Freitag
    'M1_FR', 'M1_SP', 'M2_FR', 'M2_SP',
    'BAR5_1',
    'BAR4_FR', 'BAR4_SP', 'BAR4_SRV',
    'DJ_FR', 'DJ_SP',
    'BAR1_1', 'BAUCH',
    'GARTEN1', 'SCHNAPS',
    'SRV1', 'SRV2',
    'BL_FR', 'BL_SP',
  ],
};

// Lesbare Bezeichnungen für Warnungen
const ROW_LABEL: Record<string, string> = {
  M1_FR: 'M1 (fr)', M1_SP: 'M1 (sp)', M2_FR: 'M2 (fr)', M2_SP: 'M2 (sp)',
  BAR5_1: 'Bar 5',
  BAR4_FR: 'Bar 4 (fr)', BAR4_SP: 'Bar 4 (sp)', BAR4_SRV: 'Bar 4 (Service)',
  DJ_FR: 'DJ (fr)', DJ_SP: 'DJ (sp)',
  BAR1_1: 'Bar 1',
  BAUCH: 'Bauchladen', GARTEN1: 'Garten 1', SCHNAPS: 'Schnaps Bar',
  SRV1: 'Service I', SRV2: 'Service II', SRV3: 'Service III',
  BL_FR: 'BL (fr)', BL_SP: 'BL (sp)',
};

const DAY_LABEL: Record<number, string> = {
  0: 'Mo', 1: 'Di', 2: 'Mi', 3: 'Do', 4: 'Fr', 5: 'Sa',
};

const DAY_FULL_LABEL: Record<number, string> = {
  0: 'Montag', 1: 'Dienstag', 2: 'Mittwoch', 3: 'Donnerstag', 4: 'Freitag', 5: 'Samstag',
};

const planInclude = {
  assignments: {
    include: {
      user: { select: { id: true, name: true, employmentType: true } },
    },
    orderBy: [{ rowKey: 'asc' as const }, { dayIndex: 'asc' as const }],
  },
};

/** GET /api/plan089/list?from=YYYY-MM-DD&to=YYYY-MM-DD
 *  Gibt alle Pläne im Bereich zurück (leichtgewichtig: nur rowKey+dayIndex pro Assignment) */
export async function listPlans089(req: Request, res: Response) {
  const { from, to } = req.query as { from?: string; to?: string };
  if (!from || !to) return res.status(400).json({ error: 'from und to erforderlich' });

  const plans = await prisma.weekly089Plan.findMany({
    where: {
      weekStart: {
        gte: new Date(from + 'T00:00:00Z'),
        lte: new Date(to   + 'T00:00:00Z'),
      },
    },
    select: {
      id: true,
      weekStart: true,
      status: true,
      assignments: { select: { rowKey: true, dayIndex: true } },
    },
    orderBy: { weekStart: 'asc' },
  });

  return res.json(plans);
}

export async function getOrCreatePlan089(req: Request, res: Response) {
  const { weekStart } = req.query as { weekStart?: string };
  if (!weekStart || !/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) {
    return res.status(400).json({ error: 'weekStart (YYYY-MM-DD) erforderlich' });
  }

  const startDate = new Date(weekStart + 'T00:00:00Z');
  const endDate = new Date(startDate.getTime() + 6 * 24 * 60 * 60 * 1000);

  let plan = await prisma.weekly089Plan.findUnique({
    where: { weekStart: startDate },
    include: planInclude,
  });

  if (!plan) {
    plan = await prisma.weekly089Plan.create({
      data: { weekStart: startDate, weekEnd: endDate, status: 'DRAFT' },
      include: planInclude,
    });
  }

  return res.json(plan);
}

export async function assignEmployee(req: Request, res: Response) {
  const { id } = req.params;
  const { rowKey, dayIndex, userId, customName } = req.body as {
    rowKey?: string;
    dayIndex?: number;
    userId?: string;
    customName?: string;
  };

  if (!rowKey || dayIndex === undefined || dayIndex === null) {
    return res.status(400).json({ error: 'rowKey und dayIndex erforderlich' });
  }
  if (!userId && !customName) {
    return res.status(400).json({ error: 'userId oder customName erforderlich' });
  }

  const plan = await prisma.weekly089Plan.findUnique({ where: { id } });
  if (!plan) return res.status(404).json({ error: 'Plan nicht gefunden' });

  // Status-Validierung nur bei echten Mitarbeitern
  if (userId) {
    const employee = await prisma.user.findUnique({
      where: { id: userId },
      select: { status: true, statusFrom: true, statusUntil: true },
    });
    if (employee) {
      if (employee.status === 'Inaktiv') {
        return res.status(400).json({ error: 'Mitarbeiter ist inaktiv und kann nicht eingeplant werden' });
      }
      if (employee.status === 'Krank' || employee.status === 'Urlaub') {
        const dayDate = new Date(plan.weekStart.getTime() + dayIndex * 24 * 60 * 60 * 1000);
        if (employee.statusFrom && employee.statusUntil) {
          const from = new Date(employee.statusFrom);
          const until = new Date(employee.statusUntil);
          if (dayDate >= from && dayDate <= until) {
            return res.status(400).json({
              error: `Mitarbeiter ist an diesem Tag ${employee.status} und kann nicht eingeplant werden`,
            });
          }
        }
      }
    }

    // Doppelbelegung an gleichem Tag verhindern (nur bei echtem userId)
    const conflict = await prisma.plan089Assignment.findFirst({
      where: { planId: id, dayIndex, userId, NOT: { rowKey } },
    });
    if (conflict) {
      return res.status(409).json({ error: 'Mitarbeiter bereits an diesem Tag eingeplant' });
    }
  }

  // Positionsbeschränkungen gelten nur für die Autogenerierung, nicht für manuelle Planung.

  // Remember previous occupant for push notification
  const prevAssignment = await prisma.plan089Assignment.findUnique({
    where: { planId_rowKey_dayIndex: { planId: id, rowKey, dayIndex } },
    select: { userId: true },
  });

  await prisma.weekly089Plan.update({ where: { id }, data: { status: 'DRAFT' } });

  const assignment = await (prisma.plan089Assignment as any).upsert({
    where: { planId_rowKey_dayIndex: { planId: id, rowKey, dayIndex } },
    create: {
      planId: id, rowKey, dayIndex,
      ...(userId ? { userId, customName: null } : { userId: null, customName: customName!.trim() }),
    },
    update: {
      ...(userId ? { userId, customName: null } : { userId: null, customName: customName!.trim() }),
    },
    include: {
      user: { select: { id: true, name: true, employmentType: true } },
    },
  });

  // Push notifications (fire-and-forget)
  const dayName = DAY_FULL_LABEL[dayIndex] ?? `Tag ${dayIndex}`;
  const slotLabel = ROW_LABEL[rowKey] ?? rowKey;
  if (userId) {
    const isNewAssignment = !prevAssignment?.userId;
    const isReplacement = prevAssignment?.userId && prevAssignment.userId !== userId;

    if (isNewAssignment || isReplacement) {
      sendPushToUser(userId, {
        title: 'Du wurdest eingeplant',
        body: `Du bist am ${dayName} eingeplant: ${slotLabel}.`,
        url: '/dashboard',
      }).catch(() => {});
    }
    // Notify previous occupant if replaced by someone else
    if (isReplacement && prevAssignment!.userId) {
      sendPushToUser(prevAssignment!.userId, {
        title: 'Dienstplan geändert',
        body: `Deine Schicht am ${dayName} (${slotLabel}) wurde neu besetzt.`,
        url: '/dashboard',
      }).catch(() => {});
    }
  }

  return res.json({ assignment, planStatus: 'DRAFT' });
}

export async function removeAssignment(req: Request, res: Response) {
  const { id } = req.params;
  const { rowKey, dayIndex } = req.body as { rowKey?: string; dayIndex?: number };

  if (!rowKey || dayIndex === undefined || dayIndex === null) {
    return res.status(400).json({ error: 'rowKey und dayIndex erforderlich' });
  }

  // Find existing assignment before deleting (for push notification)
  const toRemove = await prisma.plan089Assignment.findFirst({
    where: { planId: id, rowKey, dayIndex },
    select: { userId: true },
  });

  // Need weekStart for day label
  const planForRemove = await prisma.weekly089Plan.findUnique({
    where: { id },
    select: { weekStart: true },
  });

  // Reset plan to DRAFT on any change
  await prisma.weekly089Plan.update({ where: { id }, data: { status: 'DRAFT' } });

  await prisma.plan089Assignment.deleteMany({
    where: { planId: id, rowKey, dayIndex },
  });

  // Notify removed employee
  if (toRemove?.userId && planForRemove) {
    const dayName = DAY_FULL_LABEL[dayIndex] ?? `Tag ${dayIndex}`;
    const slotLabel = ROW_LABEL[rowKey] ?? rowKey;
    sendPushToUser(toRemove.userId, {
      title: 'Dienstplan geändert',
      body: `Du wurdest am ${dayName} aus dem Dienstplan entfernt (${slotLabel}).`,
      url: '/dashboard',
    }).catch(() => {});
  }

  return res.json({ success: true, planStatus: 'DRAFT' });
}

export async function updateNotes(req: Request, res: Response) {
  const { id } = req.params;
  const {
    dayNotes,
    specialsText,
    infosText,
    vaText,
    birthdayText,
    startTimesText,
    changedStartTimesText,
  } = req.body as Record<string, any>;

  const plan = await prisma.weekly089Plan.update({
    where: { id },
    data: {
      ...(dayNotes !== undefined && { dayNotes }),
      ...(specialsText !== undefined && { specialsText }),
      ...(infosText !== undefined && { infosText }),
      ...(vaText !== undefined && { vaText }),
      ...(birthdayText !== undefined && { birthdayText }),
      ...(startTimesText !== undefined && { startTimesText }),
      ...(changedStartTimesText !== undefined && { changedStartTimesText }),
    },
    include: planInclude,
  });

  return res.json(plan);
}

export async function publishPlan089(req: Request, res: Response) {
  const { id } = req.params;

  const plan = await prisma.weekly089Plan.update({
    where: { id },
    data: { status: 'PUBLISHED', publishedAt: new Date() },
    include: planInclude,
  });

  // Notify all assigned employees
  const userIds = [
    ...new Set(
      plan.assignments
        .map((a: any) => a.userId as string | null)
        .filter((uid): uid is string => !!uid)
    ),
  ];
  sendPushToUsers(userIds, {
    title: 'Dienstplan veröffentlicht',
    body: 'Der Dienstplan wurde veröffentlicht. Bitte prüfe deine Schichten.',
    url: '/dashboard',
  }).catch(() => {});

  return res.json(plan);
}

export async function generatePlan089Preview(req: Request, res: Response) {
  const { id } = req.params;

  const plan = await prisma.weekly089Plan.findUnique({ where: { id } });
  if (!plan) return res.status(404).json({ error: 'Plan nicht gefunden' });

  // Build weekDates Mo–Sa (index 0–5), skip Sunday
  const weekDates: Date[] = [];
  for (let i = 0; i < 6; i++) {
    weekDates.push(new Date(plan.weekStart.getTime() + i * 24 * 60 * 60 * 1000));
  }

  // Load employees: FEST first, then alphabetical by firstName
  const employees = await prisma.user.findMany({
    where: { isActive: true, role: 'EMPLOYEE' },
    orderBy: [{ employmentType: 'desc' }, { firstName: 'asc' }],
    select: {
      id: true, name: true, firstName: true, lastName: true,
      employmentType: true, status: true, statusFrom: true, statusUntil: true,
    },
  });

  // Helper: is employee available on a given day (respects Krank/Urlaub ranges)
  function isAvailableOnDay(
    emp: typeof employees[0],
    dayDate: Date
  ): boolean {
    if (emp.status === 'Inaktiv') return false;
    if (emp.status === 'Aktiv') return true;
    // Krank/Urlaub: check if day falls within range
    if (emp.statusFrom && emp.statusUntil) {
      const from = new Date(emp.statusFrom);
      const until = new Date(emp.statusUntil);
      if (dayDate >= from && dayDate <= until) return false;
    }
    return true; // outside range → available
  }

  // Load availabilities for Mo–Sa (with full detail for scoring)
  const availabilities = await prisma.availability.findMany({
    where: {
      date: { gte: weekDates[0], lte: weekDates[5] },
      status: { in: ['AVAILABLE', 'PREFERRED'] },
    },
    select: { userId: true, date: true, status: true, preferredBar: true, shiftPreference: true },
  });

  // Build availDetailMap: dateStr → userId → detail
  type AvailDetail = { status: string; preferredBar: string | null; shiftPreference: string | null };
  const availDetailMap = new Map<string, Map<string, AvailDetail>>();
  for (const av of availabilities) {
    const key = av.date.toISOString().split('T')[0];
    if (!availDetailMap.has(key)) availDetailMap.set(key, new Map());
    availDetailMap.get(key)!.set(av.userId, {
      status: av.status,
      preferredBar: av.preferredBar,
      shiftPreference: av.shiftPreference,
    });
  }

  // ── Individual rule helpers ──────────────────────────────────────────────
  type Emp = typeof employees[0];

  const BAUCH_NAMES = ['Leona', 'Eva', 'Anna'];
  const isBauchOnly = (e: Emp) => BAUCH_NAMES.includes(e.firstName);
  const isVolkan    = (e: Emp) => e.firstName === 'Volkan';
  const isMoritzF   = (e: Emp) => e.firstName === 'Moritz' && e.lastName?.startsWith('F');
  const isAdrianK   = (e: Emp) => e.firstName === 'Adrian' && e.lastName?.startsWith('K');
  const isKilian    = (e: Emp) => e.firstName === 'Kilian';
  const isSertic    = (e: Emp) => e.lastName === 'Sertic' || e.firstName === 'Sertic';
  const isCathi     = (e: Emp) => e.firstName === 'Cathi' || e.firstName === 'Catharina';
  const isAstrid    = (e: Emp) => e.firstName === 'Astrid';
  const isKai       = (e: Emp) => e.firstName === 'Kai';
  const isGregor    = (e: Emp) => e.firstName === 'Gregor';
  const isRocco     = (e: Emp) => e.firstName === 'Rocco';
  const isRobin     = (e: Emp) => e.firstName === 'Robin';

  // BL (Betriebsleitung): feste BL + Urlaubsvertretungen
  const isAdrianH   = (e: Emp) => e.firstName === 'Adrian' && e.lastName?.startsWith('H');
  const isDaffy     = (e: Emp) => e.firstName === 'Daffy';
  const isJochen    = (e: Emp) => e.firstName === 'Jochen';
  const isShaban    = (e: Emp) => e.firstName === 'Shaban' || e.firstName === 'Schaban';
  const isKevin     = (e: Emp) => e.firstName === 'Kevin';
  const isBLEligible = (e: Emp) =>
    isAdrianH(e) || isDaffy(e) || isJochen(e) || isShaban(e) || isKevin(e) || isAdrianK(e);

  /** Hard eligibility rules – returns false if employee must NOT be placed here */
  function checkEligible(e: Emp, rowKey: string): boolean {
    const barGroup = getBarGroup(rowKey);

    // ── Bauchladen ──────────────────────────────────────────────────────────
    if (isBauchOnly(e) && barGroup !== 'BAUCH') return false;
    if (!isBauchOnly(e) && barGroup === 'BAUCH') return false;

    // ── Betriebsleitung (fest): ausschließlich BL ────────────────────────────
    // Feste BL dürfen nur BL-Schichten übernehmen
    if ((isAdrianH(e) || isDaffy(e) || isJochen(e) || isShaban(e)) && barGroup !== 'BL') return false;
    // Urlaubsvertretung (Kevin, Adrian K.): BL oder SRV
    if (isKevin(e)   && barGroup !== 'BL' && barGroup !== 'SRV') return false;
    if (isAdrianK(e) && barGroup !== 'BL' && barGroup !== 'SRV') return false;
    // BL-Zeilen: nur BL-berechtigte Mitarbeiter
    if (barGroup === 'BL' && !isBLEligible(e)) return false;

    // ── Schnaps: nur Volkan; Garten: nur Moritz F. ───────────────────────────
    if (isVolkan(e)  && barGroup !== 'SCHNAPS') return false;
    if (isMoritzF(e) && barGroup !== 'GARTEN')  return false;
    if (barGroup === 'SCHNAPS' && !isVolkan(e))  return false;
    if (barGroup === 'GARTEN'  && !isMoritzF(e)) return false;

    // ── Service: nur Sertic, Kevin, Adrian K., Kilian, Gregor ───────────────
    const isSRVEligible = (e: Emp) =>
      isSertic(e) || isKevin(e) || isAdrianK(e) || isKilian(e) || isGregor(e);
    if (barGroup === 'SRV' && !isSRVEligible(e)) return false;
    // Diese MA dürfen nur SRV (Kevin/Adrian K. auch BL – bereits oben geregelt)
    if (isSertic(e) && barGroup !== 'SRV') return false;
    if (isKilian(e) && barGroup !== 'SRV') return false;
    if (isGregor(e) && barGroup !== 'SRV') return false;

    return true;
  }

  /** Preference scoring – higher = better fit */
  function calcScore(e: Emp, rowKey: string, av: AvailDetail | undefined): number {
    let score = 0;
    const barGroup = getBarGroup(rowKey);
    // FEST bonus
    if (e.employmentType === 'FEST') score += 20;
    // Availability match bonus
    if (av) {
      if (av.status === 'PREFERRED') {
        score += 10;
        if (av.preferredBar && av.preferredBar === barGroup) score += 30;
      }
    }
    // Strong preference bonuses
    if (isKai(e)   && ['MBAR'].includes(barGroup)) score += 40;
    if (isGregor(e) && ['MBAR','SRV'].includes(barGroup)) score += 40;
    if (isRocco(e)  && barGroup === 'BAR5') score += 40;
    if (isRobin(e)  && barGroup === 'BAR1') score += 40;
    return score;
  }

  // ── Bauchladen history for fair rotation ─────────────────────────────────
  const fourWeeksAgo = new Date(weekDates[0].getTime() - 28 * 24 * 60 * 60 * 1000);
  const bauchHistory = await prisma.plan089Assignment.findMany({
    where: {
      rowKey: 'BAUCH',
      plan: { weekStart: { gte: fourWeeksAgo, lt: weekDates[0] } },
    },
    select: { userId: true },
  });
  const bauchCount = new Map<string, number>();
  for (const bh of bauchHistory) {
    if (bh.userId) bauchCount.set(bh.userId, (bauchCount.get(bh.userId) ?? 0) + 1);
  }

  // ── Generate preview ─────────────────────────────────────────────────────
  const preview: Array<{
    rowKey: string;
    dayIndex: number;
    userId: string;
    user: { id: string; name: string; employmentType: string };
  }> = [];

  const warnings: string[] = [];

  // Track per-day assignments
  const alreadyOnDay = new Map<number, Set<string>>();
  for (let i = 0; i < 6; i++) alreadyOnDay.set(i, new Set());

  const ALL_ROW_KEYS = [
    'M1_FR','M1_SP','M2_FR','M2_SP',
    'BAR5_1',
    'BAR4_FR','BAR4_SP',
    // BAR4_SRV: niemals automatisch besetzt – bleibt standardmäßig leer
    // GARTEN1 + SCHNAPS: werden als Fix-Zuweisung vorab behandelt
    'DJ_FR','DJ_SP',
    'BAR1_1',
    'BAUCH',
    'GARTEN1',
    'SCHNAPS',
    'SRV1','SRV2', // SRV3 intentionally omitted
    'BL_FR','BL_SP',
  ];

  // Track how many times each employee is assigned this week (for equal distribution)
  const weekCount = new Map<string, number>();

  function addAssignment(rowKey: string, dayIndex: number, emp: Emp) {
    preview.push({
      rowKey, dayIndex,
      userId: emp.id,
      user: { id: emp.id, name: emp.name, employmentType: emp.employmentType },
    });
    alreadyOnDay.get(dayIndex)!.add(emp.id);
    weekCount.set(emp.id, (weekCount.get(emp.id) ?? 0) + 1);
  }

  /** Pick best candidate: least weekly assignments first, score as tiebreaker */
  function pickBest(pool: Emp[], rowKey: string, dayAvail: Map<string, AvailDetail>): Emp | undefined {
    return pool
      .map(e => ({ e, wc: weekCount.get(e.id) ?? 0, score: calcScore(e, rowKey, dayAvail.get(e.id)) }))
      .sort((a, b) => a.wc !== b.wc ? a.wc - b.wc : b.score - a.score)[0]?.e;
  }

  // ── Step 1: Pre-assign Cathi + Astrid pair ────────────────────────────────
  // They work together: first at BAR4 (fr slot), then at DJ (fr slot) on the same day
  const cathiEmp  = employees.find(isCathi);
  const astridEmp = employees.find(isAstrid);
  const pairPreAssigned = new Map<number, { cathi: boolean; astrid: boolean }>();

  if (cathiEmp && astridEmp) {
    for (let dayIndex = 0; dayIndex < 6; dayIndex++) {
      const activeRows = ACTIVE_BY_DAY[dayIndex] ?? [];
      if (!activeRows.includes('BAR4_FR') || !activeRows.includes('DJ_FR')) continue;
      const dateStr = weekDates[dayIndex].toISOString().split('T')[0];
      const dayAvail = availDetailMap.get(dateStr) ?? new Map();
      if (
        isAvailableOnDay(cathiEmp, weekDates[dayIndex]) && dayAvail.has(cathiEmp.id) &&
        isAvailableOnDay(astridEmp, weekDates[dayIndex]) && dayAvail.has(astridEmp.id)
      ) {
        addAssignment('BAR4_FR', dayIndex, cathiEmp);
        addAssignment('DJ_FR',   dayIndex, astridEmp);
        pairPreAssigned.set(dayIndex, { cathi: true, astrid: true });
        break; // pair rule: pick first eligible day only
      }
    }
  }

  // ── Step 2: Bauchladen fair rotation ─────────────────────────────────────
  // BAUCH is only active Fr (dayIndex=4) and Sa (dayIndex=5)
  const bauchPool = employees.filter(isBauchOnly);
  for (let dayIndex = 4; dayIndex <= 5; dayIndex++) {
    const activeRows = ACTIVE_BY_DAY[dayIndex] ?? [];
    if (!activeRows.includes('BAUCH')) continue;
    const dateStr = weekDates[dayIndex].toISOString().split('T')[0];
    const dayAvail = availDetailMap.get(dateStr) ?? new Map();
    const taken = alreadyOnDay.get(dayIndex)!;

    const bauchEligible = bauchPool
      .filter(e => isAvailableOnDay(e, weekDates[dayIndex]) && dayAvail.has(e.id) && !taken.has(e.id))
      .sort((a, b) => {
        const wcDiff = (weekCount.get(a.id) ?? 0) - (weekCount.get(b.id) ?? 0);
        return wcDiff !== 0 ? wcDiff : (bauchCount.get(a.id) ?? 0) - (bauchCount.get(b.id) ?? 0);
      });
    const candidate = bauchEligible[0];

    if (candidate) {
      addAssignment('BAUCH', dayIndex, candidate);
    } else {
      warnings.push(`${DAY_LABEL[dayIndex]}: Bauchladen – kein verfügbarer Mitarbeiter`);
    }
  }

  // ── Step 3a: Fix-Zuweisung Moritz F. → GARTEN1 ───────────────────────────
  const moritzEmp = employees.find(isMoritzF);
  const moritzPreAssigned = new Set<number>(); // dayIndex

  if (moritzEmp) {
    for (let dayIndex = 0; dayIndex < 6; dayIndex++) {
      if (!(ACTIVE_BY_DAY[dayIndex] ?? []).includes('GARTEN1')) continue;
      const dateStr = weekDates[dayIndex].toISOString().split('T')[0];
      const dayAvail = availDetailMap.get(dateStr) ?? new Map();
      if (isAvailableOnDay(moritzEmp, weekDates[dayIndex]) && dayAvail.has(moritzEmp.id)) {
        addAssignment('GARTEN1', dayIndex, moritzEmp);
        moritzPreAssigned.add(dayIndex);
      }
      // Wenn nicht verfügbar → Garten bleibt für den Hauptloop (Fallback)
    }
  }

  // ── Step 3b: Fix-Zuweisung Volkan → SCHNAPS ──────────────────────────────
  const volkanEmp = employees.find(isVolkan);
  const volkanPreAssigned = new Set<number>(); // dayIndex

  if (volkanEmp) {
    for (let dayIndex = 0; dayIndex < 6; dayIndex++) {
      if (!(ACTIVE_BY_DAY[dayIndex] ?? []).includes('SCHNAPS')) continue;
      const dateStr = weekDates[dayIndex].toISOString().split('T')[0];
      const dayAvail = availDetailMap.get(dateStr) ?? new Map();
      if (isAvailableOnDay(volkanEmp, weekDates[dayIndex]) && dayAvail.has(volkanEmp.id)) {
        addAssignment('SCHNAPS', dayIndex, volkanEmp);
        volkanPreAssigned.add(dayIndex);
      }
      // Wenn nicht verfügbar → Schnaps bleibt unbesetzt (keine Alternativlogik)
    }
  }

  // ── Step 4: Main score-based loop ─────────────────────────────────────────
  for (const rowKey of ALL_ROW_KEYS) {
    if (rowKey === 'BAUCH') continue; // already handled in Step 2
    for (let dayIndex = 0; dayIndex < 6; dayIndex++) {
      const activeRows = ACTIVE_BY_DAY[dayIndex] ?? [];
      if (!activeRows.includes(rowKey)) continue;

      const taken = alreadyOnDay.get(dayIndex)!;

      // Fix-Zuweisungen überspringen (bereits vorab erledigt)
      if (rowKey === 'GARTEN1' && moritzPreAssigned.has(dayIndex)) continue;
      if (rowKey === 'SCHNAPS' && volkanPreAssigned.has(dayIndex)) continue;

      // Skip if already filled by pair pre-assignment
      if (
        (rowKey === 'BAR4_FR' || rowKey === 'DJ_FR') &&
        pairPreAssigned.has(dayIndex)
      ) continue;

      const dateStr = weekDates[dayIndex].toISOString().split('T')[0];
      const dayAvail = availDetailMap.get(dateStr) ?? new Map();

      const pool = employees.filter(e =>
        isAvailableOnDay(e, weekDates[dayIndex]) &&
        dayAvail.has(e.id) &&
        !taken.has(e.id) &&
        checkEligible(e, rowKey)
      );
      const best = pickBest(pool, rowKey, dayAvail);
      if (best) {
        addAssignment(rowKey, dayIndex, best);
      } else if (rowKey === 'SCHNAPS') {
        // Schnaps bleibt unbesetzt wenn Volkan nicht verfügbar – kein Fallback
        warnings.push(`${DAY_LABEL[dayIndex]}: Schnaps Bar – Volkan nicht verfügbar, Stelle bleibt offen`);
      } else {
        warnings.push(
          `${DAY_LABEL[dayIndex]}: ${ROW_LABEL[rowKey] ?? rowKey} – kein verfügbarer Mitarbeiter`
        );
      }
    }
  }

  return res.json({ assignments: preview, warnings });
}

// Maps rowKey → bar group key
function getBarGroup(rowKey: string): string {
  if (['M1_FR','M1_SP','M2_FR','M2_SP'].includes(rowKey)) return 'MBAR';
  if (rowKey === 'BAR5_1') return 'BAR5';
  if (['BAR4_FR','BAR4_SP','BAR4_SRV'].includes(rowKey)) return 'BAR4';
  if (['DJ_FR','DJ_SP'].includes(rowKey)) return 'DJ';
  if (rowKey === 'BAR1_1') return 'BAR1';
  if (rowKey === 'BAUCH') return 'BAUCH';
  if (rowKey === 'GARTEN1') return 'GARTEN';
  if (rowKey === 'SCHNAPS') return 'SCHNAPS';
  if (['SRV1','SRV2','SRV3'].includes(rowKey)) return 'SRV';
  if (['BL_FR','BL_SP'].includes(rowKey)) return 'BL';
  return 'OTHER';
}

export async function getUserUpcomingAssignments(req: Request, res: Response) {
  const { userId } = req.params;
  const now = new Date();
  // Look back 1 week, forward 8 weeks
  const from = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const to   = new Date(now.getTime() + 8 * 7 * 24 * 60 * 60 * 1000);

  const plans = await prisma.weekly089Plan.findMany({
    where: { weekStart: { gte: from, lte: to } },
    include: {
      assignments: {
        include: {
          user: { select: { id: true, firstName: true, lastName: true, name: true } },
        },
      },
    },
    orderBy: { weekStart: 'asc' },
  });

  const result: Array<{
    planId: string;
    weekStart: string;
    dayIndex: number;
    rowKey: string;
    barGroup: string;
    colleagues: Array<{ userId: string; firstName: string; lastName: string; rowKey: string }>;
  }> = [];

  for (const plan of plans) {
    const userAssignments = plan.assignments.filter(a => a.userId === userId);
    for (const ua of userAssignments) {
      const myBarGroup = getBarGroup(ua.rowKey);
      const colleagues = plan.assignments
        .filter(a => a.userId !== userId && a.dayIndex === ua.dayIndex && getBarGroup(a.rowKey) === myBarGroup)
        .map(a => ({
          userId: a.user?.id ?? '',
          firstName: a.user?.firstName ?? a.customName ?? '',
          lastName: a.user?.lastName ?? '',
          rowKey: a.rowKey,
        }));

      result.push({
        planId: plan.id,
        weekStart: plan.weekStart.toISOString().split('T')[0],
        dayIndex: ua.dayIndex,
        rowKey: ua.rowKey,
        barGroup: myBarGroup,
        colleagues,
      });
    }
  }

  return res.json(result);
}

export async function getUserMonthlyAssignments(req: Request, res: Response) {
  const { userId } = req.params;
  const { month } = req.query as { month?: string }; // format: YYYY-MM

  const now = new Date();
  let year = now.getFullYear();
  let monthNum = now.getMonth() + 1;

  if (month && /^\d{4}-\d{2}$/.test(month)) {
    [year, monthNum] = month.split('-').map(Number);
  }

  // Cover full month plus 1-week buffers
  const from = new Date(year, monthNum - 1, 1);
  from.setDate(from.getDate() - 7);
  const to = new Date(year, monthNum, 0);
  to.setDate(to.getDate() + 7);

  const plans = await prisma.weekly089Plan.findMany({
    where: { weekStart: { gte: from, lte: to } },
    include: {
      assignments: {
        include: {
          user: { select: { id: true, firstName: true, lastName: true, name: true } },
        },
      },
    },
    orderBy: { weekStart: 'asc' },
  });

  const result: Array<{
    planId: string;
    weekStart: string;
    dayIndex: number;
    rowKey: string;
    barGroup: string;
    date: string;
    colleagues: Array<{ userId: string; firstName: string; lastName: string; rowKey: string }>;
  }> = [];

  for (const plan of plans) {
    const userAssignments = plan.assignments.filter(a => a.userId === userId);
    for (const ua of userAssignments) {
      const d = new Date(plan.weekStart);
      d.setDate(d.getDate() + ua.dayIndex);
      // Only include days in the requested month
      if (d.getMonth() + 1 !== monthNum || d.getFullYear() !== year) continue;

      const dateISO = d.toISOString().split('T')[0];
      const myBarGroup = getBarGroup(ua.rowKey);
      const colleagues = plan.assignments
        .filter(a => a.userId !== userId && a.dayIndex === ua.dayIndex && getBarGroup(a.rowKey) === myBarGroup)
        .map(a => ({
          userId: a.user?.id ?? '',
          firstName: a.user?.firstName ?? a.customName ?? '',
          lastName: a.user?.lastName ?? '',
          rowKey: a.rowKey,
        }));

      result.push({
        planId: plan.id,
        weekStart: plan.weekStart.toISOString().split('T')[0],
        dayIndex: ua.dayIndex,
        rowKey: ua.rowKey,
        barGroup: myBarGroup,
        date: dateISO,
        colleagues,
      });
    }
  }

  return res.json(result);
}

export async function applyPreview(req: Request, res: Response) {
  const { id } = req.params;
  const { assignments } = req.body as {
    assignments?: Array<{ rowKey: string; dayIndex: number; userId: string }>;
  };

  if (!Array.isArray(assignments)) {
    return res.status(400).json({ error: 'assignments Array erforderlich' });
  }

  const plan = await prisma.weekly089Plan.findUnique({ where: { id } });
  if (!plan) return res.status(404).json({ error: 'Plan nicht gefunden' });

  // Snapshot current assignments before overwriting
  const prevAssignments = await prisma.plan089Assignment.findMany({
    where: { planId: id },
    select: { rowKey: true, dayIndex: true, userId: true },
  });
  const prevMap = new Map(prevAssignments.map(a => [`${a.rowKey}:${a.dayIndex}`, a.userId]));
  const newMap  = new Map(assignments.map(a => [`${a.rowKey}:${a.dayIndex}`, a.userId]));

  // Reset to DRAFT
  await prisma.weekly089Plan.update({ where: { id }, data: { status: 'DRAFT' } });

  // Upsert each preview assignment
  for (const a of assignments) {
    await prisma.plan089Assignment.upsert({
      where: { planId_rowKey_dayIndex: { planId: id, rowKey: a.rowKey, dayIndex: a.dayIndex } },
      create: { planId: id, rowKey: a.rowKey, dayIndex: a.dayIndex, userId: a.userId },
      update: { userId: a.userId },
    });
  }

  // Push: notify added & removed employees
  const toNotifyAdded   = new Set<string>();
  const toNotifyRemoved = new Set<string>();

  for (const a of assignments) {
    const key = `${a.rowKey}:${a.dayIndex}`;
    const prev = prevMap.get(key);
    if (!prev || prev !== a.userId) toNotifyAdded.add(a.userId);
    if (prev && prev !== a.userId)  toNotifyRemoved.add(prev);
  }
  for (const [key, uid] of prevMap) {
    if (uid && !newMap.has(key)) toNotifyRemoved.add(uid);
  }

  sendPushToUsers([...toNotifyAdded], {
    title: 'Dienstplan aktualisiert',
    body: 'Du wurdest in den Dienstplan eingeplant. Bitte prüfe deine Schichten.',
    url: '/dashboard',
  }).catch(() => {});
  sendPushToUsers([...toNotifyRemoved], {
    title: 'Dienstplan aktualisiert',
    body: 'Deine Einplanung hat sich geändert. Bitte prüfe deinen Dienstplan.',
    url: '/dashboard',
  }).catch(() => {});

  const updated = await prisma.weekly089Plan.findUnique({
    where: { id },
    include: planInclude,
  });

  return res.json(updated);
}
