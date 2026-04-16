'use client';

import React, {
  useState, useEffect, useCallback, useMemo, useRef, memo,
} from 'react';
import { api } from '@/lib/api';
import {
  Weekly089Plan, Plan089Assignment, Plan089PreviewAssignment, User, EmploymentType,
} from '@/types';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import { PLAN_ROWS, DAY_LABELS, BAR_GROUPS, RowDef, isActiveOnDay } from '@/lib/plan089Config';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getMondayOfWeek(date: Date): string {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d.toISOString().split('T')[0];
}

function addWeeks(weekStart: string, n: number): string {
  const d = new Date(weekStart + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n * 7);
  return d.toISOString().split('T')[0];
}

function getWeekDates(weekStart: string): Date[] {
  const start = new Date(weekStart + 'T00:00:00Z');
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setUTCDate(d.getUTCDate() + i);
    return d;
  });
}

function formatDate(date: Date): string {
  return date.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', timeZone: 'UTC' });
}

function empColor(type: EmploymentType) {
  return type === 'FEST' ? 'bg-green-100 text-green-800' : 'bg-blue-100 text-blue-700';
}

// ─── RowLabel with start-time tooltip ────────────────────────────────────────

interface RowLabelProps {
  label: string;
  startTimes: (string | null)[];
}

const RowLabel = memo(function RowLabel({ label, startTimes }: RowLabelProps) {
  const [show, setShow] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasAnyTime = startTimes.some(Boolean);

  function onEnter() {
    if (!hasAnyTime) return;
    timer.current = setTimeout(() => setShow(true), 2000);
  }
  function onLeave() {
    if (timer.current) clearTimeout(timer.current);
    setShow(false);
  }

  return (
    <td
      className="relative px-3 py-1 text-sm font-medium text-gray-700 border-r border-gray-200 whitespace-nowrap cursor-default select-none"
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
    >
      {label}
      {show && (
        <div className="absolute left-full top-1/2 -translate-y-1/2 ml-2 z-50 bg-gray-800 text-white text-xs rounded-lg px-3 py-2 shadow-xl whitespace-nowrap pointer-events-none">
          {DAY_LABELS.map((d, i) => (
            <span key={i} className="mr-3">
              <span className="text-gray-400">{d}:</span> {startTimes[i] ?? '—'}
            </span>
          ))}
        </div>
      )}
    </td>
  );
});

// ─── PlanCell ─────────────────────────────────────────────────────────────────

interface AvailInfo {
  status: string;
  preferredBar?: string | null;
  shiftPreference?: string | null;
}

interface PlanCellProps {
  rowKey: string;
  dayIndex: number;
  startTime: string | null;
  assignment: Plan089Assignment | null;
  employees: User[];
  usedOnDay: Set<string>;
  isActive: boolean;
  isDraft: boolean;
  isDisabled: boolean;
  isSundayClosed: boolean;
  availInfo?: AvailInfo | null;
  isNonStandard?: boolean;
  cellDate: Date;
  onActivate: (rowKey: string, dayIndex: number) => void;
  onDeactivate: () => void;
  onAssign: (rowKey: string, dayIndex: number, userId: string) => void;
  onAssignCustom: (rowKey: string, dayIndex: number, name: string) => void;
  onRemove: (rowKey: string, dayIndex: number) => void;
}

function getEmployeeStatusOnDate(emp: User, date: Date): 'Krank' | 'Urlaub' | null {
  if (emp.status !== 'Krank' && emp.status !== 'Urlaub') return null;
  if (emp.statusFrom && emp.statusUntil) {
    const from = new Date(emp.statusFrom);
    const until = new Date(emp.statusUntil);
    from.setHours(0, 0, 0, 0);
    until.setHours(23, 59, 59, 999);
    if (date >= from && date <= until) return emp.status as 'Krank' | 'Urlaub';
    return null;
  }
  return emp.status as 'Krank' | 'Urlaub';
}

const PlanCell = memo(function PlanCell({
  rowKey, dayIndex, startTime, assignment, employees, usedOnDay,
  isActive, isDraft, isDisabled, isSundayClosed, availInfo, isNonStandard, cellDate,
  onActivate, onDeactivate, onAssign, onAssignCustom, onRemove,
}: PlanCellProps) {
  const [search, setSearch] = React.useState('');

  // Reset search when dropdown closes
  React.useEffect(() => {
    if (!isActive) setSearch('');
  }, [isActive]);

  const barLabel = availInfo?.preferredBar
    ? (BAR_GROUPS.find(b => b.key === availInfo.preferredBar)?.label ?? availInfo.preferredBar)
    : null;
  const shiftLabel = availInfo?.shiftPreference === 'FR' ? 'Früh'
    : availInfo?.shiftPreference === 'SP' ? 'Spät' : null;
  const tooltipText = availInfo?.status === 'PREFERRED'
    ? ['★ Wunsch', barLabel, shiftLabel].filter(Boolean).join(' · ')
    : availInfo?.status === 'AVAILABLE' ? '✓ Verfügbar' : null;
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isActive) return;
    function handleClick(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        onDeactivate();
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [isActive, onDeactivate]);

  if (isDisabled) {
    return <td className="border border-gray-100 bg-gray-50 w-28 h-10" />;
  }

  return (
    <td
      className="border border-gray-100 w-28 h-10 relative p-0"
      title={startTime ?? undefined}
    >
      {isSundayClosed && (
        <div className="absolute inset-0 bg-gray-200/70 flex items-center justify-center z-10 pointer-events-none select-none">
          <span className="text-[10px] text-gray-500 font-medium">Geschlossen</span>
        </div>
      )}

      <button
        onClick={() => isDraft && onActivate(rowKey, dayIndex)}
        className={[
          'w-full h-full px-1.5 flex items-center',
          isDraft ? 'cursor-pointer' : 'cursor-default',
          isNonStandard && !assignment ? 'bg-gray-100/70 hover:bg-gray-200/60' : isDraft ? 'hover:bg-gray-50' : '',
        ].join(' ')}
        title={isNonStandard ? 'Nicht im Standardbetrieb – manuelle Belegung möglich' : undefined}
      >
        {assignment ? (() => {
          const assignedEmp = assignment.userId
            ? employees.find(e => e.id === assignment.userId)
            : null;
          const statusOnDay = assignedEmp ? getEmployeeStatusOnDate(assignedEmp, cellDate) : null;
          return (
            <span className="relative group inline-flex items-center gap-0.5 max-w-full">
              {assignment.user ? (
                <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium truncate ${
                  statusOnDay
                    ? statusOnDay === 'Krank'
                      ? 'bg-red-200 text-red-800 line-through'
                      : 'bg-blue-200 text-blue-800 line-through'
                    : empColor(assignment.user.employmentType)
                }`}>
                  {assignment.user.name.split(' ')[0]}
                </span>
              ) : (
                <span className="text-xs px-1.5 py-0.5 rounded-full font-medium truncate bg-gray-200 text-gray-700">
                  {assignment.customName}
                </span>
              )}
              {statusOnDay && (
                <span className={`text-[9px] font-bold px-1 py-0.5 rounded-sm flex-shrink-0 ${
                  statusOnDay === 'Krank' ? 'bg-red-500 text-white' : 'bg-blue-500 text-white'
                }`}>
                  {statusOnDay === 'Krank' ? 'K' : 'U'}
                </span>
              )}
              {!statusOnDay && availInfo?.status === 'PREFERRED' && <span className="w-1.5 h-1.5 rounded-full bg-green-500 flex-shrink-0" />}
              {!statusOnDay && availInfo?.status === 'AVAILABLE'  && <span className="w-1.5 h-1.5 rounded-full bg-blue-400 flex-shrink-0" />}
              {(tooltipText || statusOnDay) && (
                <span className="absolute bottom-full left-0 mb-1.5 z-50 bg-gray-900 text-white text-[10px] rounded-lg px-2 py-1.5 shadow-xl whitespace-nowrap pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-100">
                  {statusOnDay ? `⚠ ${statusOnDay} in diesem Zeitraum` : tooltipText}
                </span>
              )}
            </span>
          );
        })() : (
          <span className="text-xs text-gray-300">—</span>
        )}
      </button>

      {isActive && isDraft && (
        <div
          ref={dropdownRef}
          className="absolute top-full left-0 z-50 w-60 bg-white rounded-xl shadow-xl border border-gray-200 py-1 mt-0.5"
        >
          {/* Aktueller Eintrag + Entfernen */}
          {assignment && (
            <>
              <div className="flex items-center justify-between px-3 py-1.5">
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${assignment.user ? empColor(assignment.user.employmentType) : 'bg-gray-200 text-gray-700'}`}>
                  {assignment.user ? assignment.user.name : assignment.customName}
                </span>
                <button
                  onClick={() => { onRemove(rowKey, dayIndex); onDeactivate(); }}
                  className="text-xs text-red-500 hover:text-red-700 ml-2 flex-shrink-0"
                >
                  ✕ Entfernen
                </button>
              </div>
              <div className="border-t border-gray-100 my-1" />
            </>
          )}

          {/* Suchfeld */}
          <div className="px-2 pb-1">
            <input
              autoFocus
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && search.trim()) {
                  // Wenn genau ein Mitarbeiter gefiltert → auswählen
                  const filtered = employees.filter(emp =>
                    emp.name.toLowerCase().includes(search.toLowerCase())
                  );
                  if (filtered.length === 1 && !usedOnDay.has(filtered[0].id)) {
                    onAssign(rowKey, dayIndex, filtered[0].id);
                  } else {
                    // Freitexteintrag
                    onAssignCustom(rowKey, dayIndex, search.trim());
                  }
                  onDeactivate();
                }
                if (e.key === 'Escape') onDeactivate();
              }}
              placeholder="Suchen oder eingeben…"
              className="w-full px-2 py-1.5 text-xs border border-gray-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-400"
            />
          </div>

          {/* Gefilterte Mitarbeiterliste */}
          <div className="max-h-44 overflow-y-auto">
            {employees
              .filter(emp => !search || emp.name.toLowerCase().includes(search.toLowerCase()))
              .slice()
              .sort((a, b) => a.name.localeCompare(b.name, 'de'))
              .map((emp) => {
                const isBlocked = usedOnDay.has(emp.id) && emp.id !== assignment?.userId;
                const statusOnDay = getEmployeeStatusOnDate(emp, cellDate);
                return (
                  <button
                    key={emp.id}
                    onClick={() => {
                      if (!isBlocked) { onAssign(rowKey, dayIndex, emp.id); onDeactivate(); }
                    }}
                    className={`w-full text-left px-3 py-1.5 text-xs flex items-center gap-2 ${
                      isBlocked ? 'opacity-40 cursor-not-allowed' : 'hover:bg-gray-50 cursor-pointer'
                    } ${assignment?.userId === emp.id ? 'font-semibold' : ''}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${emp.employmentType === 'FEST' ? 'bg-green-500' : 'bg-blue-500'}`} />
                    <span className={statusOnDay ? 'line-through text-gray-400' : ''}>{emp.name}</span>
                    {statusOnDay && (
                      <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ml-0.5 ${
                        statusOnDay === 'Krank' ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700'
                      }`}>
                        {statusOnDay}
                      </span>
                    )}
                    {isBlocked && <span className="ml-auto text-[10px] text-gray-400">bereits heute</span>}
                  </button>
                );
              })}

            {/* Freitext-Eintrag wenn Suche nicht leer und kein exakter Match */}
            {search.trim() && !employees.some(e => e.name.toLowerCase() === search.toLowerCase()) && (
              <button
                onClick={() => { onAssignCustom(rowKey, dayIndex, search.trim()); onDeactivate(); }}
                className="w-full text-left px-3 py-1.5 text-xs flex items-center gap-2 hover:bg-amber-50 cursor-pointer text-amber-700 border-t border-gray-100 mt-1"
              >
                <span className="w-1.5 h-1.5 rounded-full flex-shrink-0 bg-amber-400" />
                „{search.trim()}" eintragen
              </button>
            )}
          </div>
        </div>
      )}
    </td>
  );
});

// ─── Preview Modal Body ───────────────────────────────────────────────────────

function PreviewModalBody({
  assignments,
  weekDates,
}: {
  assignments: Plan089PreviewAssignment[];
  weekDates: Date[];
}) {
  const byRow = new Map<string, Map<number, Plan089PreviewAssignment>>();
  for (const a of assignments) {
    if (!byRow.has(a.rowKey)) byRow.set(a.rowKey, new Map());
    byRow.get(a.rowKey)!.set(a.dayIndex, a);
  }

  const rows = PLAN_ROWS.filter((r) => r.type === 'row' && byRow.has(r.key)) as Extract<RowDef, { type: 'row' }>[];

  if (rows.length === 0) {
    return (
      <p className="text-sm text-gray-500 text-center py-8">
        Keine Mitarbeiter mit eingetragener Verfügbarkeit für diese Woche gefunden.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="border-collapse w-full text-xs">
        <thead>
          <tr className="bg-gray-50">
            <th className="text-left px-2 py-1.5 border-b border-gray-200 font-semibold text-gray-600 w-32">Reihe</th>
            {weekDates.slice(0, 6).map((date, i) => (
              <th key={i} className="px-1.5 py-1.5 border-b border-gray-200 text-center font-semibold text-gray-600 w-20">
                {DAY_LABELS[i]}&nbsp;{formatDate(date)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className="hover:bg-gray-50">
              <td className="px-2 py-1 font-medium text-gray-700 border-r border-gray-100">{row.label}</td>
              {Array.from({ length: 6 }, (_, dayIndex) => {
                const a = byRow.get(row.key)?.get(dayIndex);
                return (
                  <td key={dayIndex} className="border border-gray-100 px-1.5 py-1 text-center">
                    {a ? (
                      <span className={`px-1.5 py-0.5 rounded-full text-xs font-medium ${empColor(a.user.employmentType)}`}>
                        {a.user.name.split(' ')[0]}
                      </span>
                    ) : (
                      <span className="text-gray-300">—</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function Plan089Page() {
  const [weekStart, setWeekStart] = useState(() => getMondayOfWeek(new Date()));
  const [plan, setPlan] = useState<Weekly089Plan | null>(null);
  const [employees, setEmployees] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [activeCell, setActiveCell] = useState<{ rowKey: string; dayIndex: number } | null>(null);
  const [previewData, setPreviewData] = useState<Plan089PreviewAssignment[] | null>(null);
  const [previewWarnings, setPreviewWarnings] = useState<string[]>([]);
  const [zoom, setZoom] = useState(1);
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [weekAvail, setWeekAvail] = useState<Map<string, Map<string, AvailInfo>>>(new Map());
  const pinchRef = useRef<number | null>(null);

  const [notes, setNotes] = useState({
    specialsText: '',
    infosText: '',
    vaText: '',
    birthdayText: '',
    startTimesText: '',
    changedStartTimesText: '',
  });
  const [dayNotes, setDayNotes] = useState<Record<string, string>>({});

  function showToast(text: string, type: 'success' | 'error' = 'success') {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3000);
  }

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [p, emps, avails] = await Promise.all([
        api.plan089.get(weekStart),
        api.users.list(),
        api.availability.weekAdmin(weekStart).catch(() => []),
      ]);
      const plan = p as Weekly089Plan;
      setPlan(plan);
      setNotes({
        specialsText: plan.specialsText ?? '',
        infosText: plan.infosText ?? '',
        vaText: plan.vaText ?? '',
        birthdayText: plan.birthdayText ?? '',
        startTimesText: plan.startTimesText ?? '',
        changedStartTimesText: plan.changedStartTimesText ?? '',
      });
      setDayNotes((plan.dayNotes as Record<string, string>) ?? {});
      setEmployees(emps as User[]);
      const aMap = new Map<string, Map<string, AvailInfo>>();
      for (const a of avails as any[]) {
        const dateStr = (a.date as string).split('T')[0];
        if (!aMap.has(a.userId)) aMap.set(a.userId, new Map());
        aMap.get(a.userId)!.set(dateStr, { status: a.status, preferredBar: a.preferredBar, shiftPreference: a.shiftPreference });
      }
      setWeekAvail(aMap);
    } catch (err: any) {
      showToast('Fehler: ' + err.message, 'error');
    } finally {
      setIsLoading(false);
    }
  }, [weekStart]);

  useEffect(() => {
    setActiveCell(null);
    loadData();
  }, [loadData]);

  // ─── Derived data ─────────────────────────────────────────────────────────

  const assignMap = useMemo(() => {
    const m = new Map<string, Map<number, Plan089Assignment>>();
    for (const a of plan?.assignments ?? []) {
      if (!m.has(a.rowKey)) m.set(a.rowKey, new Map());
      m.get(a.rowKey)!.set(a.dayIndex, a);
    }
    return m;
  }, [plan?.assignments]);

  const usedByDay = useMemo(() => {
    const m = new Map<number, Set<string>>();
    for (const a of plan?.assignments ?? []) {
      if (!m.has(a.dayIndex)) m.set(a.dayIndex, new Set());
      if (a.userId) m.get(a.dayIndex)!.add(a.userId);
    }
    return m;
  }, [plan?.assignments]);

  const sundayHasAnyAssignment = useMemo(
    () => (plan?.assignments ?? []).some((a) => a.dayIndex === 6),
    [plan?.assignments]
  );

  const weekDates = useMemo(() => getWeekDates(weekStart), [weekStart]);

  // Heute normalisiert auf Mitternacht UTC – für tagesbasierte Bearbeitbarkeit
  const todayUTC = useMemo(() => {
    const d = new Date();
    d.setUTCHours(0, 0, 0, 0);
    return d;
  }, []);

  // ─── Handlers ─────────────────────────────────────────────────────────────

  const handleActivate = useCallback((rowKey: string, dayIndex: number) => {
    setActiveCell((prev) =>
      prev?.rowKey === rowKey && prev?.dayIndex === dayIndex ? null : { rowKey, dayIndex }
    );
  }, []);

  const handleDeactivate = useCallback(() => setActiveCell(null), []);

  async function handleAssign(rowKey: string, dayIndex: number, userId: string) {
    if (!plan) return;
    const emp = employees.find((e) => e.id === userId);
    if (!emp) return;

    // Optimistic update
    const optimistic: Plan089Assignment = {
      id: 'opt-' + Date.now(),
      planId: plan.id,
      rowKey,
      dayIndex,
      userId,
      user: { id: emp.id, name: emp.name, employmentType: emp.employmentType },
    };
    const prevPlan = plan;
    setPlan((prev) => {
      if (!prev) return prev;
      const filtered = prev.assignments.filter(
        (a) => !(a.rowKey === rowKey && a.dayIndex === dayIndex)
      );
      return { ...prev, status: 'DRAFT', assignments: [...filtered, optimistic] };
    });

    try {
      const res = await api.plan089.assign(plan.id, rowKey, dayIndex, userId);
      const saved = (res as any).assignment as Plan089Assignment;
      setPlan((prev) => {
        if (!prev) return prev;
        const filtered = prev.assignments.filter(
          (a) => !(a.rowKey === rowKey && a.dayIndex === dayIndex)
        );
        return { ...prev, status: 'DRAFT', assignments: [...filtered, saved] };
      });
    } catch (err: any) {
      setPlan(prevPlan);
      showToast('Fehler: ' + err.message, 'error');
    }
  }

  async function handleAssignCustom(rowKey: string, dayIndex: number, customName: string) {
    if (!plan) return;
    const optimistic: Plan089Assignment = {
      id: 'opt-' + Date.now(),
      planId: plan.id,
      rowKey,
      dayIndex,
      userId: null,
      user: null,
      customName,
    };
    const prevPlan = plan;
    setPlan((prev) => {
      if (!prev) return prev;
      const filtered = prev.assignments.filter(
        (a) => !(a.rowKey === rowKey && a.dayIndex === dayIndex)
      );
      return { ...prev, status: 'DRAFT', assignments: [...filtered, optimistic] };
    });
    try {
      const res = await (api.plan089 as any).assignCustom(plan.id, rowKey, dayIndex, customName);
      const saved = (res as any).assignment as Plan089Assignment;
      setPlan((prev) => {
        if (!prev) return prev;
        const filtered = prev.assignments.filter(
          (a) => !(a.rowKey === rowKey && a.dayIndex === dayIndex)
        );
        return { ...prev, status: 'DRAFT', assignments: [...filtered, saved] };
      });
    } catch (err: any) {
      setPlan(prevPlan);
      showToast('Fehler: ' + err.message, 'error');
    }
  }

  async function handleRemove(rowKey: string, dayIndex: number) {
    if (!plan) return;
    const prevPlan = plan;
    setPlan((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        status: 'DRAFT',
        assignments: prev.assignments.filter(
          (a) => !(a.rowKey === rowKey && a.dayIndex === dayIndex)
        ),
      };
    });
    try {
      await api.plan089.remove(plan.id, rowKey, dayIndex);
    } catch (err: any) {
      setPlan(prevPlan);
      showToast('Fehler: ' + err.message, 'error');
    }
  }

  async function handleGenerate() {
    if (!plan) return;
    setIsGenerating(true);
    try {
      const result = await api.plan089.generate(plan.id) as any;
      setPreviewData(result.assignments);
      setPreviewWarnings(result.warnings ?? []);
    } catch (err: any) {
      showToast('Fehler: ' + err.message, 'error');
    } finally {
      setIsGenerating(false);
    }
  }

  async function handleApplyPreview() {
    if (!plan || !previewData) return;
    setIsApplying(true);
    try {
      const updated = await api.plan089.applyPreview(
        plan.id,
        previewData.map(({ rowKey, dayIndex, userId }) => ({ rowKey, dayIndex, userId }))
      );
      setPlan(updated as Weekly089Plan);
      setPreviewData(null);
      showToast('Plan übernommen');
    } catch (err: any) {
      showToast('Fehler: ' + err.message, 'error');
    } finally {
      setIsApplying(false);
    }
  }

  async function handleSaveNotes() {
    if (!plan) return;
    setIsSaving(true);
    try {
      await api.plan089.updateNotes(plan.id, {
        ...notes,
        dayNotes: dayNotes as any,
      });
      showToast('Notizen gespeichert');
    } catch (err: any) {
      showToast('Fehler: ' + err.message, 'error');
    } finally {
      setIsSaving(false);
    }
  }

  async function handlePublish() {
    if (!plan) return;
    if (!confirm('Plan veröffentlichen?')) return;
    setIsSaving(true);
    try {
      const updated = await api.plan089.publish(plan.id);
      setPlan(updated as Weekly089Plan);
      showToast('Plan veröffentlicht');
    } catch (err: any) {
      showToast('Fehler: ' + err.message, 'error');
    } finally {
      setIsSaving(false);
    }
  }

  // ─── Pinch zoom ───────────────────────────────────────────────────────────

  function handlePinchMove(e: React.TouchEvent) {
    if (e.touches.length !== 2) return;
    const d = Math.hypot(
      e.touches[0].clientX - e.touches[1].clientX,
      e.touches[0].clientY - e.touches[1].clientY,
    );
    if (pinchRef.current !== null) {
      setZoom((z) => Math.min(2.5, Math.max(0.5, z * (d / pinchRef.current!))));
    }
    pinchRef.current = d;
  }

  function handlePinchEnd() {
    pinchRef.current = null;
  }

  // ─── Render ───────────────────────────────────────────────────────────────

  if (isLoading) {
    return (
      <div className="flex justify-center items-center min-h-[60vh]">
        <LoadingSpinner size="lg" text="Lade Plan..." />
      </div>
    );
  }

  const isDraft = plan?.status === 'DRAFT';

  const globalNoteFields: { key: keyof typeof notes; label: string; placeholder: string }[] = [
    { key: 'specialsText',          label: 'Specials 089',             placeholder: 'z.B. Happy Hour 22–23 Uhr' },
    { key: 'infosText',             label: 'Infos',                    placeholder: 'Allgemeine Infos für die Woche' },
    { key: 'vaText',                label: 'VA / Messe / Feiertag',    placeholder: 'z.B. Freitag: Firmenfeier' },
    { key: 'birthdayText',          label: 'Geburtstag',               placeholder: 'z.B. Anna hat am Do Geburtstag' },
    { key: 'startTimesText',        label: 'Anfangszeiten',            placeholder: 'Standard-Anfangszeiten' },
    { key: 'changedStartTimesText', label: 'Veränderte Anfangszeiten', placeholder: 'Abweichende Zeiten diese Woche' },
  ];

  const inputCls = 'w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none disabled:bg-gray-50 disabled:text-gray-400';

  return (
    <div className="max-w-[1100px] mx-auto px-4 py-6">

      {/* Header */}
      <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">089 Plan</h1>
          <p className="text-sm text-white/60 mt-0.5">
            KW {weekStart}&nbsp;·&nbsp;
            <span className={`font-medium ${isDraft ? 'text-amber-600' : 'text-green-600'}`}>
              {plan?.status}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setWeekStart((w) => addWeeks(w, -1))}
            className="px-3 py-1.5 text-sm text-white border border-white/20 rounded-lg hover:bg-white/10"
          >
            ← Woche
          </button>
          <button
            onClick={() => setWeekStart((w) => addWeeks(w, 1))}
            className="px-3 py-1.5 text-sm text-white border border-white/20 rounded-lg hover:bg-white/10"
          >
            Woche →
          </button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleGenerate}
            isLoading={isGenerating}
          >
            Autogenerieren
          </Button>
          {isDraft && (
            <Button size="sm" onClick={handlePublish} isLoading={isSaving}>
              Veröffentlichen
            </Button>
          )}
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div className={`mb-4 p-3 rounded-xl text-sm font-medium ${
          toast.type === 'error' ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'
        }`}>
          {toast.text}
        </div>
      )}

      {/* Mobile zoom controls */}
      <div className="flex items-center gap-2 md:hidden mb-3">
        <button
          onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.1).toFixed(1)))}
          className="w-8 h-8 flex items-center justify-center rounded-lg border border-white/20 text-white hover:bg-white/10 font-bold text-lg"
        >
          −
        </button>
        <span className="text-xs w-12 text-center font-mono text-white/70">{Math.round(zoom * 100)}%</span>
        <button
          onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.1).toFixed(1)))}
          className="w-8 h-8 flex items-center justify-center rounded-lg border border-white/20 text-white hover:bg-white/10 font-bold text-lg"
        >
          +
        </button>
        <button
          onClick={() => setZoom(1)}
          className="text-xs text-white/50 underline ml-1"
        >
          Reset
        </button>
      </div>

      {/* Grid */}
      <div
        className="overflow-auto rounded-2xl border border-gray-200 shadow-sm bg-white mb-8"
        onTouchMove={handlePinchMove}
        onTouchEnd={handlePinchEnd}
      >
        <div
          style={
            zoom !== 1
              ? { transform: `scale(${zoom})`, transformOrigin: 'top left', width: `${(100 / zoom).toFixed(1)}%` }
              : undefined
          }
        >
          <table className="border-collapse w-full text-sm">
            <thead>
              <tr className="bg-gray-50">
                <th className="text-left px-3 py-2 text-xs font-semibold text-gray-500 border-b border-r border-gray-200 w-36 whitespace-nowrap">
                  Reihe
                </th>
                {weekDates.map((date, i) => (
                  <th
                    key={i}
                    className={`px-2 py-2 text-xs font-semibold border-b border-gray-200 text-center w-28 ${
                      i === 6 ? 'text-gray-400' : 'text-gray-700'
                    }`}
                  >
                    {DAY_LABELS[i]}&nbsp;{formatDate(date)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PLAN_ROWS.map((row) => {
                if (row.type === 'header') {
                  return (
                    <tr key={row.key}>
                      <td
                        colSpan={8}
                        className="bg-gray-100 px-3 py-1.5 text-xs font-bold text-gray-500 uppercase tracking-wide border-t border-b border-gray-200"
                      >
                        {row.label}
                      </td>
                    </tr>
                  );
                }

                return (
                  <tr key={row.key} className="hover:bg-gray-50/50">
                    <RowLabel label={row.label} startTimes={row.startTimes} />
                    {Array.from({ length: 7 }, (_, dayIndex) => {
                      const assignment = assignMap.get(row.key)?.get(dayIndex) ?? null;
                      const isDisabled = !!(row.bauchladenOnly && dayIndex !== 4 && dayIndex !== 5);
                      const isSundayClosed = dayIndex === 6 && !sundayHasAnyAssignment;
                      const isActive =
                        activeCell?.rowKey === row.key && activeCell?.dayIndex === dayIndex;
                      const usedOnDay = usedByDay.get(dayIndex) ?? new Set<string>();

                      const dayDateStr = weekDates[dayIndex].toISOString().split('T')[0];
                      const availInfo = assignment?.userId
                        ? (weekAvail.get(assignment.userId)?.get(dayDateStr) ?? null)
                        : null;
                      const nonStd = !isActiveOnDay(row.key, dayIndex);

                      // Zelle bearbeitbar wenn: Datum >= heute (unabhängig vom Plan-Status)
                      const cellDate = weekDates[dayIndex];
                      const isCellEditable = cellDate >= todayUTC;

                      return (
                        <PlanCell
                          key={dayIndex}
                          rowKey={row.key}
                          dayIndex={dayIndex}
                          startTime={row.startTimes[dayIndex]}
                          assignment={assignment}
                          employees={employees}
                          usedOnDay={usedOnDay}
                          isActive={isActive}
                          isDraft={isCellEditable}
                          isDisabled={isDisabled}
                          isSundayClosed={isSundayClosed}
                          availInfo={availInfo}
                          isNonStandard={nonStd}
                          cellDate={cellDate}
                          onActivate={handleActivate}
                          onDeactivate={handleDeactivate}
                          onAssign={handleAssign}
                          onAssignCustom={handleAssignCustom}
                          onRemove={handleRemove}
                        />
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Notes section */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 mb-4">
        <h2 className="text-sm font-bold text-gray-700 mb-4 uppercase tracking-wide">Tages-Notizen</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 mb-4">
          {weekDates.map((date, i) => (
            <div key={i}>
              <label className="text-xs font-semibold text-gray-600 mb-1 block">
                {DAY_LABELS[i]}&nbsp;{formatDate(date)}
              </label>
              <textarea
                rows={2}
                value={dayNotes[String(i)] ?? ''}
                onChange={(e) =>
                  setDayNotes((prev) => ({ ...prev, [String(i)]: e.target.value }))
                }
                placeholder="Notiz…"
                className={inputCls}
                disabled={date < todayUTC}
              />
            </div>
          ))}
        </div>

        <h2 className="text-sm font-bold text-gray-700 mb-4 uppercase tracking-wide border-t border-gray-100 pt-4">Wöchentliche Notizen</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {globalNoteFields.map(({ key, label, placeholder }) => (
            <div key={key}>
              <label className="text-xs font-semibold text-gray-600 mb-1 block">{label}</label>
              <textarea
                rows={2}
                value={notes[key]}
                onChange={(e) => setNotes((prev) => ({ ...prev, [key]: e.target.value }))}
                placeholder={placeholder}
                className={inputCls}
                disabled={!isDraft}
              />
            </div>
          ))}
        </div>

        {isDraft && (
          <div className="mt-4 flex justify-end">
            <Button size="sm" onClick={handleSaveNotes} isLoading={isSaving}>
              Notizen speichern
            </Button>
          </div>
        )}
      </div>

      {/* Preview modal */}
      <Modal
        isOpen={previewData !== null}
        onClose={() => { setPreviewData(null); setPreviewWarnings([]); }}
        title="Automatisch generierter Plan – Vorschau"
        size="xl"
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => setPreviewData(null)}>
              Abbrechen
            </Button>
            <Button className="flex-1" onClick={handleApplyPreview} isLoading={isApplying}>
              Übernehmen
            </Button>
          </div>
        }
      >
        {previewWarnings.length > 0 && (
          <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-xl">
            <p className="text-xs font-semibold text-amber-700 mb-1.5">
              ⚠ {previewWarnings.length} Position{previewWarnings.length !== 1 ? 'en' : ''} konnten nicht besetzt werden:
            </p>
            <ul className="space-y-0.5">
              {previewWarnings.map((w, i) => (
                <li key={i} className="text-xs text-amber-700">· {w}</li>
              ))}
            </ul>
          </div>
        )}
        {previewData && (
          <PreviewModalBody assignments={previewData} weekDates={weekDates} />
        )}
      </Modal>
    </div>
  );
}
