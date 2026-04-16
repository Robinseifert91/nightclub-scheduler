'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { DashboardStats } from '@/types';
import { ACTIVE_BY_DAY, PLAN_ROWS, DAY_LABELS } from '@/lib/plan089Config';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import { useNotifications } from '@/context/NotificationContext';

function rowLabel(rowKey: string): string {
  const row = PLAN_ROWS.find(r => r.type === 'row' && r.key === rowKey);
  return row?.type === 'row' ? row.label : rowKey;
}

// ── Datums-Hilfsfunktionen ────────────────────────────────────────────────────

/** Nächsten Montag ab heute (UTC) */
function nextMonday(): Date {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  const dow = d.getUTCDay(); // 0=So
  const daysUntilMon = dow === 1 ? 7 : (8 - dow) % 7 || 7;
  d.setUTCDate(d.getUTCDate() + daysUntilMon);
  return d;
}

function toISO(d: Date) {
  return d.toISOString().split('T')[0];
}

/** Erster Tag des Monats (UTC) */
function monthStart(year: number, month: number): Date {
  return new Date(Date.UTC(year, month, 1));
}

/** Montag der Woche, in die `date` fällt */
function mondayOf(date: Date): Date {
  const d = new Date(date);
  const dow = d.getUTCDay();
  const diff = dow === 0 ? -6 : 1 - dow;
  d.setUTCDate(d.getUTCDate() + diff);
  return d;
}

// ── Vollständigkeitsprüfung ───────────────────────────────────────────────────
// BAR4_SRV wird nie automatisch besetzt → zählt nie als fehlend
const IGNORED_ROWS = new Set(['BAR4_SRV', 'SRV3']);

type DayPlan = {
  weekStart: string;
  planId: string;
  assignedRows: Set<string>; // rowKeys die an diesem dayIndex belegt sind
};

type DayStatus = { state: 'none' | 'complete' | 'incomplete'; missing: number };

function getDayStatus(dayPlan: DayPlan | null, utcDayOfWeek: number): DayStatus {
  const none: DayStatus = { state: 'none', missing: 0 };
  if (utcDayOfWeek === 0) return none;
  if (!dayPlan) return none;

  const dayIndex = utcDayOfWeek === 0 ? 6 : utcDayOfWeek - 1;
  const required = (ACTIVE_BY_DAY[dayIndex] ?? []).filter(r => !IGNORED_ROWS.has(r));
  if (required.length === 0) return none;

  const filled = required.filter(r => dayPlan.assignedRows.has(r));
  if (filled.length === 0) return none;
  const missing = required.length - filled.length;
  return { state: missing === 0 ? 'complete' : 'incomplete', missing };
}

// ── Plan-Kalender ─────────────────────────────────────────────────────────────

function PlanCalendar({ todayStr }: { todayStr: string }) {
  const router = useRouter();
  const today = new Date(todayStr + 'T00:00:00Z');

  const [viewYear,  setViewYear]  = useState(today.getUTCFullYear());
  const [viewMonth, setViewMonth] = useState(today.getUTCMonth()); // 0-based
  const [dayPlanMap, setDayPlanMap] = useState<Map<string, DayPlan>>(new Map());
  const [loading, setLoading] = useState(false);

  const loadMonth = useCallback(async (year: number, month: number) => {
    setLoading(true);
    try {
      const from = new Date(Date.UTC(year, month, 1));
      const to   = new Date(Date.UTC(year, month + 1, 0)); // letzter Tag des Monats
      // Puffer: Montag der ersten Woche bis Sonntag der letzten Woche
      const bufFrom = mondayOf(from);
      const bufTo   = new Date(to);
      // Bis zum Sonntag der letzten Woche
      const bufDow = bufTo.getUTCDay();
      if (bufDow !== 0) bufTo.setUTCDate(bufTo.getUTCDate() + (7 - bufDow));

      const plans: Array<{
        id: string;
        weekStart: string;
        status: string;
        assignments: Array<{ rowKey: string; dayIndex: number }>;
      }> = await api.plan089.list(toISO(bufFrom), toISO(bufTo));

      // Build dayPlanMap: dateStr → DayPlan
      const map = new Map<string, DayPlan>();
      for (const plan of plans) {
        const ws = new Date(plan.weekStart);
        // Build per-dayIndex set
        const byDay = new Map<number, Set<string>>();
        for (const a of plan.assignments) {
          if (!byDay.has(a.dayIndex)) byDay.set(a.dayIndex, new Set());
          byDay.get(a.dayIndex)!.add(a.rowKey);
        }
        // Map each Mo–Sa date
        for (let di = 0; di < 6; di++) {
          const d = new Date(ws.getTime() + di * 86400000);
          const key = toISO(d);
          map.set(key, {
            weekStart: toISO(ws),
            planId: plan.id,
            assignedRows: byDay.get(di) ?? new Set(),
          });
        }
      }
      setDayPlanMap(map);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadMonth(viewYear, viewMonth); }, [viewYear, viewMonth, loadMonth]);

  function prevMonth() {
    if (viewMonth === 0) { setViewYear(y => y - 1); setViewMonth(11); }
    else setViewMonth(m => m - 1);
  }
  function nextMonth() {
    if (viewMonth === 11) { setViewYear(y => y + 1); setViewMonth(0); }
    else setViewMonth(m => m + 1);
  }

  // Build calendar grid
  const firstDay   = monthStart(viewYear, viewMonth);
  const lastDay    = new Date(Date.UTC(viewYear, viewMonth + 1, 0));
  const gridStart  = mondayOf(firstDay);

  // Fill weeks until we've covered the whole month
  const weeks: Date[][] = [];
  const cursor = new Date(gridStart);
  while (cursor <= lastDay || weeks.length === 0) {
    const week: Date[] = [];
    for (let i = 0; i < 7; i++) {
      week.push(new Date(cursor));
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    weeks.push(week);
    if (cursor > lastDay && cursor.getUTCDay() === 1) break; // full weeks covered
  }

  const monthNames = ['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
  const dayHeaders = ['Mo','Di','Mi','Do','Fr','Sa','So'];

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 mb-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-semibold text-gray-900">Planübersicht</h2>
        <div className="flex items-center gap-2">
          <button
            onClick={prevMonth}
            className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-gray-100 text-gray-600 transition-colors"
          >
            ‹
          </button>
          <span className="text-sm font-medium text-gray-700 w-36 text-center">
            {monthNames[viewMonth]} {viewYear}
          </span>
          <button
            onClick={nextMonth}
            className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-gray-100 text-gray-600 transition-colors"
          >
            ›
          </button>
          {loading && <span className="text-xs text-gray-400 ml-1">…</span>}
        </div>
      </div>

      {/* Grid */}
      <div className="grid grid-cols-7 gap-1">
        {/* Day headers */}
        {dayHeaders.map(d => (
          <div key={d} className="text-center text-[10px] font-semibold text-gray-400 uppercase pb-1">
            {d}
          </div>
        ))}

        {/* Day cells */}
        {weeks.flat().map(date => {
          const dateStr   = toISO(date);
          const isThisMonth = date.getUTCMonth() === viewMonth;
          const isToday   = dateStr === todayStr;
          const isSunday  = date.getUTCDay() === 0;
          const dayPlan   = dayPlanMap.get(dateStr) ?? null;
          const status    = isThisMonth && !isSunday ? getDayStatus(dayPlan, date.getUTCDay()) : { state: 'none' as const, missing: 0 };

          // Cell bg
          const bgCls = status.state === 'incomplete'
            ? 'bg-red-50'
            : 'bg-white';

          // Border
          const borderCls = isToday
            ? 'ring-2 ring-blue-400'
            : 'border border-gray-100';

          const isClickable = isThisMonth && !isSunday && dayPlan;

          return (
            <button
              key={dateStr}
              disabled={!isClickable}
              onClick={() => {
                if (isClickable) {
                  router.push(`/admin/plan-089?weekStart=${dayPlan!.weekStart}`);
                }
              }}
              className={[
                'rounded-xl p-1.5 min-h-[52px] flex flex-col items-center justify-start transition-colors',
                bgCls,
                borderCls,
                !isThisMonth ? 'opacity-25' : '',
                isClickable ? 'cursor-pointer hover:brightness-95' : 'cursor-default',
              ].join(' ')}
            >
              <span className={`text-xs font-medium ${
                isToday ? 'text-blue-600' :
                !isThisMonth ? 'text-gray-300' :
                isSunday ? 'text-gray-300' :
                'text-gray-700'
              }`}>
                {date.getUTCDate()}
              </span>

              {isThisMonth && !isSunday && (
                <span className={`text-[9px] mt-auto leading-tight text-center ${
                  status.state === 'incomplete' ? 'text-red-500 font-semibold' :
                  status.state === 'none' && !dayPlan ? 'text-gray-300' :
                  'text-transparent'
                }`}>
                  {status.state === 'incomplete'
                    ? `${status.missing} Sch.`
                    : status.state === 'none' && !dayPlan
                    ? 'kein'
                    : '✓'}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 mt-3 pt-3 border-t border-gray-100">
        <div className="flex items-center gap-1.5">
          <div className="w-3 h-3 rounded bg-white border border-gray-200" />
          <span className="text-[10px] text-gray-400">vollständig</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-3 h-3 rounded bg-red-50 border border-red-200" />
          <span className="text-[10px] text-gray-400">fehlende Schichten</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-3 h-3 rounded bg-white border border-gray-100" />
          <span className="text-[10px] text-gray-400">kein Plan</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-3 h-3 rounded ring-2 ring-blue-400 bg-white" />
          <span className="text-[10px] text-gray-400">heute</span>
        </div>
      </div>
    </div>
  );
}

// ── Hauptkomponente ───────────────────────────────────────────────────────────

function formatDateShortDE(iso: string): string {
  const d = new Date(iso + 'T00:00:00');
  return `${d.getDate().toString().padStart(2,'0')}.${(d.getMonth()+1).toString().padStart(2,'0')}.${d.getFullYear()}`;
}

export default function AdminDashboard() {
  const router = useRouter();
  const { markSectionRead, refresh: refreshBadges } = useNotifications();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [pendingSwaps, setPendingSwaps] = useState<any[]>([]);
  const [plan089Swaps, setPlan089Swaps] = useState<any[]>([]);
  const [p089AdminNotes, setP089AdminNotes] = useState<Record<string, string>>({});
  const [pendingVacations, setPendingVacations] = useState<any[]>([]);
  const [vacationAdminNotes, setVacationAdminNotes] = useState<Record<string, string>>({});

  const todayStr = toISO(new Date((() => { const d = new Date(); d.setUTCHours(0,0,0,0); return d; })()));

  useEffect(() => {
    async function load() {
      try {
        const [dashData, swaps, p089Swaps, vacations] = await Promise.all([
          api.schedules.dashboard(),
          api.swaps.list(),
          api.plan089Swaps.list(),
          api.vacations.list('PENDING_APPROVAL'),
        ]);
        setStats(dashData);
        setPendingSwaps(swaps.filter((s: any) => s.status === 'PENDING'));
        setPlan089Swaps(
          (p089Swaps as any[]).filter(s => s.status === 'PENDING' || s.status === 'ACCEPTED')
        );
        setPendingVacations(vacations);
      } catch (err) {
        console.error(err);
      } finally {
        setIsLoading(false);
      }
    }
    load();
    markSectionRead('dashboard');
  }, [markSectionRead]);

  async function approveSwap(id: string) {
    try {
      await api.swaps.approve(id);
      setPendingSwaps(prev => prev.filter(s => s.id !== id));
    } catch (err: any) { alert(err.message); }
  }

  async function rejectSwap(id: string) {
    try {
      await api.swaps.reject(id);
      setPendingSwaps(prev => prev.filter(s => s.id !== id));
    } catch (err: any) { alert(err.message); }
  }

  async function approveP089Swap(id: string) {
    try {
      const adminNote = p089AdminNotes[id]?.trim() || undefined;
      await api.plan089Swaps.approve(id, { adminNote });
      setPlan089Swaps(prev => prev.filter(s => s.id !== id));
    } catch (err: any) { alert(err.message); }
  }

  async function rejectP089Swap(id: string) {
    try {
      const adminNote = p089AdminNotes[id]?.trim() || undefined;
      await api.plan089Swaps.reject(id, adminNote);
      setPlan089Swaps(prev => prev.filter(s => s.id !== id));
    } catch (err: any) { alert(err.message); }
  }

  async function approveVacation(id: string) {
    try {
      const adminNote = vacationAdminNotes[id]?.trim() || undefined;
      await api.vacations.approve(id, adminNote);
      setPendingVacations(prev => prev.filter(v => v.id !== id));
      refreshBadges();
    } catch (err: any) { alert(err.message); }
  }

  async function rejectVacation(id: string) {
    try {
      const adminNote = vacationAdminNotes[id]?.trim() || undefined;
      await api.vacations.reject(id, adminNote);
      setPendingVacations(prev => prev.filter(v => v.id !== id));
      refreshBadges();
    } catch (err: any) { alert(err.message); }
  }

  if (isLoading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <LoadingSpinner size="lg" text="Dashboard laden..." />
      </div>
    );
  }

  const nextPlanWeek = toISO(nextMonday());
  const totalSwaps = pendingSwaps.length + plan089Swaps.length;

  // Scroll to anchor section
  function scrollTo(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Dashboard</h1>
          <p className="text-sm text-white/60 mt-0.5">Übersicht & Schnellaktionen</p>
        </div>
        <button
          onClick={() => router.push(`/admin/plan-089?weekStart=${nextPlanWeek}`)}
          className="flex items-center gap-2 px-4 py-2.5 bg-[#e62233] text-white rounded-xl font-semibold text-sm shadow-[0_0_12px_rgba(230,34,51,0.5)] hover:shadow-[0_0_20px_rgba(230,34,51,0.7)] transition-shadow"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Plan erstellen
        </button>
      </div>

      {/* ── AKTIONS-KACHELN (oben) ── */}
      <div className="grid grid-cols-2 gap-4 mb-6">
        {/* Tauschanfragen */}
        <button
          onClick={() => router.push('/admin/requests')}
          className="relative text-left bg-white rounded-2xl p-5 border border-gray-100 shadow-sm hover:shadow-md hover:border-orange-200 transition-all active:scale-[0.98]"
        >
          {totalSwaps > 0 && (
            <span
              className="absolute top-3 right-3 min-w-[22px] h-[22px] flex items-center justify-center rounded-full text-[10px] font-bold text-white px-1"
              style={{ background: '#e62233', boxShadow: '0 0 8px rgba(230,34,51,0.7)' }}
            >
              {totalSwaps > 99 ? '99+' : totalSwaps}
            </span>
          )}
          <svg className="w-5 h-5 text-gray-400 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
          </svg>
          <p className="text-2xl font-bold text-gray-900">{totalSwaps}</p>
          <p className="text-sm font-medium text-gray-700 mt-0.5">Tauschanfragen</p>
          {totalSwaps > 0
            ? <p className="text-xs text-orange-500 font-semibold mt-0.5">offen · Aktion erforderlich</p>
            : <p className="text-xs text-gray-400 mt-0.5">keine offenen</p>
          }
        </button>

        {/* Urlaubsanträge */}
        <button
          onClick={() => router.push('/admin/requests?tab=vacations')}
          className="relative text-left bg-white rounded-2xl p-5 border border-gray-100 shadow-sm hover:shadow-md hover:border-blue-200 transition-all active:scale-[0.98]"
        >
          {pendingVacations.length > 0 && (
            <span
              className="absolute top-3 right-3 min-w-[22px] h-[22px] flex items-center justify-center rounded-full text-[10px] font-bold text-white px-1"
              style={{ background: '#e62233', boxShadow: '0 0 8px rgba(230,34,51,0.7)' }}
            >
              {pendingVacations.length > 99 ? '99+' : pendingVacations.length}
            </span>
          )}
          <svg className="w-5 h-5 text-gray-400 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
          <p className="text-2xl font-bold text-gray-900">{pendingVacations.length}</p>
          <p className="text-sm font-medium text-gray-700 mt-0.5">Urlaubsanträge</p>
          {pendingVacations.length > 0
            ? <p className="text-xs text-blue-500 font-semibold mt-0.5">ausstehend · Genehmigung nötig</p>
            : <p className="text-xs text-gray-400 mt-0.5">keine ausstehenden</p>
          }
        </button>
      </div>

      {/* ── OFFENE TAUSCHANFRAGEN ── */}
      <div id="section-swaps">
        {pendingSwaps.length > 0 && (
          <div className="bg-white rounded-2xl border border-yellow-200 shadow-sm p-5 mb-6">
            <h2 className="font-semibold text-gray-900 mb-4">
              Offene Tauschanfragen ({pendingSwaps.length})
            </h2>
            <div className="space-y-3">
              {pendingSwaps.map(swap => (
                <div key={swap.id} className="flex items-center gap-3 p-3 bg-yellow-50 rounded-xl">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900">{swap.fromUser.name}</p>
                    <p className="text-xs text-gray-500 truncate">
                      {swap.assignment.shift.name} ·{' '}
                      {new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit' }).format(new Date(swap.assignment.shift.date))}
                    </p>
                    {swap.reason && <p className="text-xs text-gray-400 italic mt-0.5">"{swap.reason}"</p>}
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => rejectSwap(swap.id)} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-red-100 text-red-700 hover:bg-red-200 transition-colors">Ablehnen</button>
                    <button onClick={() => approveSwap(swap.id)} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-green-100 text-green-700 hover:bg-green-200 transition-colors">Genehmigen</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {plan089Swaps.length > 0 && (
          <div className="bg-white rounded-2xl border border-orange-200 shadow-sm p-5 mb-6">
            <h2 className="font-semibold text-gray-900 mb-4">Bar-Plan Tauschanfragen ({plan089Swaps.length})</h2>
            <div className="space-y-3">
              {plan089Swaps.map(swap => {
                const isAccepted = swap.status === 'ACCEPTED';
                const modeLabel = swap.mode === 'SWAP' ? 'Tausch' : 'Abgabe';
                const weekDate = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit' }).format(new Date(swap.plan.weekStart));
                const dayLabel = DAY_LABELS[swap.dayIndex] ?? swap.dayIndex;
                const posLabel = rowLabel(swap.rowKey);
                return (
                  <div key={swap.id} className="p-3 bg-orange-50 rounded-xl">
                    <div className="flex items-start gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-gray-900">{swap.fromUser.name}</span>
                          <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${swap.mode === 'SWAP' ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-600'}`}>{modeLabel}</span>
                          <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${isAccepted ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>{isAccepted ? 'Angenommen' : 'Offen'}</span>
                        </div>
                        <p className="text-xs text-gray-600 mt-0.5">{posLabel} · {dayLabel}, KW ab {weekDate}</p>
                        {swap.toUser
                          ? <p className="text-xs text-gray-500 mt-0.5">→ <span className="font-medium">{swap.toUser.name}</span></p>
                          : <p className="text-xs text-gray-400 italic mt-0.5">{swap.mode === 'SWAP' ? 'Warte auf Annahme durch Kollegen' : 'Kein Empfänger gewählt'}</p>
                        }
                        {swap.reason && <p className="text-xs text-gray-400 italic mt-0.5">"{swap.reason}"</p>}
                        <input
                          type="text"
                          placeholder="Admin-Notiz (optional)"
                          value={p089AdminNotes[swap.id] ?? ''}
                          onChange={e => setP089AdminNotes(prev => ({ ...prev, [swap.id]: e.target.value }))}
                          className="mt-2 w-full text-xs border border-gray-200 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-orange-300 bg-white"
                        />
                      </div>
                      <div className="flex flex-col gap-1.5 shrink-0">
                        <button
                          disabled={!isAccepted}
                          onClick={() => approveP089Swap(swap.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${isAccepted ? 'bg-green-100 text-green-700 hover:bg-green-200' : 'bg-gray-100 text-gray-400 cursor-not-allowed'}`}
                          title={!isAccepted ? 'Warte auf Annahme durch den Kollegen' : undefined}
                        >
                          Genehmigen
                        </button>
                        <button onClick={() => rejectP089Swap(swap.id)} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-red-100 text-red-700 hover:bg-red-200 transition-colors">Ablehnen</button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* ── OFFENE URLAUBSANTRÄGE ── */}
      <div id="section-vacations">
        {pendingVacations.length > 0 && (
          <div className="bg-white rounded-2xl border border-blue-200 shadow-sm p-5 mb-6">
            <h2 className="font-semibold text-gray-900 mb-4">Offene Urlaubsanträge ({pendingVacations.length})</h2>
            <div className="space-y-3">
              {pendingVacations.map(req => {
                const userName = req.user?.firstName && req.user?.lastName
                  ? `${req.user.firstName} ${req.user.lastName}`
                  : req.user?.name ?? '—';
                return (
                  <div key={req.id} className="p-3 bg-blue-50 rounded-xl">
                    <div className="flex items-start gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-gray-900">{userName}</p>
                        <p className="text-xs text-gray-600 mt-0.5">
                          {formatDateShortDE(req.startDate.split('T')[0])} – {formatDateShortDE(req.endDate.split('T')[0])}
                        </p>
                        <p className="text-xs text-gray-400 mt-0.5">Beantragt am {formatDateShortDE(req.createdAt.split('T')[0])}</p>
                        {req.note && <p className="text-xs text-gray-400 italic mt-0.5">"{req.note}"</p>}
                        <input
                          type="text"
                          placeholder="Admin-Notiz (optional)"
                          value={vacationAdminNotes[req.id] ?? ''}
                          onChange={e => setVacationAdminNotes(prev => ({ ...prev, [req.id]: e.target.value }))}
                          className="mt-2 w-full text-xs border border-gray-200 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-300 bg-white"
                        />
                      </div>
                      <div className="flex flex-col gap-1.5 shrink-0">
                        <button onClick={() => approveVacation(req.id)} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-green-100 text-green-700 hover:bg-green-200 transition-colors">Genehmigen</button>
                        <button onClick={() => rejectVacation(req.id)} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-red-100 text-red-700 hover:bg-red-200 transition-colors">Ablehnen</button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* ── MONATSKALENDER ── */}
      <PlanCalendar todayStr={todayStr} />

      {/* ── STATISTIK-KACHELN (unten) ── */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
        <button
          onClick={() => router.push('/admin/employees')}
          className="relative text-left bg-white rounded-2xl p-5 border border-gray-100 shadow-sm hover:shadow-md hover:border-gray-200 transition-all active:scale-[0.98]"
        >
          <svg className="w-5 h-5 text-gray-400 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          <p className="text-2xl font-bold text-gray-900">{stats?.totalEmployees ?? 0}</p>
          <p className="text-sm font-medium text-gray-700 mt-0.5">Mitarbeiter</p>
          <p className="text-xs text-gray-400 mt-0.5">aktiv</p>
        </button>

        <button
          onClick={() => router.push('/admin/plan-089')}
          className="relative text-left bg-white rounded-2xl p-5 border border-gray-100 shadow-sm hover:shadow-md hover:border-gray-200 transition-all active:scale-[0.98]"
        >
          <svg className="w-5 h-5 text-gray-400 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <p className="text-2xl font-bold text-gray-900">{stats?.publishedSchedules ?? 0}</p>
          <p className="text-sm font-medium text-gray-700 mt-0.5">Veröff. Pläne</p>
        </button>
      </div>

      {/* ── FAIRNESS-ÜBERSICHT (ganz unten) ── */}
      {stats?.fairnessStats && stats.fairnessStats.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
          <h2 className="font-semibold text-gray-900 mb-4">Fairness-Übersicht</h2>
          <div className="space-y-2">
            {stats.fairnessStats.slice(0, 8).map(fs => {
              const max = stats.fairnessStats[0]?.totalShifts || 1;
              const pct = (fs.totalShifts / max) * 100;
              return (
                <div key={fs.id} className="flex items-center gap-3">
                  <div className="w-24 text-xs text-gray-600 truncate">{fs.user.name}</div>
                  <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${pct > 80 ? 'bg-indigo-500' : pct > 50 ? 'bg-blue-400' : 'bg-blue-300'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="text-xs text-gray-500 w-12 text-right">{fs.totalShifts} Sch.</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
