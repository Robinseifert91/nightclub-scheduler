'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { api } from '@/lib/api';
import { getWeekDates, getMondayOfWeek, getWeekNumber, toDateString } from '@/lib/utils';
import { isPreHoliday, getNextHolidayName } from '@/lib/holidays';
import ConflictPanel from '@/components/schedule/ConflictPanel';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import type {
  WeeklySchedule, User, Position, Availability,
  Conflict, Assignment, ShiftSlot, Shift,
} from '@/types';

// ─── Typen ────────────────────────────────────────────────────────────────────

interface CellDropdownProps {
  slotId: string;
  shiftId: string;
  shiftDate: Date;
  currentAssignments: Assignment[];
  employees: User[];
  availForDay: Map<string, Availability>;
  weeklyCountByUser: Map<string, number>;
  alreadyInShift: Set<string>;
  isDraft: boolean;
  onAdd: (userId: string) => void;
  onRemove: (assignmentId: string) => void;
  onClose: () => void;
}

interface PlanCellProps {
  shift: Shift | undefined;
  slot: ShiftSlot | undefined;
  position: Position;
  date: Date;
  assignments: Assignment[];
  employees: User[];
  availForDay: Map<string, Availability>;
  weeklyCountByUser: Map<string, number>;
  alreadyInShift: Set<string>;
  isDraft: boolean;
  isLoading: boolean;
  onAdd: (userId: string, shiftId: string, slotId: string) => void;
  onRemove: (assignmentId: string) => void;
}

// ─── Helper ────────────────────────────────────────────────────────────────────

const WEEKDAYS_DE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

function formatDayHeader(date: Date): string {
  const day = date.getDate().toString().padStart(2, '0');
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  return `${day}.${month}`;
}

function empColor(emp: User): string {
  return emp.employmentType === 'FEST'
    ? 'bg-green-600 text-white'
    : 'bg-blue-500 text-white';
}

function empBadgeColor(emp: User): string {
  return emp.employmentType === 'FEST'
    ? 'bg-green-100 text-green-800'
    : 'bg-blue-100 text-blue-700';
}

function availStatus(avail: Availability | undefined): 'PREFERRED' | 'AVAILABLE' | 'UNAVAILABLE' | 'NONE' {
  return (avail?.status as any) ?? 'NONE';
}

// ─── CellDropdown ─────────────────────────────────────────────────────────────

function CellDropdown({
  currentAssignments, employees, availForDay, weeklyCountByUser,
  alreadyInShift, isDraft, slotId, onAdd, onRemove, onClose,
}: CellDropdownProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [onClose]);

  const currentUserIds = new Set(currentAssignments.map((a) => a.userId));

  // Sortiere nach wöchentlichem Einsatz (aufsteigend = weniger Einsätze zuerst)
  const sorted = [...employees].sort((a, b) => {
    const ca = weeklyCountByUser.get(a.id) ?? 0;
    const cb = weeklyCountByUser.get(b.id) ?? 0;
    return ca - cb;
  });

  const minijobEmp = sorted.filter((e) => e.employmentType === 'MINIJOB');
  const festEmp = sorted.filter((e) => e.employmentType === 'FEST');

  function canAssign(emp: User): { ok: boolean; reason: string } {
    const avail = availForDay.get(emp.id);
    const status = availStatus(avail);
    if (status === 'UNAVAILABLE') return { ok: false, reason: 'Nicht verfügbar' };
    if (alreadyInShift.has(emp.id) && !currentUserIds.has(emp.id))
      return { ok: false, reason: 'Bereits in dieser Schicht' };

    const hasPos = emp.positions.some((p) => p.id === (currentAssignments[0]?.slot?.positionId ?? slotId));
    // Wir prüfen position anhand slot - vereinfacht: wenn Employee nicht angezeigt wäre, wird er ausgegraut
    const weeklyCount = weeklyCountByUser.get(emp.id) ?? 0;
    if (emp.employmentType === 'MINIJOB' && emp.maxShiftsPerWeek != null && weeklyCount >= emp.maxShiftsPerWeek)
      return { ok: false, reason: `Max. ${emp.maxShiftsPerWeek} Schichten/Woche erreicht` };
    if (currentUserIds.has(emp.id)) return { ok: false, reason: 'Bereits eingeteilt' };
    return { ok: true, reason: status === 'PREFERRED' ? '★ Bevorzugt' : status === 'AVAILABLE' ? '✓ Verfügbar' : '? Keine Angabe' };
  }

  function EmpRow({ emp }: { emp: User }) {
    const { ok, reason } = canAssign(emp);
    const weeklyCount = weeklyCountByUser.get(emp.id) ?? 0;
    return (
      <button
        onClick={() => ok && onAdd(emp.id)}
        disabled={!ok}
        className={`w-full text-left px-3 py-1.5 rounded text-sm flex items-center justify-between gap-2 transition-colors ${
          ok ? 'hover:bg-gray-100 cursor-pointer' : 'opacity-40 cursor-not-allowed'
        }`}
        title={reason}
      >
        <span className="flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full flex-shrink-0 ${emp.employmentType === 'FEST' ? 'bg-green-500' : 'bg-blue-400'}`} />
          <span className="font-medium truncate">{emp.name}</span>
        </span>
        <span className="text-xs text-gray-400 flex-shrink-0">{weeklyCount}×</span>
      </button>
    );
  }

  return (
    <div
      ref={ref}
      className="absolute z-50 bg-white border border-gray-200 rounded-xl shadow-xl w-64 overflow-hidden"
      style={{ top: '100%', left: 0, marginTop: 4 }}
    >
      {/* Aktuell eingeteilt */}
      {currentAssignments.length > 0 && (
        <div className="p-2 border-b border-gray-100">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide px-1 mb-1">Eingeteilt</p>
          {currentAssignments.map((a) => {
            const emp = employees.find((e) => e.id === a.userId);
            return (
              <div key={a.id} className="flex items-center justify-between px-1 py-1 rounded hover:bg-gray-50">
                <span className="text-sm font-medium text-gray-800">{emp?.name ?? a.userId}</span>
                {isDraft && (
                  <button
                    onClick={() => onRemove(a.id)}
                    className="text-xs text-red-500 hover:text-red-700 px-1.5 py-0.5 rounded hover:bg-red-50"
                  >
                    Entfernen
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {isDraft && (
        <div className="p-2 max-h-64 overflow-y-auto">
          {festEmp.length > 0 && (
            <>
              <p className="text-xs font-semibold text-green-600 uppercase tracking-wide px-1 mb-1">FEST</p>
              {festEmp.map((emp) => <EmpRow key={emp.id} emp={emp} />)}
            </>
          )}
          {minijobEmp.length > 0 && (
            <>
              <p className="text-xs font-semibold text-blue-500 uppercase tracking-wide px-1 mb-1 mt-2">MINIJOB</p>
              {minijobEmp.map((emp) => <EmpRow key={emp.id} emp={emp} />)}
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ─── PlanCell ─────────────────────────────────────────────────────────────────

const PlanCell = React.memo(function PlanCell({
  shift, slot, position, date, assignments, employees,
  availForDay, weeklyCountByUser, alreadyInShift,
  isDraft, isLoading, onAdd, onRemove,
}: PlanCellProps) {
  const [showDropdown, setShowDropdown] = useState(false);

  const handleAdd = useCallback((userId: string) => {
    if (shift && slot) {
      onAdd(userId, shift.id, slot.id);
      setShowDropdown(false);
    }
  }, [shift, slot, onAdd]);

  const handleRemove = useCallback((assignmentId: string) => {
    onRemove(assignmentId);
    setShowDropdown(false);
  }, [onRemove]);

  const required = slot?.required ?? 0;
  const count = assignments.length;

  let borderColor = 'border-gray-200';
  if (required > 0) {
    if (count < required) borderColor = 'border-red-300 bg-red-50';
    else if (count > position.maxPerShift) borderColor = 'border-yellow-300 bg-yellow-50';
    else if (count >= required) borderColor = 'border-green-200 bg-green-50/30';
  }

  if (!shift || !slot) {
    return (
      <td className="border border-gray-100 p-1 text-center">
        <span className="text-xs text-gray-300">—</span>
      </td>
    );
  }

  return (
    <td className={`border ${borderColor} p-1 align-top relative min-w-[100px]`}>
      <div className="flex flex-wrap gap-1 min-h-[28px]">
        {assignments.map((a) => {
          const emp = employees.find((e) => e.id === a.userId);
          if (!emp) return null;
          const weeklyCount = weeklyCountByUser.get(emp.id) ?? 0;
          const fs = emp.fairnessStats;
          const tooltip = `${emp.name}\nTyp: ${emp.employmentType}\nKW-Einsätze: ${weeklyCount}${fs ? `, WE: ${fs.weekendShifts}` : ''}`;
          return (
            <span
              key={a.id}
              title={tooltip}
              className={`inline-flex items-center gap-1 text-xs px-1.5 py-0.5 rounded-full font-medium ${empColor(emp)}`}
            >
              {emp.name.split(' ')[0]}
              {isDraft && (
                <button
                  onClick={(e) => { e.stopPropagation(); onRemove(a.id); }}
                  className="ml-0.5 hover:bg-white/20 rounded-full w-3 h-3 flex items-center justify-center text-[10px] leading-none"
                  title="Entfernen"
                >
                  ×
                </button>
              )}
            </span>
          );
        })}

        {isDraft && !isLoading && (
          <button
            onClick={() => setShowDropdown((v) => !v)}
            className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-gray-200 text-gray-600 hover:bg-indigo-100 hover:text-indigo-700 text-xs font-bold transition-colors"
            title="Mitarbeiter hinzufügen"
          >
            +
          </button>
        )}

        {isLoading && (
          <span className="inline-flex items-center">
            <svg className="animate-spin w-3.5 h-3.5 text-gray-400" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
            </svg>
          </span>
        )}
      </div>

      {showDropdown && (
        <CellDropdown
          slotId={slot.id}
          shiftId={shift.id}
          shiftDate={date}
          currentAssignments={assignments}
          employees={employees}
          availForDay={availForDay}
          weeklyCountByUser={weeklyCountByUser}
          alreadyInShift={alreadyInShift}
          isDraft={isDraft}
          onAdd={handleAdd}
          onRemove={handleRemove}
          onClose={() => setShowDropdown(false)}
        />
      )}
    </td>
  );
});

// ─── Hauptseite ───────────────────────────────────────────────────────────────

export default function WeeklyPlanPage() {
  const [weekStart, setWeekStart] = useState<string>(() =>
    toDateString(getMondayOfWeek(new Date()))
  );
  const [schedule, setSchedule] = useState<WeeklySchedule | null>(null);
  const [employees, setEmployees] = useState<User[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [availabilities, setAvailabilities] = useState<Availability[]>([]);
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [dayGenerating, setDayGenerating] = useState<Set<string>>(new Set());
  const [isPublishing, setIsPublishing] = useState(false);
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [showConflicts, setShowConflicts] = useState(true);

  function showMsg(text: string, type: 'success' | 'error' = 'success') {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3500);
  }

  const loadWeek = useCallback(async (ws: string) => {
    setIsLoading(true);
    try {
      const [schedules, emps, pos, avails] = await Promise.all([
        api.schedules.list(),
        api.users.list(),
        api.users.positions(),
        api.availability.weekAdmin(ws),
      ]);
      setEmployees(emps as User[]);
      setPositions(pos as Position[]);
      setAvailabilities(avails as Availability[]);

      const found = (schedules as WeeklySchedule[]).find(
        (s) => toDateString(new Date(s.weekStart)) === ws
      );
      if (found) {
        const detail = await api.schedules.get(found.id) as WeeklySchedule;
        setSchedule(detail);
        setConflicts(detail.conflicts ?? []);
      } else {
        setSchedule(null);
        setConflicts([]);
      }
    } catch (err: any) {
      showMsg('Fehler beim Laden: ' + err.message, 'error');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { loadWeek(weekStart); }, [weekStart, loadWeek]);

  function navigateWeek(dir: -1 | 1) {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + dir * 7);
    setWeekStart(toDateString(d));
  }

  // ─── Berechnete Hilfsdaten ────────────────────────────────────────────────

  const weekDates = useMemo(() => getWeekDates(new Date(weekStart)), [weekStart]);

  const availMap = useMemo(() => {
    const m = new Map<string, Map<string, Availability>>();
    for (const avail of availabilities) {
      const dateStr = avail.date.split('T')[0];
      if (!m.has(avail.userId)) m.set(avail.userId, new Map());
      m.get(avail.userId)!.set(dateStr, avail);
    }
    return m;
  }, [availabilities]);

  const weeklyCountByUser = useMemo(() => {
    const m = new Map<string, number>();
    if (!schedule) return m;
    for (const shift of schedule.shifts) {
      for (const a of shift.assignments) {
        m.set(a.userId, (m.get(a.userId) ?? 0) + 1);
      }
    }
    return m;
  }, [schedule]);

  const shiftByDate = useMemo(() => {
    const m = new Map<string, Shift>();
    if (!schedule) return m;
    for (const shift of schedule.shifts) {
      m.set(shift.date.split('T')[0], shift);
    }
    return m;
  }, [schedule]);

  // slotId Lookup: positionId + dateStr → ShiftSlot
  const slotLookup = useMemo(() => {
    const m = new Map<string, ShiftSlot>();
    if (!schedule) return m;
    for (const shift of schedule.shifts) {
      const dateStr = shift.date.split('T')[0];
      for (const slot of shift.slots) {
        m.set(`${slot.positionId}__${dateStr}`, slot);
      }
    }
    return m;
  }, [schedule]);

  // Assignments per slot
  const assignsBySlot = useMemo(() => {
    const m = new Map<string, Assignment[]>();
    if (!schedule) return m;
    for (const shift of schedule.shifts) {
      for (const a of shift.assignments) {
        const list = m.get(a.slotId) ?? [];
        list.push(a);
        m.set(a.slotId, list);
      }
    }
    return m;
  }, [schedule]);

  // Assignments per shift (für alreadyInShift)
  const assignsByShift = useMemo(() => {
    const m = new Map<string, Set<string>>();
    if (!schedule) return m;
    for (const shift of schedule.shifts) {
      m.set(shift.id, new Set(shift.assignments.map((a) => a.userId)));
    }
    return m;
  }, [schedule]);

  const isDraft = !schedule || schedule.status === 'DRAFT';
  const weekNum = getWeekNumber(new Date(weekStart));
  const weekEndDate = new Date(weekStart);
  weekEndDate.setDate(weekEndDate.getDate() + 6);

  // ─── Handler ──────────────────────────────────────────────────────────────

  const handleGenerateWeek = useCallback(async () => {
    setIsGenerating(true);
    try {
      let schedId = schedule?.id;
      if (!schedId) {
        const created = await api.schedules.create({ weekStart, shifts: [] }) as WeeklySchedule;
        schedId = created.id;
      }
      const result = await api.schedules.generateWeek(schedId) as any;
      showMsg(`${result.assignmentsCreated} Zuweisungen erstellt (Score: ${result.score}%)`);
      await loadWeek(weekStart);
    } catch (err: any) {
      showMsg('Fehler: ' + err.message, 'error');
    } finally {
      setIsGenerating(false);
    }
  }, [schedule, weekStart, loadWeek]);

  const handleGenerateDay = useCallback(async (dateStr: string) => {
    if (!schedule) return;
    setDayGenerating((prev) => new Set(prev).add(dateStr));
    try {
      await api.schedules.generateDay(schedule.id, dateStr);
      const detail = await api.schedules.get(schedule.id) as WeeklySchedule;
      setSchedule(detail);
      setConflicts(detail.conflicts ?? []);
      showMsg('Tag neu berechnet');
    } catch (err: any) {
      showMsg('Fehler: ' + err.message, 'error');
    } finally {
      setDayGenerating((prev) => { const s = new Set(prev); s.delete(dateStr); return s; });
    }
  }, [schedule]);

  const handlePublish = useCallback(async () => {
    if (!schedule) return;
    setIsPublishing(true);
    try {
      await api.schedules.publish(schedule.id);
      showMsg('Plan veröffentlicht!');
      await loadWeek(weekStart);
    } catch (err: any) {
      showMsg('Fehler: ' + err.message, 'error');
    } finally {
      setIsPublishing(false);
    }
  }, [schedule, weekStart, loadWeek]);

  const handleAddAssignment = useCallback(async (userId: string, shiftId: string, slotId: string) => {
    try {
      const newAssignment = await api.assignments.create({ userId, shiftId, slotId }) as Assignment;
      // Optimistisches Update
      setSchedule((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          shifts: prev.shifts.map((s) =>
            s.id === shiftId
              ? { ...s, assignments: [...s.assignments, newAssignment] }
              : s
          ),
        };
      });
    } catch (err: any) {
      showMsg('Fehler: ' + err.message, 'error');
    }
  }, []);

  const handleRemoveAssignment = useCallback(async (assignmentId: string) => {
    try {
      await api.assignments.delete(assignmentId);
      setSchedule((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          shifts: prev.shifts.map((s) => ({
            ...s,
            assignments: s.assignments.filter((a) => a.id !== assignmentId),
          })),
        };
      });
    } catch (err: any) {
      showMsg('Fehler: ' + err.message, 'error');
    }
  }, []);

  // ─── Render ───────────────────────────────────────────────────────────────

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <LoadingSpinner size="lg" text="Lade Wochenplan..." />
      </div>
    );
  }

  const weekEndStr = `${weekEndDate.getDate().toString().padStart(2, '0')}.${(weekEndDate.getMonth() + 1).toString().padStart(2, '0')}`;
  const weekStartStr = `${new Date(weekStart).getDate().toString().padStart(2, '0')}.${(new Date(weekStart).getMonth() + 1).toString().padStart(2, '0')}.${new Date(weekStart).getFullYear()}`;

  return (
    <div className="min-h-screen bg-gray-50 pb-24">
      {/* Toast */}
      {toast && (
        <div className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-xl shadow-lg text-sm font-medium transition-all ${
          toast.type === 'success' ? 'bg-green-600 text-white' : 'bg-red-600 text-white'
        }`}>
          {toast.text}
        </div>
      )}

      <div className="max-w-full px-4 py-6">
        {/* Header */}
        <div className="flex flex-col gap-3 mb-6">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3">
              {/* Woche Navigation */}
              <button
                onClick={() => navigateWeek(-1)}
                className="p-2 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 transition-colors"
                title="Vorherige Woche"
              >
                <svg className="w-4 h-4 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
              </button>

              <div>
                <h1 className="text-lg font-bold text-gray-900">
                  KW {weekNum} · {weekStartStr} – {weekEndStr}
                </h1>
                {schedule && (
                  <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                    schedule.status === 'PUBLISHED' ? 'bg-green-100 text-green-700' :
                    schedule.status === 'DRAFT' ? 'bg-yellow-100 text-yellow-700' :
                    'bg-gray-100 text-gray-600'
                  }`}>
                    {schedule.status === 'PUBLISHED' ? 'Veröffentlicht' :
                     schedule.status === 'DRAFT' ? 'Entwurf' : 'Archiviert'}
                    {schedule.score != null && ` · ${schedule.score}%`}
                  </span>
                )}
              </div>

              <button
                onClick={() => navigateWeek(1)}
                className="p-2 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 transition-colors"
                title="Nächste Woche"
              >
                <svg className="w-4 h-4 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>

            {/* Aktions-Buttons */}
            <div className="flex items-center gap-2">
              {isDraft && (
                <button
                  onClick={handleGenerateWeek}
                  disabled={isGenerating}
                  className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                >
                  {isGenerating ? (
                    <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                    </svg>
                  ) : (
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                    </svg>
                  )}
                  Woche automatisch planen
                </button>
              )}

              {schedule && isDraft && (
                <button
                  onClick={handlePublish}
                  disabled={isPublishing}
                  className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white text-sm font-medium rounded-xl hover:bg-green-700 disabled:opacity-60 transition-colors"
                >
                  {isPublishing ? (
                    <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                    </svg>
                  ) : (
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                  Speichern & Veröffentlichen
                </button>
              )}
            </div>
          </div>

          {/* Legende */}
          <div className="flex items-center gap-4 text-xs text-gray-500">
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded-full bg-green-500 inline-block" /> FEST
            </span>
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded-full bg-blue-400 inline-block" /> MINIJOB
            </span>
            <span className="flex items-center gap-1">
              <span className="text-yellow-500">★</span> Vorfeiertag
            </span>
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded border border-red-300 bg-red-50 inline-block" /> Unterbesetzt
            </span>
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded border border-yellow-300 bg-yellow-50 inline-block" /> Überbesetzt
            </span>
          </div>
        </div>

        {/* Kein Plan vorhanden */}
        {!schedule && !isLoading && (
          <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center mb-6">
            <div className="w-16 h-16 bg-indigo-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <svg className="w-8 h-8 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Kein Plan für diese Woche</h3>
            <p className="text-gray-500 text-sm mb-6">
              Klicke auf "Woche automatisch planen", um einen Entwurf zu erstellen.
            </p>
            <button
              onClick={handleGenerateWeek}
              disabled={isGenerating}
              className="px-6 py-3 bg-indigo-600 text-white font-medium rounded-xl hover:bg-indigo-700 disabled:opacity-60 transition-colors"
            >
              {isGenerating ? 'Wird generiert...' : 'Woche automatisch planen'}
            </button>
          </div>
        )}

        {/* Grid */}
        {schedule && (
          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm mb-6">
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-gray-50">
                    <th className="border border-gray-200 px-3 py-2 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide w-28">
                      Position
                    </th>
                    {weekDates.map((date, i) => {
                      const dateStr = toDateString(date);
                      const preHoliday = isPreHoliday(date);
                      const nextHolidayName = preHoliday ? getNextHolidayName(date) : null;
                      const isWE = date.getDay() === 5 || date.getDay() === 6;
                      const isDayGenerating = dayGenerating.has(dateStr);

                      return (
                        <th
                          key={dateStr}
                          className={`border border-gray-200 px-2 py-2 text-center min-w-[90px] ${
                            isWE ? 'bg-indigo-50' : 'bg-gray-50'
                          }`}
                        >
                          <div className="flex flex-col items-center gap-0.5">
                            <div className="flex items-center gap-1">
                              <span className={`text-xs font-bold ${isWE ? 'text-indigo-700' : 'text-gray-700'}`}>
                                {WEEKDAYS_DE[i]}
                              </span>
                              {preHoliday && (
                                <span
                                  className="text-yellow-500 text-xs"
                                  title={`Vorfeiertag (${nextHolidayName})`}
                                >
                                  ★
                                </span>
                              )}
                            </div>
                            <span className="text-xs text-gray-400">{formatDayHeader(date)}</span>
                            {/* Tag neu berechnen */}
                            {isDraft && (
                              <button
                                onClick={() => handleGenerateDay(dateStr)}
                                disabled={isDayGenerating || isGenerating}
                                className="mt-0.5 p-0.5 rounded hover:bg-indigo-100 text-gray-400 hover:text-indigo-600 disabled:opacity-40 transition-colors"
                                title="Diesen Tag neu berechnen"
                              >
                                {isDayGenerating ? (
                                  <svg className="animate-spin w-3 h-3" fill="none" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                                  </svg>
                                ) : (
                                  <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                                  </svg>
                                )}
                              </button>
                            )}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {positions.map((position) => (
                    <tr key={position.id} className="hover:bg-gray-50/50">
                      <td className="border border-gray-200 px-3 py-2 font-medium text-gray-800 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                            style={{ backgroundColor: position.color }}
                          />
                          <span className="text-xs">{position.name}</span>
                        </div>
                      </td>
                      {weekDates.map((date) => {
                        const dateStr = toDateString(date);
                        const shift = shiftByDate.get(dateStr);
                        const slot = slotLookup.get(`${position.id}__${dateStr}`);
                        const slotAssignments = slot ? (assignsBySlot.get(slot.id) ?? []) : [];
                        const alreadyInShift = shift ? (assignsByShift.get(shift.id) ?? new Set()) : new Set<string>();

                        // availForDay: userId → Availability für dieses Datum
                        const dayAvailMap = new Map<string, Availability>();
                        for (const emp of employees) {
                          const avail = availMap.get(emp.id)?.get(dateStr);
                          if (avail) dayAvailMap.set(emp.id, avail);
                        }

                        // Nur Mitarbeiter anzeigen die diese Position haben
                        const eligibleEmps = employees.filter((e) =>
                          e.positions.some((p) => p.id === position.id)
                        );

                        return (
                          <PlanCell
                            key={dateStr}
                            shift={shift}
                            slot={slot}
                            position={position}
                            date={date}
                            assignments={slotAssignments}
                            employees={eligibleEmps}
                            availForDay={dayAvailMap}
                            weeklyCountByUser={weeklyCountByUser}
                            alreadyInShift={alreadyInShift as Set<string>}
                            isDraft={isDraft}
                            isLoading={dayGenerating.has(dateStr)}
                            onAdd={handleAddAssignment}
                            onRemove={handleRemoveAssignment}
                          />
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Konflikt-Panel */}
        {conflicts.length > 0 && (
          <ConflictPanel
            conflicts={conflicts}
            onClose={() => setShowConflicts(false)}
          />
        )}

        {/* Wöchentliche Übersicht */}
        {schedule && weeklyCountByUser.size > 0 && (
          <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm">
            <h3 className="text-sm font-semibold text-gray-700 mb-3">Einsätze diese Woche</h3>
            <div className="flex flex-wrap gap-2">
              {employees.map((emp) => {
                const count = weeklyCountByUser.get(emp.id) ?? 0;
                if (count === 0) return null;
                const isOverMax = emp.employmentType === 'MINIJOB' && emp.maxShiftsPerWeek != null && count > emp.maxShiftsPerWeek;
                const isUnderMin = emp.employmentType === 'FEST' && emp.minShiftsPerWeek != null && count < emp.minShiftsPerWeek;
                return (
                  <div
                    key={emp.id}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border ${
                      isOverMax ? 'bg-red-50 border-red-200 text-red-700' :
                      isUnderMin ? 'bg-yellow-50 border-yellow-200 text-yellow-700' :
                      empBadgeColor(emp) + ' border-transparent'
                    }`}
                    title={`${emp.employmentType}${emp.maxShiftsPerWeek ? ` · Max: ${emp.maxShiftsPerWeek}` : ''}${emp.minShiftsPerWeek ? ` · Min: ${emp.minShiftsPerWeek}` : ''}`}
                  >
                    {emp.name.split(' ')[0]}
                    <span className="font-bold">{count}×</span>
                    {isOverMax && <span title="Über Maximum">⚠️</span>}
                    {isUnderMin && <span title="Unter Minimum">⚠️</span>}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
