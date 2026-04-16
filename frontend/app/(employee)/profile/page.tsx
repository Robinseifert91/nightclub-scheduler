'use client';

import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useNotifications } from '@/context/NotificationContext';
import { api } from '@/lib/api';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import DateRangePicker from '@/components/DateRangePicker';

const MONTHS_DE = [
  'Januar','Februar','März','April','Mai','Juni',
  'Juli','August','September','Oktober','November','Dezember',
];

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso + 'T00:00:00');
  return `${d.getDate()}. ${MONTHS_DE[d.getMonth()]} ${d.getFullYear()}`;
}

function formatDateShort(iso: string): string {
  const d = new Date(iso + 'T00:00:00');
  return `${d.getDate().toString().padStart(2,'0')}.${(d.getMonth()+1).toString().padStart(2,'0')}.${d.getFullYear()}`;
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    Aktiv:   'bg-green-100 text-green-800',
    Krank:   'bg-red-100 text-red-700',
    Urlaub:  'bg-blue-100 text-blue-700',
    Inaktiv: 'bg-gray-100 text-gray-500',
  };
  return (
    <span className={`inline-block px-3 py-1 rounded-full text-sm font-bold ${styles[status] ?? styles.Inaktiv}`}>
      {status}
    </span>
  );
}

function VacationStatusBadge({ status }: { status: string }) {
  if (status === 'PENDING_APPROVAL') return (
    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-yellow-100 text-yellow-800">
      <span className="w-1.5 h-1.5 rounded-full bg-yellow-500 animate-pulse" />
      Ausstehend
    </span>
  );
  if (status === 'APPROVED') return (
    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-green-100 text-green-700">
      ✓ Genehmigt
    </span>
  );
  if (status === 'REJECTED') return (
    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-red-100 text-red-700">
      ✕ Abgelehnt
    </span>
  );
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-gray-100 text-gray-500">
      Zurückgezogen
    </span>
  );
}

export default function ProfilePage() {
  const { user, isLoading: authLoading } = useAuth();
  const { markSectionRead } = useNotifications();
  const [showPicker, setShowPicker] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<'Krank' | 'Urlaub' | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [vacationRequests, setVacationRequests] = useState<any[]>([]);
  const [loadingVacations, setLoadingVacations] = useState(false);

  const [statusData, setStatusData] = useState<{
    status: string;
    statusFrom?: string | null;
    statusUntil?: string | null;
  } | null>(null);

  useEffect(() => {
    if (user) {
      setStatusData({
        status: user.status ?? 'Aktiv',
        statusFrom: (user as any).statusFrom ?? null,
        statusUntil: (user as any).statusUntil ?? null,
      });
    }
  }, [user]);

  const loadVacationRequests = useCallback(async () => {
    setLoadingVacations(true);
    try {
      const data = await api.vacations.list();
      setVacationRequests(data);
    } catch {
      // silently ignore
    } finally {
      setLoadingVacations(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      loadVacationRequests();
      markSectionRead('profile');
    }
  }, [user, loadVacationRequests, markSectionRead]);

  function showMsg(text: string, type: 'success' | 'error' = 'success') {
    setMessage({ text, type });
    setTimeout(() => setMessage(null), 4000);
  }

  async function saveStatus(status: string, from?: string | null, until?: string | null) {
    setSaving(true);
    try {
      const updated = await api.auth.updateStatus(status, from, until);
      setStatusData({
        status: updated.status,
        statusFrom: updated.statusFrom ? updated.statusFrom.split('T')[0] : null,
        statusUntil: updated.statusUntil ? updated.statusUntil.split('T')[0] : null,
      });
      showMsg(`Status auf „${status}" gesetzt.`);
    } catch (e: any) {
      showMsg(e.message ?? 'Fehler beim Speichern', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function submitVacationRequest(from: string, until: string) {
    setSaving(true);
    try {
      await api.vacations.create({ startDate: from, endDate: until });
      showMsg('Urlaubsantrag gestellt – wartet auf Genehmigung.');
      await loadVacationRequests();
    } catch (e: any) {
      showMsg(e.message ?? 'Fehler beim Beantragen', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function cancelVacationRequest(id: string) {
    if (!confirm('Urlaubsantrag zurückziehen?')) return;
    try {
      await api.vacations.cancel(id);
      showMsg('Urlaubsantrag zurückgezogen.');
      await loadVacationRequests();
    } catch (e: any) {
      showMsg(e.message ?? 'Fehler', 'error');
    }
  }

  function handleStatusClick(status: 'Krank' | 'Urlaub') {
    setPendingStatus(status);
    setShowPicker(true);
  }

  async function handleResetToAktiv() {
    if (!confirm('Status wirklich auf „Aktiv" zurücksetzen?')) return;
    await saveStatus('Aktiv', null, null);
  }

  if (authLoading || !user) {
    return (
      <div className="flex justify-center py-20">
        <LoadingSpinner size="lg" text="Laden..." />
      </div>
    );
  }

  const current = statusData;
  const isAbsent = current?.status === 'Krank' || current?.status === 'Urlaub';
  const pendingVacations = vacationRequests.filter(r => r.status === 'PENDING_APPROVAL');
  const recentVacations = vacationRequests.filter(r => r.status !== 'PENDING_APPROVAL').slice(0, 5);

  return (
    <div className="max-w-lg mx-auto px-4 py-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Mein Profil</h1>
        <p className="text-sm text-white/60 mt-0.5">{user.firstName} {user.lastName}</p>
      </div>

      {message && (
        <div className={`mb-4 p-3 rounded-xl text-sm font-medium ${
          message.type === 'error' ? 'bg-red-900/40 text-red-300 border border-red-700' : 'bg-green-900/40 text-green-300 border border-green-700'
        }`}>
          {message.text}
        </div>
      )}

      {/* Current status */}
      <div className="bg-white rounded-2xl p-5 mb-4 shadow-sm">
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-3">Aktueller Status</p>
        <div className="flex items-center gap-3">
          <StatusBadge status={current?.status ?? 'Aktiv'} />
          {isAbsent && current?.statusFrom && current?.statusUntil && (
            <p className="text-sm text-gray-600">
              {formatDate(current.statusFrom)} – {formatDate(current.statusUntil)}
            </p>
          )}
        </div>

        {isAbsent && (
          <div className="mt-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-700">
            ⚠ Du bist in diesem Zeitraum abwesend. Du erhältst keine Push-Nachrichten und kannst keine Schichten tauschen.
          </div>
        )}
      </div>

      {/* Offene Urlaubsanträge */}
      {pendingVacations.length > 0 && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-2xl p-5 mb-4 shadow-sm">
          <p className="text-xs font-semibold text-yellow-700 uppercase tracking-wide mb-3">
            Ausstehende Urlaubsanträge
          </p>
          <div className="space-y-3">
            {pendingVacations.map(req => (
              <div key={req.id} className="flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <VacationStatusBadge status={req.status} />
                  </div>
                  <p className="text-sm text-gray-700 mt-1">
                    {formatDateShort(req.startDate.split('T')[0])} – {formatDateShort(req.endDate.split('T')[0])}
                  </p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    Beantragt am {formatDateShort(req.createdAt.split('T')[0])}
                  </p>
                </div>
                <button
                  onClick={() => cancelVacationRequest(req.id)}
                  className="text-xs text-red-500 hover:text-red-700 font-medium px-2 py-1 rounded-lg hover:bg-red-50 transition-colors"
                >
                  Zurückziehen
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Status melden */}
      <div className="bg-white rounded-2xl p-5 shadow-sm mb-4">
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-4">Status melden</p>

        <div className="space-y-3">
          <button
            onClick={() => handleStatusClick('Krank')}
            disabled={saving}
            className="w-full flex items-center gap-4 p-4 rounded-2xl border-2 border-red-100 hover:border-red-300 hover:bg-red-50 transition-all active:scale-[0.98] text-left"
          >
            <span className="text-2xl">🤒</span>
            <div>
              <p className="font-bold text-gray-900">Krank melden</p>
              <p className="text-xs text-gray-500 mt-0.5">Zeitraum auswählen – Admin wird informiert</p>
            </div>
          </button>

          <button
            onClick={() => handleStatusClick('Urlaub')}
            disabled={saving}
            className="w-full flex items-center gap-4 p-4 rounded-2xl border-2 border-blue-100 hover:border-blue-300 hover:bg-blue-50 transition-all active:scale-[0.98] text-left"
          >
            <span className="text-2xl">🏖️</span>
            <div>
              <p className="font-bold text-gray-900">Urlaub beantragen</p>
              <p className="text-xs text-gray-500 mt-0.5">Zeitraum wählen – Admin muss genehmigen</p>
            </div>
          </button>

          {isAbsent && (
            <button
              onClick={handleResetToAktiv}
              disabled={saving}
              className="w-full flex items-center gap-4 p-4 rounded-2xl border-2 border-green-100 hover:border-green-300 hover:bg-green-50 transition-all active:scale-[0.98] text-left"
            >
              <span className="text-2xl">✅</span>
              <div>
                <p className="font-bold text-gray-900">Wieder aktiv melden</p>
                <p className="text-xs text-gray-500 mt-0.5">Status auf „Aktiv" zurücksetzen</p>
              </div>
            </button>
          )}
        </div>
      </div>

      {/* Urlaubshistorie */}
      {recentVacations.length > 0 && (
        <div className="bg-white rounded-2xl p-5 shadow-sm">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-3">Urlaubshistorie</p>
          {loadingVacations ? (
            <div className="flex justify-center py-4">
              <LoadingSpinner size="sm" />
            </div>
          ) : (
            <div className="space-y-2">
              {recentVacations.map(req => (
                <div key={req.id} className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0">
                  <div>
                    <p className="text-sm text-gray-700">
                      {formatDateShort(req.startDate.split('T')[0])} – {formatDateShort(req.endDate.split('T')[0])}
                    </p>
                    {req.adminNote && (
                      <p className="text-xs text-gray-400 mt-0.5">Hinweis: {req.adminNote}</p>
                    )}
                  </div>
                  <VacationStatusBadge status={req.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Date Range Picker */}
      {showPicker && pendingStatus && (
        <DateRangePicker
          startDate={null}
          endDate={null}
          label={`${pendingStatus === 'Krank' ? '🤒 Krank melden' : '🏖️ Urlaub beantragen'}`}
          onConfirm={async (from, until) => {
            setShowPicker(false);
            if (pendingStatus === 'Krank') {
              await saveStatus('Krank', from, until);
            } else {
              await submitVacationRequest(from, until);
            }
          }}
          onClose={() => setShowPicker(false)}
        />
      )}
    </div>
  );
}
