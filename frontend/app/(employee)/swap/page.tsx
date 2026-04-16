'use client';

import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { PLAN_ROWS, BAR_GROUPS } from '@/lib/plan089Config';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import MonthCalendar from '@/components/MonthCalendar';

// ── Category helpers ──────────────────────────────────────────────────────────

function getCategory(rowKey: string): string {
  if (rowKey === 'BL_FR' || rowKey === 'BL_SP') return 'BL';
  if (rowKey === 'SRV1' || rowKey === 'SRV2' || rowKey === 'SRV3') return 'Service';
  return 'Bar';
}

function getCategoryLabel(rowKey: string): string {
  const cat = getCategory(rowKey);
  if (cat === 'BL') return 'Betriebsleitung';
  if (cat === 'Service') return 'Service';
  return 'Bar';
}

function getRowLabel(rowKey: string): string {
  const row = PLAN_ROWS.find(r => r.type === 'row' && r.key === rowKey);
  return row?.type === 'row' ? row.label : rowKey;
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

// ── Date helpers ──────────────────────────────────────────────────────────────

function toISO(d: Date) { return d.toISOString().split('T')[0]; }

const MONTHS_DE = ['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
const MONTHS_SHORT = ['Jan','Feb','Mär','Apr','Mai','Jun','Jul','Aug','Sep','Okt','Nov','Dez'];
const DAY_FULL = ['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag'];

function formatDate(iso: string): string {
  const d = new Date(iso + 'T00:00:00Z');
  return `${d.getUTCDate()}. ${MONTHS_SHORT[d.getUTCMonth()]}`;
}

function formatDateLong(iso: string): string {
  const d = new Date(iso + 'T00:00:00Z');
  return `${d.getUTCDate()}. ${MONTHS_DE[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

function getDayName(iso: string): string {
  const d = new Date(iso + 'T00:00:00Z');
  const dow = d.getUTCDay();
  return DAY_FULL[dow === 0 ? 6 : dow - 1];
}

function getAssignmentISO(weekStart: string, dayIndex: number): string {
  const d = new Date(weekStart + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + dayIndex);
  return toISO(d);
}

function getStartTime(rowKey: string, dayIndex: number): string {
  const row = PLAN_ROWS.find(r => r.type === 'row' && r.key === rowKey);
  if (!row || row.type !== 'row') return '—';
  return row.startTimes[dayIndex] ?? '—';
}

// ── Status badge ──────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, { bg: string; text: string; label: string }> = {
    PENDING:   { bg: 'bg-yellow-100', text: 'text-yellow-700', label: 'Ausstehend' },
    ACCEPTED:  { bg: 'bg-blue-100',   text: 'text-blue-700',   label: 'Angenommen' },
    APPROVED:  { bg: 'bg-green-100',  text: 'text-green-700',  label: 'Genehmigt' },
    REJECTED:  { bg: 'bg-red-100',    text: 'text-red-700',    label: 'Abgelehnt' },
    CANCELLED: { bg: 'bg-gray-100',   text: 'text-gray-500',   label: 'Storniert' },
  };
  const s = styles[status] ?? styles.CANCELLED;
  return (
    <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-full ${s.bg} ${s.text}`}>
      {s.label}
    </span>
  );
}

// ── Swap Request Card ─────────────────────────────────────────────────────────

function SwapCard({
  sw,
  currentUserId,
  onAccept,
  onCancel,
}: {
  sw: any;
  currentUserId: string;
  onAccept?: (id: string) => void;
  onCancel?: (id: string) => void;
}) {
  const weekStart = sw.plan.weekStart.split('T')[0];
  const dateISO = getAssignmentISO(weekStart, sw.dayIndex);
  const isIncoming = sw.fromUserId !== currentUserId;

  return (
    <div className={`rounded-2xl p-4 border ${isIncoming ? 'border-blue-200 bg-blue-50' : 'border-gray-100 bg-white'}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap mb-1.5">
            {!isIncoming && <StatusBadge status={sw.status} />}
            <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
              sw.mode === 'SWAP' ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-700'
            }`}>
              {sw.mode === 'SWAP' ? '⇄ Tauschen' : '→ Abgeben'}
            </span>
          </div>

          <p className="text-sm font-bold text-gray-900">
            {isIncoming ? sw.fromUser.firstName : getDayName(dateISO)}, {formatDate(dateISO)}
          </p>
          <p className="text-xs text-gray-500 mt-0.5">
            {getRowLabel(sw.rowKey)} · {getCategoryLabel(sw.rowKey)}
            {!isIncoming && sw.toUser && <span className="text-gray-400"> → {sw.toUser.firstName}</span>}
          </p>
          <p className="text-xs text-gray-600 italic mt-1">„{sw.reason}"</p>
          {sw.adminNote && (
            <p className="text-xs text-indigo-600 mt-1">Admin: {sw.adminNote}</p>
          )}
        </div>

        <div className="flex flex-col gap-2 flex-shrink-0">
          {isIncoming && sw.status === 'PENDING' && onAccept && (
            <button
              onClick={() => onAccept(sw.id)}
              className="text-sm px-4 py-2 rounded-xl bg-green-600 text-white font-semibold hover:bg-green-700 transition-colors"
            >
              Annehmen
            </button>
          )}
          {!isIncoming && sw.status === 'PENDING' && onCancel && (
            <button
              onClick={() => onCancel(sw.id)}
              className="text-xs px-3 py-1.5 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 transition-colors font-medium"
            >
              Stornieren
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function SwapPage() {
  const { user } = useAuth();
  const searchParams = useSearchParams();

  const [swaps, setSwaps] = useState<any[]>([]);
  const [upcomingAssignments, setUpcomingAssignments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Overlay state
  const [overlayOpen, setOverlayOpen] = useState(false);

  // Calendar state within overlay
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const [calYear, setCalYear] = useState(today.getFullYear());
  const [calMonth, setCalMonth] = useState(today.getMonth() + 1);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  // Form state
  const [selectedAssignment, setSelectedAssignment] = useState<any | null>(null);
  const [mode, setMode] = useState<'SWAP' | 'GIVEAWAY' | null>(null);
  const [selectedPartnerId, setSelectedPartnerId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [eligible, setEligible] = useState<any[]>([]);
  const [eligibleLoading, setEligibleLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [sw, upcoming] = await Promise.all([
        api.plan089Swaps.list(),
        api.plan089.userUpcoming(user.id),
      ]);
      setSwaps(sw);
      setUpcomingAssignments(upcoming);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }, [user]);

  useEffect(() => { load(); }, [load]);

  // Pre-select from query params (from dashboard/calendar Tausch button)
  useEffect(() => {
    if (loading || upcomingAssignments.length === 0) return;
    const planId   = searchParams.get('planId');
    const rowKey   = searchParams.get('rowKey');
    const dayIndex = searchParams.get('dayIndex');
    if (!planId || !rowKey || dayIndex === null) return;
    const match = upcomingAssignments.find(
      a => a.planId === planId && a.rowKey === rowKey && String(a.dayIndex) === dayIndex
    );
    if (match) {
      const iso = getAssignmentISO(match.weekStart, match.dayIndex);
      setSelectedDate(iso);
      setSelectedAssignment(match);
      setOverlayOpen(true);
      // Set calendar to correct month
      const d = new Date(iso + 'T00:00:00Z');
      setCalYear(d.getUTCFullYear());
      setCalMonth(d.getUTCMonth() + 1);
    }
  }, [loading, upcomingAssignments, searchParams]);

  // Load eligible partners when mode + assignment selected
  useEffect(() => {
    if (!selectedAssignment || !mode) { setEligible([]); return; }
    setEligible([]);
    setEligibleLoading(true);
    const a = selectedAssignment;
    api.plan089Swaps.eligible(a.planId, a.rowKey, a.dayIndex, mode)
      .then((r: any[]) => setEligible(r))
      .catch(() => {})
      .finally(() => setEligibleLoading(false));
  }, [selectedAssignment, mode]);

  // Build a Set of future dates with assignments (for calendar highlighting)
  const futureDatesWithAssignments = new Set(
    upcomingAssignments
      .map(a => getAssignmentISO(a.weekStart, a.dayIndex))
      .filter(iso => {
        const d = new Date(iso + 'T00:00:00Z');
        return d >= today;
      })
  );

  // Assignments for selected date
  const assignmentsForSelectedDate = selectedDate
    ? upcomingAssignments.filter(a => {
        const iso = getAssignmentISO(a.weekStart, a.dayIndex);
        return iso === selectedDate;
      })
    : [];

  function handleDayClick(date: string) {
    setSelectedDate(date);
    setMode(null);
    setSelectedPartnerId(null);
    setReason('');
    setFormError(null);
    // Auto-select if only one assignment that day
    const dayAssignments = upcomingAssignments.filter(
      a => getAssignmentISO(a.weekStart, a.dayIndex) === date
    );
    if (dayAssignments.length === 1) {
      setSelectedAssignment(dayAssignments[0]);
    } else {
      setSelectedAssignment(null);
    }
  }

  function handleModeSelect(m: 'SWAP' | 'GIVEAWAY') {
    setMode(m);
    setSelectedPartnerId(null);
    setReason('');
    setFormError(null);
  }

  function handleCloseOverlay() {
    setOverlayOpen(false);
    setSelectedDate(null);
    setSelectedAssignment(null);
    setMode(null);
    setSelectedPartnerId(null);
    setReason('');
    setFormError(null);
  }

  async function handleSubmit() {
    if (!selectedAssignment || !mode) return;
    if (mode === 'SWAP' && !reason.trim()) {
      setFormError('Bitte gib einen Grund an.');
      return;
    }
    if (mode === 'GIVEAWAY' && !reason.trim()) {
      setFormError('Bitte gib einen Grund an.');
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      const a = selectedAssignment;
      await api.plan089Swaps.create({
        planId: a.planId,
        rowKey: a.rowKey,
        dayIndex: a.dayIndex,
        mode,
        reason: reason.trim(),
        ...(mode === 'SWAP' && selectedPartnerId ? { toUserId: selectedPartnerId } : {}),
      } as any);
      handleCloseOverlay();
      await load();
    } catch (e: any) {
      setFormError(e.message ?? 'Fehler beim Erstellen der Anfrage');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAccept(swapId: string) {
    try {
      await api.plan089Swaps.accept(swapId);
      await load();
    } catch (e: any) { alert(e.message); }
  }

  async function handleCancel(swapId: string) {
    if (!confirm('Anfrage wirklich stornieren?')) return;
    try {
      await api.plan089Swaps.cancel(swapId);
      await load();
    } catch (e: any) { alert(e.message); }
  }

  if (loading) return (
    <div className="flex justify-center items-center min-h-[60vh]">
      <LoadingSpinner size="lg" text="Laden..." />
    </div>
  );

  const myRequests       = swaps.filter(s => s.fromUserId === user?.id);
  const incoming         = swaps.filter(s => s.toUserId === user?.id && s.status === 'PENDING');
  const availableGiveaways = swaps.filter(s =>
    s.mode === 'GIVEAWAY' && s.status === 'PENDING' && s.fromUserId !== user?.id
  );
  const pendingOwn  = myRequests.filter(s => s.status === 'PENDING' || s.status === 'ACCEPTED');
  const historicOwn = myRequests.filter(s => s.status !== 'PENDING' && s.status !== 'ACCEPTED');

  const canSubmit = !!selectedAssignment && !!mode && reason.trim().length > 0 &&
    (mode !== 'SWAP' || eligible.length === 0 || selectedPartnerId !== null || true);

  return (
    <div className="max-w-2xl mx-auto px-4 py-6">
      {/* ── Header ── */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Schichttausch</h1>
        <p className="text-sm text-white/60 mt-0.5">Tauschen oder Schicht abgeben</p>
      </div>

      {/* ── Main CTA Button ── */}
      <button
        onClick={() => setOverlayOpen(true)}
        className="w-full flex items-center justify-center gap-3 py-5 px-6 rounded-2xl bg-[#e62233] text-white font-bold text-lg shadow-[0_0_24px_rgba(230,34,51,0.5)] hover:shadow-[0_0_32px_rgba(230,34,51,0.7)] active:scale-[0.98] transition-all mb-6"
      >
        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
        </svg>
        Schicht tauschen / abgeben
      </button>

      {/* ── Available Giveaways ── */}
      {availableGiveaways.length > 0 && (
        <section className="mb-6">
          <div className="flex items-center gap-2 mb-3">
            <h2 className="text-sm font-bold text-white">Schichten zu vergeben</h2>
            <span className="bg-orange-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
              {availableGiveaways.length}
            </span>
          </div>
          <div className="space-y-3">
            {availableGiveaways.map(sw => (
              <SwapCard
                key={sw.id}
                sw={sw}
                currentUserId={user?.id ?? ''}
                onAccept={handleAccept}
              />
            ))}
          </div>
        </section>
      )}

      {/* ── Incoming Requests ── */}
      {incoming.length > 0 && (
        <section className="mb-6">
          <div className="flex items-center gap-2 mb-3">
            <h2 className="text-sm font-bold text-white">Eingehende Anfragen</h2>
            <span className="bg-blue-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
              {incoming.length}
            </span>
          </div>
          <div className="space-y-3">
            {incoming.map(sw => (
              <SwapCard
                key={sw.id}
                sw={sw}
                currentUserId={user?.id ?? ''}
                onAccept={handleAccept}
              />
            ))}
          </div>
        </section>
      )}

      {/* ── Pending/Active own requests ── */}
      {pendingOwn.length > 0 && (
        <section className="mb-6">
          <h2 className="text-sm font-bold text-white mb-3">Offene Anfragen</h2>
          <div className="space-y-3">
            {pendingOwn.map(sw => (
              <SwapCard
                key={sw.id}
                sw={sw}
                currentUserId={user?.id ?? ''}
                onCancel={handleCancel}
              />
            ))}
          </div>
        </section>
      )}

      {/* ── History ── */}
      {historicOwn.length > 0 && (
        <section>
          <h2 className="text-sm font-bold text-white/40 mb-3">Verlauf</h2>
          <div className="space-y-2">
            {historicOwn.map(sw => (
              <SwapCard
                key={sw.id}
                sw={sw}
                currentUserId={user?.id ?? ''}
              />
            ))}
          </div>
        </section>
      )}

      {swaps.length === 0 && (
        <div className="text-center py-12 bg-white/5 border border-white/10 rounded-2xl">
          <p className="text-white/40 font-medium">Noch keine Anfragen</p>
          <p className="text-sm text-white/25 mt-1">Tippe oben auf den Button um anzufangen.</p>
        </div>
      )}

      {/* ── Full-Screen Overlay ── */}
      {overlayOpen && (
        <div className="fixed inset-0 z-50 flex flex-col" style={{ backgroundColor: '#111111' }}>
          {/* Overlay Header */}
          <div
            className="flex items-center justify-between px-5 py-4 flex-shrink-0"
            style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}
          >
            <h2 className="font-bold text-white text-lg">Schicht wählen</h2>
            <button
              onClick={handleCloseOverlay}
              className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20 transition-colors"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Scrollable content */}
          <div className="flex-1 overflow-y-auto">
            <div className="px-5 pt-5 pb-8">

              {/* Calendar */}
              <div className="mb-6">
                <p className="text-xs text-white/50 mb-3 uppercase tracking-wider font-semibold">
                  Tag auswählen
                </p>
                <MonthCalendar
                  assignmentDates={Array.from(futureDatesWithAssignments)}
                  onDayClick={handleDayClick}
                  disablePast
                  selectedDate={selectedDate}
                  year={calYear}
                  month={calMonth}
                  onMonthChange={(y, m) => { setCalYear(y); setCalMonth(m); }}
                />
              </div>

              {/* Day detail */}
              {selectedDate && (
                <div className="bg-white/5 rounded-2xl p-5 border border-white/10">
                  <p className="font-bold text-white mb-4">
                    {getDayName(selectedDate)}, {formatDateLong(selectedDate)}
                  </p>

                  {assignmentsForSelectedDate.length === 0 ? (
                    <p className="text-sm text-white/40 text-center py-4">
                      Keine Schicht an diesem Tag.
                    </p>
                  ) : (
                    <>
                      {/* Assignment selection (if multiple) */}
                      {assignmentsForSelectedDate.length > 1 && (
                        <div className="mb-4">
                          <p className="text-xs text-white/50 uppercase tracking-wide font-semibold mb-2">
                            Schicht auswählen
                          </p>
                          <div className="space-y-2">
                            {assignmentsForSelectedDate.map(a => (
                              <button
                                key={`${a.planId}-${a.rowKey}`}
                                onClick={() => { setSelectedAssignment(a); setMode(null); setSelectedPartnerId(null); }}
                                className={`w-full text-left p-3 rounded-xl border transition-all ${
                                  selectedAssignment?.rowKey === a.rowKey && selectedAssignment?.planId === a.planId
                                    ? 'border-[#e62233] bg-[#e62233]/10'
                                    : 'border-white/20 bg-white/5 hover:bg-white/10'
                                }`}
                              >
                                <p className="text-sm font-semibold text-white">{getRowLabel(a.rowKey)}</p>
                                <p className="text-xs text-white/50 mt-0.5">
                                  {getBarLabel(a.barGroup)} · ab {getStartTime(a.rowKey, a.dayIndex)}
                                </p>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Show assignment info if auto-selected (single shift) */}
                      {assignmentsForSelectedDate.length === 1 && selectedAssignment && (
                        <div className="mb-4 p-3 rounded-xl bg-white/10 border border-white/20">
                          <p className="text-sm font-semibold text-white">{getRowLabel(selectedAssignment.rowKey)}</p>
                          <p className="text-xs text-white/50 mt-0.5">
                            {getBarLabel(selectedAssignment.barGroup)} · ab {getStartTime(selectedAssignment.rowKey, selectedAssignment.dayIndex)}
                          </p>
                        </div>
                      )}

                      {/* Mode selection */}
                      {selectedAssignment && !mode && (
                        <div>
                          <p className="text-xs text-white/50 uppercase tracking-wide font-semibold mb-3">
                            Was möchtest du tun?
                          </p>
                          <div className="grid grid-cols-2 gap-3">
                            <button
                              onClick={() => handleModeSelect('SWAP')}
                              className="flex flex-col items-center gap-2 p-4 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white transition-all active:scale-[0.97]"
                            >
                              <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                              </svg>
                              <span className="font-bold text-sm">Schicht tauschen</span>
                              <span className="text-[11px] text-blue-200 text-center">
                                Mit einem Kollegen tauschen
                              </span>
                            </button>
                            <button
                              onClick={() => handleModeSelect('GIVEAWAY')}
                              className="flex flex-col items-center gap-2 p-4 rounded-2xl bg-gray-700 hover:bg-gray-600 text-white transition-all active:scale-[0.97]"
                            >
                              <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                              </svg>
                              <span className="font-bold text-sm">Schicht abgeben</span>
                              <span className="text-[11px] text-gray-400 text-center">
                                Jemanden suchen der übernimmt
                              </span>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Form after mode selected */}
                      {selectedAssignment && mode && (
                        <div>
                          <div className="flex items-center gap-2 mb-4">
                            <span className={`text-xs font-bold px-3 py-1 rounded-full ${
                              mode === 'SWAP' ? 'bg-blue-600 text-white' : 'bg-gray-600 text-white'
                            }`}>
                              {mode === 'SWAP' ? '⇄ Tauschen' : '→ Abgeben'}
                            </span>
                            <button
                              onClick={() => { setMode(null); setSelectedPartnerId(null); }}
                              className="text-xs text-white/40 hover:text-white/70"
                            >
                              Ändern
                            </button>
                          </div>

                          {/* SWAP: Partner selection */}
                          {mode === 'SWAP' && (
                            <div className="mb-4">
                              <p className="text-xs text-white/50 uppercase tracking-wide font-semibold mb-2">
                                Tauschpartner wählen
                              </p>
                              {eligibleLoading ? (
                                <p className="text-sm text-white/40 py-2">Lade verfügbare Kollegen...</p>
                              ) : eligible.length === 0 ? (
                                <p className="text-sm text-amber-400 py-2">
                                  Kein Kollege der gleichen Kategorie arbeitet an diesem Tag.
                                </p>
                              ) : (
                                <div className="space-y-2">
                                  {eligible.map((e: any) => (
                                    <button
                                      key={e.userId}
                                      onClick={() => setSelectedPartnerId(prev => prev === e.userId ? null : e.userId)}
                                      className={`w-full flex items-center justify-between p-3 rounded-xl border transition-all ${
                                        selectedPartnerId === e.userId
                                          ? 'border-blue-500 bg-blue-600/20'
                                          : 'border-white/15 bg-white/5 hover:bg-white/10'
                                      }`}
                                    >
                                      <div className="text-left">
                                        <p className="text-sm font-semibold text-white">{e.name}</p>
                                        <p className="text-xs text-white/40">{getRowLabel(e.rowKey)}</p>
                                      </div>
                                      {selectedPartnerId === e.userId && (
                                        <svg className="w-5 h-5 text-blue-400" fill="currentColor" viewBox="0 0 20 20">
                                          <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" />
                                        </svg>
                                      )}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                          {/* GIVEAWAY: info */}
                          {mode === 'GIVEAWAY' && (
                            <div className="mb-4 p-3 rounded-xl bg-white/5 border border-white/10">
                              <p className="text-xs text-white/60">
                                {eligibleLoading
                                  ? 'Lade...'
                                  : `Anfrage geht an ${eligible.length} aktive Mitarbeiter und den Admin.`
                                }
                              </p>
                            </div>
                          )}

                          {/* Reason */}
                          <div className="mb-4">
                            <label className="block text-xs text-white/50 uppercase tracking-wide font-semibold mb-2">
                              Grund <span className="text-[#e62233]">*</span>
                            </label>
                            <textarea
                              value={reason}
                              onChange={e => setReason(e.target.value)}
                              placeholder={mode === 'SWAP'
                                ? 'z.B. „Komme erst um 23:00, brauche Spätschicht"'
                                : 'z.B. „Bin krank, brauche dringend Ersatz"'}
                              rows={3}
                              className="w-full px-4 py-3 text-sm text-white bg-white/5 border border-white/20 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#e62233]/50 resize-none placeholder-white/30"
                            />
                          </div>

                          {formError && (
                            <p className="text-sm text-red-400 mb-3">{formError}</p>
                          )}

                          <button
                            onClick={handleSubmit}
                            disabled={!canSubmit || submitting}
                            className="w-full py-4 rounded-2xl bg-[#e62233] text-white font-bold text-base disabled:opacity-40 hover:shadow-[0_0_20px_rgba(230,34,51,0.5)] active:scale-[0.98] transition-all"
                          >
                            {submitting ? 'Senden…' : 'Anfrage senden'}
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
