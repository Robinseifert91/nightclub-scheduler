'use client';

import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { useNotifications } from '@/context/NotificationContext';
import { PLAN_ROWS, DAY_LABELS } from '@/lib/plan089Config';
import LoadingSpinner from '@/components/ui/LoadingSpinner';

function rowLabel(rowKey: string): string {
  const row = PLAN_ROWS.find(r => r.type === 'row' && r.key === rowKey);
  return row?.type === 'row' ? row.label : rowKey;
}

function formatDateDE(iso: string): string {
  const d = new Date(iso + 'T00:00:00');
  return `${d.getDate().toString().padStart(2, '0')}.${(d.getMonth() + 1).toString().padStart(2, '0')}.${d.getFullYear()}`;
}

// ── Tab types ─────────────────────────────────────────────────────────────────
type Tab = 'swaps' | 'vacations';

export default function RequestsPage() {
  const { markSectionRead, refresh: refreshBadges } = useNotifications();
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<Tab>((searchParams.get('tab') as Tab) ?? 'swaps');
  const [loading, setLoading] = useState(true);

  // Swap state
  const [pendingSwaps, setPendingSwaps] = useState<any[]>([]);
  const [plan089Swaps, setPlan089Swaps] = useState<any[]>([]);
  const [p089Notes, setP089Notes] = useState<Record<string, string>>({});
  const [swapNotes, setSwapNotes] = useState<Record<string, string>>({});
  const [giveawayTargets, setGiveawayTargets] = useState<Record<string, string>>({});
  const [employees, setEmployees] = useState<any[]>([]);

  // Vacation state
  const [pendingVacations, setPendingVacations] = useState<any[]>([]);
  const [vacationNotes, setVacationNotes] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [swaps, p089, vacations, emps] = await Promise.all([
        api.swaps.list(),
        api.plan089Swaps.list(),
        api.vacations.list('PENDING_APPROVAL'),
        api.users.list(),
      ]);
      setPendingSwaps((swaps as any[]).filter(s => s.status === 'PENDING'));
      setPlan089Swaps((p089 as any[]).filter(s => s.status === 'PENDING' || s.status === 'ACCEPTED'));
      setPendingVacations(vacations);
      setEmployees((emps as any[]).filter(e => e.status === 'Aktiv' && e.role === 'EMPLOYEE'));
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    markSectionRead('swap');
    markSectionRead('dashboard');
  }, [load, markSectionRead]);

  // ── Swap actions ─────────────────────────────────────────────────────────────
  async function approveP089Swap(id: string, toUserId?: string) {
    try {
      await api.plan089Swaps.approve(id, {
        adminNote: p089Notes[id]?.trim() || undefined,
        toUserId: toUserId || undefined,
      });
      await load();
      refreshBadges();
    } catch (e: any) { alert(e.message); }
  }

  async function rejectP089Swap(id: string) {
    try {
      await api.plan089Swaps.reject(id, p089Notes[id]?.trim() || undefined);
      await load();
      refreshBadges();
    } catch (e: any) { alert(e.message); }
  }

  async function rejectSwap(id: string) {
    try {
      await api.swaps.reject(id, swapNotes[id]?.trim() || undefined);
      await load();
      refreshBadges();
    } catch (e: any) { alert(e.message); }
  }

  // ── Vacation actions ──────────────────────────────────────────────────────────
  async function approveVacation(id: string) {
    try {
      await api.vacations.approve(id, vacationNotes[id]?.trim() || undefined);
      await load();
      refreshBadges();
    } catch (e: any) { alert(e.message); }
  }

  async function rejectVacation(id: string) {
    try {
      await api.vacations.reject(id, vacationNotes[id]?.trim() || undefined);
      await load();
      refreshBadges();
    } catch (e: any) { alert(e.message); }
  }

  const totalSwaps = pendingSwaps.length + plan089Swaps.length;

  return (
    <div className="max-w-3xl mx-auto px-4 py-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Anfragen</h1>
        <p className="text-sm text-white/60 mt-0.5">Tausch- und Urlaubsanfragen bearbeiten</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-6">
        <button
          onClick={() => setTab('swaps')}
          className={`relative flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
            tab === 'swaps'
              ? 'bg-[#e62233] text-white shadow-[0_0_12px_rgba(230,34,51,0.5)]'
              : 'bg-white text-gray-700 hover:bg-gray-50'
          }`}
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
          </svg>
          Tauschanfragen
          {totalSwaps > 0 && (
            <span className="ml-1 min-w-[18px] h-[18px] flex items-center justify-center rounded-full text-[9px] font-bold bg-white text-[#e62233] px-0.5">
              {totalSwaps}
            </span>
          )}
        </button>

        <button
          onClick={() => setTab('vacations')}
          className={`relative flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
            tab === 'vacations'
              ? 'bg-[#e62233] text-white shadow-[0_0_12px_rgba(230,34,51,0.5)]'
              : 'bg-white text-gray-700 hover:bg-gray-50'
          }`}
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
          Urlaubsanträge
          {pendingVacations.length > 0 && (
            <span className="ml-1 min-w-[18px] h-[18px] flex items-center justify-center rounded-full text-[9px] font-bold bg-white text-[#e62233] px-0.5">
              {pendingVacations.length}
            </span>
          )}
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <LoadingSpinner size="lg" text="Laden..." />
        </div>
      ) : (
        <>
          {/* ── TAUSCHANFRAGEN TAB ── */}
          {tab === 'swaps' && (
            <div className="space-y-4">
              {totalSwaps === 0 && (
                <div className="bg-white rounded-2xl p-8 text-center">
                  <p className="text-gray-400 font-medium">Keine offenen Tauschanfragen</p>
                </div>
              )}

              {/* Bar-Plan Swaps */}
              {plan089Swaps.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-white/50 uppercase tracking-wider mb-2 px-1">Bar-Plan ({plan089Swaps.length})</p>
                  <div className="space-y-3">
                    {plan089Swaps.map(swap => {
                      const isAccepted = swap.status === 'ACCEPTED';
                      const weekDate = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit' }).format(new Date(swap.plan.weekStart));
                      const dayLabel = DAY_LABELS[swap.dayIndex] ?? swap.dayIndex;
                      const pos = rowLabel(swap.rowKey);
                      return (
                        <div key={swap.id} className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm">
                          {/* Status banner */}
                          <div className={`flex items-center gap-2 mb-3 px-2.5 py-1.5 rounded-lg text-xs font-semibold w-fit ${
                            isAccepted ? 'bg-green-50 text-green-700' : 'bg-yellow-50 text-yellow-700'
                          }`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${isAccepted ? 'bg-green-500' : 'bg-yellow-500 animate-pulse'}`} />
                            {isAccepted ? 'Bereit zur Genehmigung' : swap.mode === 'GIVEAWAY' ? 'Abgabe – Mitarbeiter wählen' : 'Wartet auf Kolleg·in'}
                          </div>

                          <div className="flex items-start gap-3">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap mb-1">
                                <span className="text-sm font-bold text-gray-900">{swap.fromUser?.firstName} {swap.fromUser?.lastName || swap.fromUser?.name}</span>
                                <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
                                  swap.mode === 'SWAP' ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-600'
                                }`}>{swap.mode === 'SWAP' ? '⇄ Tausch' : '➜ Abgabe'}</span>
                              </div>
                              <p className="text-xs text-gray-600">{pos} · {dayLabel}, KW ab {weekDate}</p>
                              {swap.toUser && (
                                <p className="text-xs text-gray-500 mt-0.5">↔ <span className="font-medium">{swap.toUser.firstName} {swap.toUser.lastName || swap.toUser.name}</span></p>
                              )}
                              {swap.reason && <p className="text-xs text-gray-400 italic mt-0.5">"{swap.reason}"</p>}
                              {/* Giveaway: admin selects replacement directly */}
                              {swap.mode === 'GIVEAWAY' && !isAccepted && (
                                <select
                                  value={giveawayTargets[swap.id] ?? ''}
                                  onChange={e => setGiveawayTargets(prev => ({ ...prev, [swap.id]: e.target.value }))}
                                  className="mt-2 w-full text-xs border border-gray-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-gray-300 bg-white"
                                >
                                  <option value="">Mitarbeiter zuweisen…</option>
                                  {employees.map(emp => (
                                    <option key={emp.id} value={emp.id}>
                                      {emp.firstName} {emp.lastName || emp.name}
                                    </option>
                                  ))}
                                </select>
                              )}
                              <input
                                type="text"
                                placeholder="Admin-Notiz (optional)"
                                value={p089Notes[swap.id] ?? ''}
                                onChange={e => setP089Notes(prev => ({ ...prev, [swap.id]: e.target.value }))}
                                className="mt-2 w-full text-xs border border-gray-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-gray-300"
                              />
                            </div>
                            <div className="flex flex-col gap-1.5 shrink-0">
                              {(() => {
                                const canApprove = isAccepted ||
                                  (swap.mode === 'GIVEAWAY' && !!giveawayTargets[swap.id]);
                                return (
                                  <button
                                    disabled={!canApprove}
                                    onClick={() => approveP089Swap(swap.id, giveawayTargets[swap.id])}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                                      canApprove
                                        ? 'bg-green-100 text-green-700 hover:bg-green-200'
                                        : 'bg-gray-100 text-gray-400 cursor-not-allowed'
                                    }`}
                                    title={!canApprove ? (swap.mode === 'SWAP' ? 'Erst wenn Kolleg·in angenommen hat' : 'Mitarbeiter auswählen') : undefined}
                                  >
                                    Genehmigen
                                  </button>
                                );
                              })()}
                              <button
                                onClick={() => rejectP089Swap(swap.id)}
                                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-100 text-red-700 hover:bg-red-200 transition-colors"
                              >
                                Ablehnen
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Reguläre Swaps */}
              {pendingSwaps.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-white/50 uppercase tracking-wider mb-2 px-1">Reguläre Schichten ({pendingSwaps.length})</p>
                  <div className="space-y-3">
                    {pendingSwaps.map(swap => (
                      <div key={swap.id} className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm">
                        <div className="flex items-center gap-2 mb-3 px-2.5 py-1.5 rounded-lg bg-yellow-50 text-yellow-700 text-xs font-semibold w-fit">
                          <span className="w-1.5 h-1.5 rounded-full bg-yellow-500 animate-pulse" />
                          Offen – nur Ablehnen möglich
                        </div>
                        <div className="flex items-start gap-3">
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-bold text-gray-900">{swap.fromUser.name}</p>
                            <p className="text-xs text-gray-600 mt-0.5">
                              {swap.assignment.shift.name} · {new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit' }).format(new Date(swap.assignment.shift.date))}
                            </p>
                            {swap.reason && <p className="text-xs text-gray-400 italic mt-0.5">"{swap.reason}"</p>}
                            <input
                              type="text"
                              placeholder="Admin-Notiz (optional)"
                              value={swapNotes[swap.id] ?? ''}
                              onChange={e => setSwapNotes(prev => ({ ...prev, [swap.id]: e.target.value }))}
                              className="mt-2 w-full text-xs border border-gray-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-gray-300"
                            />
                          </div>
                          <button
                            onClick={() => rejectSwap(swap.id)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-100 text-red-700 hover:bg-red-200 transition-colors shrink-0"
                          >
                            Ablehnen
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── URLAUBSANTRÄGE TAB ── */}
          {tab === 'vacations' && (
            <div className="space-y-3">
              {pendingVacations.length === 0 && (
                <div className="bg-white rounded-2xl p-8 text-center">
                  <p className="text-gray-400 font-medium">Keine ausstehenden Urlaubsanträge</p>
                </div>
              )}
              {pendingVacations.map(req => {
                const name = req.user?.firstName && req.user?.lastName
                  ? `${req.user.firstName} ${req.user.lastName}`
                  : req.user?.name ?? '—';
                return (
                  <div key={req.id} className="bg-white rounded-2xl p-4 border border-blue-100 shadow-sm">
                    <div className="flex items-center gap-2 mb-3 px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-700 text-xs font-semibold w-fit">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                      Genehmigung ausstehend
                    </div>
                    <div className="flex items-start gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-gray-900">{name}</p>
                        <p className="text-xs text-gray-600 mt-0.5">
                          {formatDateDE(req.startDate.split('T')[0])} – {formatDateDE(req.endDate.split('T')[0])}
                        </p>
                        <p className="text-xs text-gray-400 mt-0.5">
                          Beantragt am {formatDateDE(req.createdAt.split('T')[0])}
                        </p>
                        {req.note && <p className="text-xs text-gray-400 italic mt-0.5">"{req.note}"</p>}
                        <input
                          type="text"
                          placeholder="Admin-Notiz (optional)"
                          value={vacationNotes[req.id] ?? ''}
                          onChange={e => setVacationNotes(prev => ({ ...prev, [req.id]: e.target.value }))}
                          className="mt-2 w-full text-xs border border-gray-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-blue-300"
                        />
                      </div>
                      <div className="flex flex-col gap-1.5 shrink-0">
                        <button
                          onClick={() => approveVacation(req.id)}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-green-100 text-green-700 hover:bg-green-200 transition-colors"
                        >
                          Genehmigen
                        </button>
                        <button
                          onClick={() => rejectVacation(req.id)}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-100 text-red-700 hover:bg-red-200 transition-colors"
                        >
                          Ablehnen
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
