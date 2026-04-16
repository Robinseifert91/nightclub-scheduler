'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { PLAN_ROWS, BAR_GROUPS } from '@/lib/plan089Config';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import MonthCalendar from '@/components/MonthCalendar';

interface Assignment {
  planId: string;
  weekStart: string;
  dayIndex: number;
  rowKey: string;
  barGroup: string;
  colleagues: Array<{ userId: string; firstName: string; lastName: string; rowKey: string }>;
}

interface MonthlyAssignment extends Assignment {
  date: string;
}

const DAY_LABELS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const DAY_FULL = ['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag'];
const MONTHS_DE = ['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];

function getStartTime(rowKey: string, dayIndex: number): string {
  const row = PLAN_ROWS.find(r => r.type === 'row' && r.key === rowKey);
  if (!row || row.type !== 'row') return '—';
  return row.startTimes[dayIndex] ?? '—';
}

function getBarLabel(barGroup: string): string {
  return BAR_GROUPS.find(b => b.key === barGroup)?.label ?? barGroup;
}

function getBarGroupFromRowKey(rowKey: string): string {
  if (rowKey.startsWith('M1') || rowKey.startsWith('M2')) return 'MBAR';
  if (rowKey.startsWith('BAR5')) return 'BAR5';
  if (rowKey.startsWith('BAR4')) return 'BAR4';
  if (rowKey.startsWith('DJ')) return 'DJ';
  if (rowKey.startsWith('BAR1')) return 'BAR1';
  if (rowKey === 'BAUCH') return 'BAUCH';
  if (rowKey.startsWith('GARTEN')) return 'GARTEN';
  if (rowKey === 'SCHNAPS') return 'SCHNAPS';
  if (rowKey.startsWith('SRV')) return 'SRV';
  if (rowKey.startsWith('BL')) return 'BL';
  return '';
}

function getMondayOfCurrentWeek(): Date {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dow = today.getDay();
  const diff = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(today);
  monday.setDate(today.getDate() + diff);
  return monday;
}

function getAssignmentDate(a: Assignment): Date {
  const d = new Date(a.weekStart + 'T12:00:00');
  d.setDate(d.getDate() + a.dayIndex);
  return d;
}

function formatShortDate(date: Date): string {
  return date.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
}

export default function DashboardPage() {
  const { user } = useAuth();
  const router = useRouter();

  const [allAssignments, setAllAssignments] = useState<Assignment[]>([]);
  const [monthlyAssignments, setMonthlyAssignments] = useState<MonthlyAssignment[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [calYear, setCalYear] = useState(today.getFullYear());
  const [calMonth, setCalMonth] = useState(today.getMonth() + 1);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      api.plan089.userUpcoming(user.id),
      api.plan089.userMonthly(user.id, `${calYear}-${String(calMonth).padStart(2, '0')}`),
    ])
      .then(([upcoming, monthly]) => {
        setAllAssignments(upcoming as Assignment[]);
        setMonthlyAssignments(monthly as MonthlyAssignment[]);
      })
      .catch(() => {})
      .finally(() => setIsLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // Reload monthly when month changes
  useEffect(() => {
    if (!user || isLoading) return;
    const m = `${calYear}-${String(calMonth).padStart(2, '0')}`;
    api.plan089.userMonthly(user.id, m).then(data => setMonthlyAssignments(data as MonthlyAssignment[])).catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calYear, calMonth]);

  const thisMonday = getMondayOfCurrentWeek();
  const thisSaturday = new Date(thisMonday);
  thisSaturday.setDate(thisMonday.getDate() + 5);
  const nextMonday = new Date(thisMonday);
  nextMonday.setDate(thisMonday.getDate() + 7);

  const currentWeek = allAssignments
    .filter(a => { const d = getAssignmentDate(a); return d >= thisMonday && d <= thisSaturday; })
    .sort((a, b) => a.dayIndex - b.dayIndex);

  const upcoming = allAssignments
    .filter(a => getAssignmentDate(a) >= nextMonday)
    .sort((a, b) => getAssignmentDate(a).getTime() - getAssignmentDate(b).getTime());

  const past = allAssignments
    .filter(a => getAssignmentDate(a) < thisMonday)
    .sort((a, b) => getAssignmentDate(b).getTime() - getAssignmentDate(a).getTime())
    .slice(0, 5);

  // Monthly calendar data
  const assignmentDatesInMonth = monthlyAssignments.map(a => a.date);

  // Selected day detail
  const selectedDayAssignments = selectedDate
    ? monthlyAssignments.filter(a => a.date === selectedDate)
    : [];

  function getColleagueAtSameBar(a: Assignment): string | null {
    const same = a.colleagues.filter(c => getBarGroupFromRowKey(c.rowKey) === a.barGroup);
    return same.length === 0 ? null : same.map(c => c.firstName).join(', ');
  }

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <LoadingSpinner size="lg" text="Lade Dashboard..." />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-6">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Dashboard</h1>
        <p className="text-sm text-white/60 mt-0.5">Hallo, {user?.firstName}! 👋</p>
      </div>

      {/* ── Monatskalender ── */}
      <section className="mb-8">
        <div className="bg-white/5 border border-white/10 rounded-2xl p-5">
          <MonthCalendar
            assignmentDates={assignmentDatesInMonth}
            onDayClick={(date) => setSelectedDate(prev => prev === date ? null : date)}
            selectedDate={selectedDate}
            year={calYear}
            month={calMonth}
            onMonthChange={(y, m) => { setCalYear(y); setCalMonth(m); setSelectedDate(null); }}
          />

          {/* Day detail */}
          {selectedDate && (
            <div className="mt-4 pt-4 border-t border-white/10">
              {(() => {
                const d = new Date(selectedDate + 'T00:00:00');
                const dow = d.getDay();
                const dayName = DAY_FULL[dow === 0 ? 6 : dow - 1];
                const dateFormatted = `${d.getDate()}. ${MONTHS_DE[d.getMonth()]} ${d.getFullYear()}`;
                return (
                  <p className="text-sm font-semibold text-white mb-3">
                    {dayName}, {dateFormatted}
                  </p>
                );
              })()}

              {selectedDayAssignments.length === 0 ? (
                <p className="text-sm text-white/40">Keine Schicht an diesem Tag geplant.</p>
              ) : (
                <div className="space-y-2">
                  {selectedDayAssignments.map(a => {
                    const colleague = getColleagueAtSameBar(a);
                    return (
                      <div key={`${a.planId}-${a.rowKey}`} className="bg-white/10 rounded-xl p-3 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-white">{getBarLabel(a.barGroup)}</p>
                          <p className="text-xs text-white/60 mt-0.5">
                            ab {getStartTime(a.rowKey, a.dayIndex)}
                            {colleague && <> · mit {colleague}</>}
                          </p>
                        </div>
                        <button
                          onClick={() =>
                            router.push(`/swap?planId=${a.planId}&rowKey=${encodeURIComponent(a.rowKey)}&dayIndex=${a.dayIndex}`)
                          }
                          className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-xl bg-[#e62233] text-white font-semibold hover:shadow-[0_0_10px_rgba(230,34,51,0.5)] transition-all flex-shrink-0"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                          </svg>
                          Tausch
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {allAssignments.length === 0 ? (
        <div className="text-center py-16 bg-white/5 border border-white/10 rounded-2xl">
          <p className="text-white/40 font-medium">Noch keine Einsätze geplant</p>
          <p className="text-sm text-white/25 mt-1">Der Admin plant bald den nächsten Einsatz.</p>
        </div>
      ) : (
        <>
          {/* ── Diese Woche ── */}
          <section className="mb-8">
            <h2 className="text-xs font-semibold text-white/50 uppercase tracking-widest mb-3">Diese Woche</h2>
            {currentWeek.length === 0 ? (
              <div className="bg-white/5 border border-white/10 rounded-2xl px-5 py-6 text-center text-white/30 text-sm">
                Keine Einsätze diese Woche
              </div>
            ) : (
              <div className="space-y-2">
                {currentWeek.map(a => {
                  const date = getAssignmentDate(a);
                  const isToday = date.toDateString() === today.toDateString();
                  const colleague = getColleagueAtSameBar(a);
                  return (
                    <div
                      key={`${a.planId}-${a.rowKey}`}
                      className={`rounded-2xl p-4 flex items-center justify-between gap-3 ${isToday ? 'bg-white border border-[#e62233]/30' : 'bg-white'}`}
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-xl flex flex-col items-center justify-center flex-shrink-0 ${isToday ? 'bg-[#e62233] text-white' : 'bg-gray-100 text-gray-700'}`}>
                          <span className="text-[10px] font-bold uppercase">{DAY_LABELS[a.dayIndex]}</span>
                          <span className="text-xs font-semibold">{formatShortDate(date)}</span>
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900 text-sm">{getBarLabel(a.barGroup)}</p>
                          <p className="text-xs text-gray-500">
                            ab {getStartTime(a.rowKey, a.dayIndex)}
                            {colleague && <span className="text-gray-400"> · {colleague}</span>}
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={() =>
                          router.push(`/swap?planId=${a.planId}&rowKey=${encodeURIComponent(a.rowKey)}&dayIndex=${a.dayIndex}`)
                        }
                        className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-xl bg-gray-100 text-gray-700 font-semibold hover:bg-gray-200 transition-colors flex-shrink-0"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                        </svg>
                        Tausch
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* ── Nächste Einsätze ── */}
          {upcoming.length > 0 && (
            <section className="mb-8">
              <h2 className="text-xs font-semibold text-white/50 uppercase tracking-widest mb-3">Nächste Einsätze</h2>
              <div className="space-y-2">
                {upcoming.map(a => {
                  const date = getAssignmentDate(a);
                  const colleague = getColleagueAtSameBar(a);
                  return (
                    <div key={`${a.planId}-${a.rowKey}`} className="rounded-2xl p-4 flex items-center justify-between gap-3 bg-white">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl flex flex-col items-center justify-center flex-shrink-0 bg-gray-100 text-gray-700">
                          <span className="text-[10px] font-bold uppercase">{DAY_LABELS[a.dayIndex]}</span>
                          <span className="text-xs font-semibold">{formatShortDate(date)}</span>
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900 text-sm">{getBarLabel(a.barGroup)}</p>
                          <p className="text-xs text-gray-500">
                            ab {getStartTime(a.rowKey, a.dayIndex)}
                            {colleague && <span className="text-gray-400"> · {colleague}</span>}
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={() =>
                          router.push(`/swap?planId=${a.planId}&rowKey=${encodeURIComponent(a.rowKey)}&dayIndex=${a.dayIndex}`)
                        }
                        className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-xl bg-gray-100 text-gray-700 font-semibold hover:bg-gray-200 transition-colors flex-shrink-0"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                        </svg>
                        Tausch
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* ── Vergangene Einsätze ── */}
          {past.length > 0 && (
            <section>
              <h2 className="text-xs font-semibold text-white/25 uppercase tracking-widest mb-3">Vergangene Einsätze</h2>
              <div className="space-y-2">
                {past.map(a => {
                  const date = getAssignmentDate(a);
                  const colleague = getColleagueAtSameBar(a);
                  return (
                    <div key={`${a.planId}-${a.rowKey}`} className="rounded-2xl p-4 flex items-center gap-3 bg-white/5 border border-white/10 opacity-50">
                      <div className="w-10 h-10 rounded-xl flex flex-col items-center justify-center flex-shrink-0 bg-white/10 text-white/50">
                        <span className="text-[10px] font-bold uppercase">{DAY_LABELS[a.dayIndex]}</span>
                        <span className="text-xs font-semibold">{formatShortDate(date)}</span>
                      </div>
                      <div>
                        <p className="font-semibold text-white/60 text-sm">{getBarLabel(a.barGroup)}</p>
                        <p className="text-xs text-white/30">
                          {getStartTime(a.rowKey, a.dayIndex)}
                          {colleague && ` · ${colleague}`}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
