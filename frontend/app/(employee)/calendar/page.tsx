'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { PLAN_ROWS, BAR_GROUPS } from '@/lib/plan089Config';
import LoadingSpinner from '@/components/ui/LoadingSpinner';

interface UpcomingAssignment {
  planId: string;
  weekStart: string;
  dayIndex: number;
  rowKey: string;
  barGroup: string;
  colleagues: Array<{ userId: string; firstName: string; lastName: string; rowKey: string }>;
}

const DAY_LABELS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

function getAssignmentDate(a: UpcomingAssignment): Date {
  const d = new Date(a.weekStart + 'T12:00:00');
  d.setDate(d.getDate() + a.dayIndex);
  return d;
}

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

function formatShortDate(date: Date): string {
  return date.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
}

function TableHead({ dark = false, showAction = false }: { dark?: boolean; showAction?: boolean }) {
  const cls = dark
    ? 'text-left px-4 py-2.5 text-xs font-medium text-white/25 uppercase tracking-wide'
    : 'text-left px-4 py-2.5 text-xs font-medium text-gray-400 uppercase tracking-wide';
  return (
    <thead>
      <tr className={dark ? 'border-b border-white/10' : 'bg-gray-50 border-b border-gray-100'}>
        <th className={cls}>Tag</th>
        <th className={cls}>Datum</th>
        <th className={cls}>Bar</th>
        <th className={cls}>Beginn</th>
        <th className={cls}>Kollege</th>
        {showAction && <th className={cls} />}
      </tr>
    </thead>
  );
}

export default function CalendarPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [assignments, setAssignments] = useState<UpcomingAssignment[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    api.plan089.userUpcoming(user.id)
      .then((data: any) => setAssignments(data as UpcomingAssignment[]))
      .catch(() => {})
      .finally(() => setIsLoading(false));
  }, [user]);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const thisMonday = getMondayOfCurrentWeek();
  const thisSaturday = new Date(thisMonday);
  thisSaturday.setDate(thisMonday.getDate() + 5);
  const nextMonday = new Date(thisMonday);
  nextMonday.setDate(thisMonday.getDate() + 7);

  const currentWeek = assignments
    .filter(a => { const d = getAssignmentDate(a); return d >= thisMonday && d <= thisSaturday; })
    .sort((a, b) => a.dayIndex - b.dayIndex);

  const upcoming = assignments
    .filter(a => getAssignmentDate(a) >= nextMonday)
    .sort((a, b) => getAssignmentDate(a).getTime() - getAssignmentDate(b).getTime());

  const past = assignments
    .filter(a => getAssignmentDate(a) < thisMonday)
    .sort((a, b) => getAssignmentDate(b).getTime() - getAssignmentDate(a).getTime())
    .slice(0, 5);

  function getColleagueAtSameBar(a: UpcomingAssignment): string | null {
    const same = a.colleagues.filter(c => getBarGroupFromRowKey(c.rowKey) === a.barGroup);
    if (same.length === 0) return null;
    return same.map(c => c.firstName).join(', ');
  }

  function AssignmentRow({
    a,
    dimmed = false,
    onSwap,
  }: {
    a: UpcomingAssignment;
    dimmed?: boolean;
    onSwap?: () => void;
  }) {
    const date = getAssignmentDate(a);
    const isToday = date.toDateString() === today.toDateString();
    const colleague = getColleagueAtSameBar(a);

    return (
      <tr className={[
        'border-b border-gray-50 last:border-0',
        isToday ? 'bg-red-50' : '',
        dimmed ? 'opacity-40' : '',
      ].join(' ')}>
        <td className="px-4 py-3">
          <span className="font-semibold text-gray-900">{DAY_LABELS[a.dayIndex]}</span>
          {isToday && (
            <span className="ml-1.5 text-[10px] bg-[#e62233] text-white px-1.5 py-0.5 rounded-full font-medium">
              Heute
            </span>
          )}
        </td>
        <td className="px-4 py-3 text-gray-600 tabular-nums">{formatShortDate(date)}</td>
        <td className="px-4 py-3 font-medium text-gray-900">{getBarLabel(a.barGroup)}</td>
        <td className="px-4 py-3 font-mono text-gray-700">{getStartTime(a.rowKey, a.dayIndex)}</td>
        <td className="px-4 py-3 text-gray-500">{colleague ?? <span className="text-gray-300">—</span>}</td>
        {onSwap !== undefined && (
          <td className="px-3 py-2 text-right">
            <button
              onClick={onSwap}
              className="text-[11px] px-2.5 py-1 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 transition-colors whitespace-nowrap"
            >
              Tausch
            </button>
          </td>
        )}
      </tr>
    );
  }

  function DimmedRow({ a }: { a: UpcomingAssignment }) {
    const date = getAssignmentDate(a);
    const colleague = getColleagueAtSameBar(a);
    return (
      <tr className="border-b border-white/10 last:border-0">
        <td className="px-4 py-3 text-white/30">{DAY_LABELS[a.dayIndex]}</td>
        <td className="px-4 py-3 text-white/30 tabular-nums">{formatShortDate(date)}</td>
        <td className="px-4 py-3 text-white/30">{getBarLabel(a.barGroup)}</td>
        <td className="px-4 py-3 font-mono text-white/30">{getStartTime(a.rowKey, a.dayIndex)}</td>
        <td className="px-4 py-3 text-white/25">{colleague ?? '—'}</td>
      </tr>
    );
  }

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <LoadingSpinner size="lg" text="Lade Einsätze..." />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Meine Schichten</h1>
        <p className="text-sm text-white/60 mt-0.5">Hallo, {user?.firstName}!</p>
      </div>

      {assignments.length === 0 ? (
        <div className="text-center py-16 bg-white/5 border border-white/10 rounded-2xl">
          <p className="text-white/40 font-medium">Noch keine Einsätze geplant</p>
          <p className="text-sm text-white/25 mt-1">Der Admin plant bald den nächsten Einsatz.</p>
        </div>
      ) : (
        <>
          {/* ── Diese Woche ── */}
          <section className="mb-8">
            <h2 className="text-xs font-semibold text-white/50 uppercase tracking-widest mb-3">
              Diese Woche
            </h2>
            {currentWeek.length === 0 ? (
              <div className="bg-white/5 border border-white/10 rounded-2xl px-5 py-6 text-center text-white/30 text-sm">
                Keine Einsätze diese Woche
              </div>
            ) : (
              <div className="bg-white rounded-2xl overflow-hidden shadow-sm">
                <table className="w-full text-sm">
                  <TableHead showAction />
                  <tbody>
                    {currentWeek.map(a => (
                      <AssignmentRow
                        key={`${a.planId}-${a.rowKey}`}
                        a={a}
                        onSwap={() => router.push(`/swap?planId=${a.planId}&rowKey=${encodeURIComponent(a.rowKey)}&dayIndex=${a.dayIndex}`)}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* ── Nächste Einsätze ── */}
          {upcoming.length > 0 && (
            <section className="mb-8">
              <h2 className="text-xs font-semibold text-white/50 uppercase tracking-widest mb-3">
                Nächste Einsätze
              </h2>
              <div className="bg-white rounded-2xl overflow-hidden shadow-sm">
                <table className="w-full text-sm">
                  <TableHead showAction />
                  <tbody>
                    {upcoming.map(a => (
                      <AssignmentRow
                        key={`${a.planId}-${a.rowKey}`}
                        a={a}
                        onSwap={() => router.push(`/swap?planId=${a.planId}&rowKey=${encodeURIComponent(a.rowKey)}&dayIndex=${a.dayIndex}`)}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* ── Vergangene Einsätze ── */}
          {past.length > 0 && (
            <section>
              <h2 className="text-xs font-semibold text-white/25 uppercase tracking-widest mb-3">
                Vergangene Einsätze
              </h2>
              <div className="bg-white/5 border border-white/10 rounded-2xl overflow-hidden">
                <table className="w-full text-sm">
                  <TableHead dark />
                  <tbody>
                    {past.map(a => (
                      <DimmedRow key={`${a.planId}-${a.rowKey}`} a={a} />
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
