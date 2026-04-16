'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { api } from '@/lib/api';
import { User, EmploymentType, WeekendPreference } from '@/types';
import { PLAN_ROWS, BAR_GROUPS, getRowMeta } from '@/lib/plan089Config';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import DateRangePicker from '@/components/DateRangePicker';

const WEEKEND_PREF_LABELS: Record<WeekendPreference, string> = {
  NONE: 'Keine Präferenz',
  MAX_ONE: 'Max. ein Wochenende',
  PREFER_SAT: 'Samstag bevorzugt',
  PREFER_SUN: 'Sonntag bevorzugt',
};

const STATUS_COLORS: Record<string, string> = {
  Aktiv:   'bg-green-100 text-green-800',
  Krank:   'bg-red-100 text-red-700',
  Urlaub:  'bg-blue-100 text-blue-700',
  Inaktiv: 'bg-gray-100 text-gray-500',
};

const DAY_NAMES = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

type SortField = 'firstName' | 'lastName';
type SortDir = 'asc' | 'desc';
type ModalTab = 'profil' | 'einsaetze';

const emptyForm = {
  firstName: '', lastName: '', email: '', phone: '', password: '',
  employmentType: 'MINIJOB' as EmploymentType,
  minShiftsPerWeek: '',
  maxShiftsPerWeek: '',
  weekendPreference: 'NONE' as WeekendPreference,
  status: 'Aktiv',
  statusFrom: '',
  statusUntil: '',
};

interface UpcomingAssignment {
  planId: string;
  weekStart: string;
  dayIndex: number;
  rowKey: string;
  barGroup: string;
  colleagues: Array<{ userId: string; firstName: string; lastName: string; rowKey: string }>;
}

export default function EmployeesPage() {
  const [employees, setEmployees] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editUser, setEditUser] = useState<User | null>(null);
  const [modalTab, setModalTab] = useState<ModalTab>('profil');
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);

  const [upcomingShifts, setUpcomingShifts] = useState<UpcomingAssignment[]>([]);
  const [isLoadingShifts, setIsLoadingShifts] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('firstName');
  const [sortDir, setSortDir] = useState<SortDir>('asc');

  const [form, setForm] = useState({ ...emptyForm });

  function showMsg(text: string, type: 'success' | 'error' = 'success') {
    setMessage({ text, type });
    setTimeout(() => setMessage(null), 3000);
  }

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const emps = await api.users.list();
      setEmployees(emps as User[]);
    } catch (err: any) {
      showMsg('Fehler: ' + err.message, 'error');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  async function loadUpcoming(userId: string) {
    setIsLoadingShifts(true);
    try {
      const data = await api.plan089.userUpcoming(userId);
      setUpcomingShifts(data as UpcomingAssignment[]);
    } catch {
      setUpcomingShifts([]);
    } finally {
      setIsLoadingShifts(false);
    }
  }

  function handleSort(field: SortField) {
    if (sortField === field) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  }

  function SortIcon({ field }: { field: SortField }) {
    if (sortField !== field) return <span className="ml-1 text-gray-300">↕</span>;
    return <span className="ml-1">{sortDir === 'asc' ? '↑' : '↓'}</span>;
  }

  const filtered = useMemo(() =>
    employees
      .filter(e =>
        [e.firstName, e.lastName, e.email].some(v =>
          (v ?? '').toLowerCase().includes(searchQuery.toLowerCase())
        )
      )
      .sort((a, b) => {
        const va = (a[sortField] ?? '').toLowerCase();
        const vb = (b[sortField] ?? '').toLowerCase();
        return sortDir === 'asc'
          ? va.localeCompare(vb, 'de')
          : vb.localeCompare(va, 'de');
      }),
    [employees, searchQuery, sortField, sortDir]
  );

  function openCreateModal() {
    setEditUser(null);
    setForm({ ...emptyForm });
    setModalTab('profil');
    setShowModal(true);
  }

  function openEditModal(user: User) {
    setEditUser(user);
    setForm({
      firstName: user.firstName ?? '',
      lastName: user.lastName ?? '',
      email: user.email,
      phone: user.phone || '',
      password: '',
      employmentType: user.employmentType ?? 'MINIJOB',
      minShiftsPerWeek: user.minShiftsPerWeek?.toString() ?? '',
      maxShiftsPerWeek: user.maxShiftsPerWeek?.toString() ?? '',
      weekendPreference: user.weekendPreference ?? 'NONE',
      status: user.status ?? 'Aktiv',
      statusFrom: user.statusFrom ? user.statusFrom.split('T')[0] : '',
      statusUntil: user.statusUntil ? user.statusUntil.split('T')[0] : '',
    });
    setModalTab('profil');
    setUpcomingShifts([]);
    setShowModal(true);
  }

  function handleTabChange(tab: ModalTab) {
    setModalTab(tab);
    if (tab === 'einsaetze' && editUser) {
      loadUpcoming(editUser.id);
    }
  }

  async function submitForm() {
    if (!form.email) {
      showMsg('E-Mail erforderlich', 'error');
      return;
    }
    if ((form.status === 'Krank' || form.status === 'Urlaub') && (!form.statusFrom || !form.statusUntil)) {
      showMsg(`Status „${form.status}" erfordert einen Zeitraum (Von und Bis)`, 'error');
      return;
    }
    setIsSubmitting(true);
    try {
      const payload: Record<string, any> = {
        firstName: form.firstName,
        lastName: form.lastName,
        phone: form.phone,
        employmentType: form.employmentType,
        minShiftsPerWeek: form.minShiftsPerWeek ? Number(form.minShiftsPerWeek) : null,
        maxShiftsPerWeek: form.maxShiftsPerWeek ? Number(form.maxShiftsPerWeek) : null,
        weekendPreference: form.weekendPreference,
        status: form.status,
        statusFrom: form.statusFrom || null,
        statusUntil: form.statusUntil || null,
      };

      if (editUser) {
        await api.users.update(editUser.id, payload);
        showMsg('Mitarbeiter aktualisiert');
      } else {
        if (!form.password) {
          showMsg('Passwort erforderlich', 'error');
          setIsSubmitting(false);
          return;
        }
        await api.users.create({ ...payload, email: form.email, password: form.password });
        showMsg('Mitarbeiter angelegt');
      }
      setShowModal(false);
      await loadData();
    } catch (err: any) {
      showMsg('Fehler: ' + err.message, 'error');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await api.users.delete(deleteTarget.id);
      showMsg('Mitarbeiter deaktiviert');
      setDeleteTarget(null);
      await loadData();
    } catch (err: any) {
      showMsg('Fehler: ' + err.message, 'error');
    }
  }

  if (isLoading) {
    return (
      <div className="flex justify-center items-center min-h-[60vh]">
        <LoadingSpinner size="lg" text="Lade Mitarbeiter..." />
      </div>
    );
  }

  const inputCls = 'w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none';
  const needsDateRange = form.status === 'Krank' || form.status === 'Urlaub';

  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Mitarbeiter</h1>
          <p className="text-sm text-white/60 mt-0.5">{employees.length} Mitarbeiter</p>
        </div>
        <Button onClick={openCreateModal} size="sm">+ Mitarbeiter anlegen</Button>
      </div>

      {message && (
        <div className={`mb-4 p-3 rounded-xl text-sm font-medium ${
          message.type === 'error' ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'
        }`}>
          {message.text}
        </div>
      )}

      {/* Search */}
      <div className="mb-4">
        <input
          type="text"
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          placeholder="Suche nach Name oder E-Mail..."
          className="w-full max-w-sm px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none"
        />
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>
              <th
                className="text-left px-4 py-3 font-medium text-gray-600 cursor-pointer select-none hover:text-gray-900"
                onClick={() => handleSort('firstName')}
              >
                Vorname <SortIcon field="firstName" />
              </th>
              <th
                className="text-left px-4 py-3 font-medium text-gray-600 cursor-pointer select-none hover:text-gray-900"
                onClick={() => handleSort('lastName')}
              >
                Nachname <SortIcon field="lastName" />
              </th>
              <th className="text-left px-4 py-3 font-medium text-gray-600">E-Mail</th>
              <th className="text-left px-4 py-3 font-medium text-gray-600">Status</th>
              <th className="text-left px-4 py-3 font-medium text-gray-600">Typ</th>
              <th className="px-4 py-3 w-10"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="text-center py-8 text-gray-400 text-sm">
                  Keine Mitarbeiter gefunden
                </td>
              </tr>
            )}
            {filtered.map(emp => (
              <tr
                key={emp.id}
                className="hover:bg-gray-50 cursor-pointer transition-colors"
                onClick={() => openEditModal(emp)}
              >
                <td className="px-4 py-3 font-medium text-gray-900">{emp.firstName}</td>
                <td className="px-4 py-3 text-gray-700">{emp.lastName}</td>
                <td className="px-4 py-3 text-gray-500">{emp.email}</td>
                <td className="px-4 py-3">
                  <span className={`inline-block text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[emp.status] ?? 'bg-gray-100 text-gray-500'}`}>
                    {emp.status}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span className={`inline-block text-xs px-2 py-0.5 rounded-full font-medium ${
                    emp.employmentType === 'FEST'
                      ? 'bg-green-100 text-green-800'
                      : 'bg-blue-100 text-blue-700'
                  }`}>
                    {emp.employmentType}
                  </span>
                </td>
                <td
                  className="px-4 py-3 text-right"
                  onClick={e => e.stopPropagation()}
                >
                  <button
                    onClick={() => setDeleteTarget(emp)}
                    className="text-gray-300 hover:text-red-500 transition-colors p-1 rounded"
                    title="Löschen"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                        d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Create/Edit Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editUser
          ? `${[editUser.firstName, editUser.lastName].filter(Boolean).join(' ') || editUser.email}`
          : 'Neuer Mitarbeiter'}
        footer={
          modalTab === 'profil' ? (
            <div className="flex gap-2">
              <Button variant="secondary" className="flex-1" onClick={() => setShowModal(false)}>
                Abbrechen
              </Button>
              <Button className="flex-1" onClick={submitForm} isLoading={isSubmitting}>
                {editUser ? 'Speichern' : 'Anlegen'}
              </Button>
            </div>
          ) : (
            <Button variant="secondary" className="w-full" onClick={() => setShowModal(false)}>
              Schließen
            </Button>
          )
        }
      >
        {/* Tabs – only for edit mode */}
        {editUser && (
          <div className="flex gap-1 mb-4 bg-gray-100 rounded-xl p-1">
            {(['profil', 'einsaetze'] as ModalTab[]).map(tab => (
              <button
                key={tab}
                onClick={() => handleTabChange(tab)}
                className={`flex-1 py-1.5 rounded-lg text-sm font-medium transition-all ${
                  modalTab === tab
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                {tab === 'profil' ? 'Profil' : 'Einsätze'}
              </button>
            ))}
          </div>
        )}

        {/* Profil Tab */}
        {modalTab === 'profil' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium text-gray-700 mb-1.5 block">Vorname *</label>
                <input type="text" value={form.firstName}
                  onChange={e => setForm({ ...form, firstName: e.target.value })}
                  placeholder="Max" className={inputCls} />
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700 mb-1.5 block">Nachname</label>
                <input type="text" value={form.lastName}
                  onChange={e => setForm({ ...form, lastName: e.target.value })}
                  placeholder="Mustermann" className={inputCls} />
              </div>
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700 mb-1.5 block">E-Mail *</label>
              <input type="email" value={form.email}
                onChange={e => setForm({ ...form, email: e.target.value })}
                placeholder="max@club.de" disabled={!!editUser}
                className={inputCls + (editUser ? ' bg-gray-50 text-gray-400' : '')} />
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700 mb-1.5 block">Telefon</label>
              <input type="tel" value={form.phone}
                onChange={e => setForm({ ...form, phone: e.target.value })}
                placeholder="+49 170 1234567" className={inputCls} />
            </div>

            {!editUser && (
              <div>
                <label className="text-sm font-medium text-gray-700 mb-1.5 block">Passwort *</label>
                <input type="password" value={form.password}
                  onChange={e => setForm({ ...form, password: e.target.value })}
                  placeholder="Mindestens 6 Zeichen" className={inputCls} />
              </div>
            )}

            {/* Anstellungsart */}
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1.5 block">Anstellungsart</label>
              <div className="flex gap-2">
                {(['MINIJOB', 'FEST'] as EmploymentType[]).map(type => (
                  <button key={type} onClick={() => setForm({ ...form, employmentType: type })}
                    className={`flex-1 py-2 rounded-xl text-sm font-medium transition-all border ${
                      form.employmentType === type
                        ? type === 'FEST'
                          ? 'bg-green-600 text-white border-green-600'
                          : 'bg-blue-500 text-white border-blue-500'
                        : 'bg-white border-gray-200 text-gray-600 hover:border-gray-400'
                    }`}>
                    {type}
                  </button>
                ))}
              </div>
            </div>

            {/* Min / Max */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium text-gray-700 mb-1.5 block">Min Schichten/Wo</label>
                <input type="number" min="0" max="7" value={form.minShiftsPerWeek}
                  onChange={e => setForm({ ...form, minShiftsPerWeek: e.target.value })}
                  placeholder={form.employmentType === 'FEST' ? '3' : '—'}
                  className={inputCls} />
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700 mb-1.5 block">Max Schichten/Wo</label>
                <input type="number" min="0" max="7" value={form.maxShiftsPerWeek}
                  onChange={e => setForm({ ...form, maxShiftsPerWeek: e.target.value })}
                  placeholder={form.employmentType === 'MINIJOB' ? '2' : '5'}
                  className={inputCls} />
              </div>
            </div>

            {/* Wochenend-Präferenz */}
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1.5 block">Wochenend-Präferenz</label>
              <select value={form.weekendPreference}
                onChange={e => setForm({ ...form, weekendPreference: e.target.value as WeekendPreference })}
                className={inputCls}>
                {(Object.entries(WEEKEND_PREF_LABELS) as [WeekendPreference, string][]).map(([val, label]) => (
                  <option key={val} value={val}>{label}</option>
                ))}
              </select>
            </div>

            {/* Status */}
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1.5 block">Status</label>
              <div className="flex gap-2 flex-wrap">
                {['Aktiv', 'Krank', 'Urlaub', 'Inaktiv'].map(s => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setForm({ ...form, status: s, statusFrom: '', statusUntil: '' });
                      if (s === 'Krank' || s === 'Urlaub') setShowDatePicker(true);
                    }}
                    className={`px-4 py-2 rounded-xl text-sm font-semibold border transition-all ${
                      form.status === s
                        ? s === 'Aktiv'  ? 'bg-green-600 text-white border-green-600'
                        : s === 'Krank'  ? 'bg-red-600 text-white border-red-600'
                        : s === 'Urlaub' ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-gray-600 text-white border-gray-600'
                        : 'bg-white border-gray-200 text-gray-600 hover:border-gray-400'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {needsDateRange && (
              <div
                className="flex items-center justify-between p-3 rounded-xl border-2 border-dashed cursor-pointer hover:bg-gray-50 transition-colors"
                style={{ borderColor: form.statusFrom ? '#e62233' : '#d1d5db' }}
                onClick={() => setShowDatePicker(true)}
              >
                <div>
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
                    Zeitraum <span className="text-red-500">*</span>
                  </p>
                  {form.statusFrom && form.statusUntil ? (
                    <p className="text-sm font-bold text-gray-900">
                      {new Date(form.statusFrom + 'T00:00:00').toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                      {' '}–{' '}
                      {new Date(form.statusUntil + 'T00:00:00').toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                    </p>
                  ) : (
                    <p className="text-sm text-gray-400">Datum auswählen…</p>
                  )}
                </div>
                <svg className="w-5 h-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              </div>
            )}
          </div>
        )}

        {/* Einsätze Tab */}
        {modalTab === 'einsaetze' && (
          <EinsaetzeTab
            userId={editUser?.id ?? ''}
            upcomingShifts={upcomingShifts}
            isLoading={isLoadingShifts}
          />
        )}
      </Modal>

      {/* DateRange Picker Modal */}
      {showDatePicker && (
        <DateRangePicker
          startDate={form.statusFrom || null}
          endDate={form.statusUntil || null}
          label={`Zeitraum für „${form.status}"`}
          onConfirm={(from, until) => {
            setForm(f => ({ ...f, statusFrom: from, statusUntil: until }));
            setShowDatePicker(false);
          }}
          onClose={() => setShowDatePicker(false)}
        />
      )}

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Mitarbeiter löschen"
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => setDeleteTarget(null)}>
              Abbrechen
            </Button>
            <Button
              className="flex-1 !bg-red-600 hover:!bg-red-700"
              onClick={confirmDelete}
            >
              Löschen
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <p className="text-gray-700">
            Bist du sicher, dass du{' '}
            <span className="font-semibold">
              {deleteTarget ? [deleteTarget.firstName, deleteTarget.lastName].filter(Boolean).join(' ') || deleteTarget.email : ''}
            </span>{' '}
            löschen möchtest?
          </p>
          <p className="text-sm text-gray-500">
            Alle bestehenden Plan-Zuweisungen dieses Mitarbeiters werden entfernt.
          </p>
        </div>
      </Modal>
    </div>
  );
}

// ─── Einsätze Tab Component ───────────────────────────────────────────────────

interface EinsaetzeTabProps {
  userId: string;
  upcomingShifts: UpcomingAssignment[];
  isLoading: boolean;
}

const BAR_GROUP_LABELS: Record<string, string> = Object.fromEntries(
  BAR_GROUPS.map(g => [g.key, g.label])
);

function getStartTime(rowKey: string, dayIndex: number): string {
  const row = getRowMeta(rowKey);
  if (!row) return '—';
  const t = row.startTimes[dayIndex];
  return t ?? '—';
}

function formatShiftDate(weekStart: string, dayIndex: number): string {
  const d = new Date(weekStart + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + dayIndex);
  return new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' }).format(d);
}

function EinsaetzeTab({ upcomingShifts, isLoading }: EinsaetzeTabProps) {
  if (isLoading) {
    return (
      <div className="flex justify-center py-8">
        <LoadingSpinner size="md" text="Lade Einsätze..." />
      </div>
    );
  }

  if (upcomingShifts.length === 0) {
    return (
      <div className="text-center py-8 text-gray-400 text-sm">
        Keine kommenden Einsätze gefunden
      </div>
    );
  }

  // Sort by weekStart + dayIndex
  const sorted = [...upcomingShifts].sort((a, b) => {
    const da = a.weekStart + String(a.dayIndex).padStart(1, '0');
    const db = b.weekStart + String(b.dayIndex).padStart(1, '0');
    return da.localeCompare(db);
  });

  const todayStr = new Date().toISOString().split('T')[0];

  return (
    <div className="space-y-2">
      {sorted.map((shift, idx) => {
        const shiftDate = new Date(shift.weekStart + 'T00:00:00Z');
        shiftDate.setUTCDate(shiftDate.getUTCDate() + shift.dayIndex);
        const dateStr = shiftDate.toISOString().split('T')[0];
        const isPast = dateStr < todayStr;
        const row = getRowMeta(shift.rowKey);
        const startTime = getStartTime(shift.rowKey, shift.dayIndex);
        const barLabel = BAR_GROUP_LABELS[shift.barGroup] ?? shift.barGroup;
        const colleagues = shift.colleagues
          .map(c => c.firstName)
          .filter(Boolean)
          .join(', ');

        return (
          <div
            key={idx}
            className={`flex items-start gap-3 p-3 rounded-xl border ${
              isPast
                ? 'bg-gray-50 border-gray-100 opacity-60'
                : 'bg-white border-gray-100'
            }`}
          >
            <div className={`flex-shrink-0 text-center min-w-[48px] py-1 px-2 rounded-lg ${
              isPast ? 'bg-gray-100' : 'bg-[rgba(230,34,51,0.08)]'
            }`}>
              <span className={`text-xs font-semibold block ${isPast ? 'text-gray-400' : 'text-[#e62233]'}`}>
                {DAY_NAMES[shift.dayIndex] ?? ''}
              </span>
              <span className={`text-[10px] ${isPast ? 'text-gray-400' : 'text-gray-600'}`}>
                {formatShiftDate(shift.weekStart, shift.dayIndex).split(' ').slice(1).join(' ')}
              </span>
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-medium text-gray-900 text-sm">{barLabel}</span>
                {row && (
                  <span className="text-xs text-gray-500">{row.label}</span>
                )}
                {startTime !== '—' && (
                  <span className="text-xs bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded-md">{startTime}</span>
                )}
              </div>
              {colleagues && (
                <p className="text-xs text-gray-400 mt-0.5 truncate">mit {colleagues}</p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
