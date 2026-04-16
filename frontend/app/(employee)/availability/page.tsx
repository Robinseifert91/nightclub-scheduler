'use client';

import { useState, useEffect, useCallback } from 'react';
import { api } from '@/lib/api';
import { Availability, AvailabilityStatus } from '@/types';
import { toDateString } from '@/lib/utils';
import { BAR_GROUPS } from '@/lib/plan089Config';
import LoadingSpinner from '@/components/ui/LoadingSpinner';

type StatusMeta = { bg: string; text: string; label: string };

const STATUS_META: Record<AvailabilityStatus, StatusMeta> = {
  UNAVAILABLE: { bg: 'bg-red-100',   text: 'text-red-600',   label: '✗' },
  AVAILABLE:   { bg: 'bg-blue-100',  text: 'text-blue-700',  label: '✓' },
  PREFERRED:   { bg: 'bg-green-100', text: 'text-green-700', label: '★' },
};

const DAY_NAMES = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

function getMondayOfCurrentWeek(): Date {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dow = today.getDay();
  const diff = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(today);
  monday.setDate(today.getDate() + diff);
  return monday;
}

export default function AvailabilityPage() {
  const [viewDate, setViewDate] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [availabilities, setAvailabilities] = useState<Availability[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [savingDate, setSavingDate] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const year  = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const lastDay  = new Date(year, month + 1, 0);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const from = `${year}-${String(month + 1).padStart(2, '0')}-01`;
      const to   = `${year}-${String(month + 1).padStart(2, '0')}-${String(lastDay.getDate()).padStart(2, '0')}`;
      const avail = await api.availability.mine(from, to);
      setAvailabilities(avail);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }, [year, month]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadData(); }, [loadData]);

  function getAvailForDate(dateStr: string): Availability | undefined {
    return availabilities.find(a => a.date.split('T')[0] === dateStr);
  }

  async function setStatus(dateStr: string, status: AvailabilityStatus) {
    setSavingDate(dateStr);
    try {
      const existing = getAvailForDate(dateStr);
      const payload: Record<string, any> = { date: dateStr, status };
      if (status === 'PREFERRED' && existing?.preferredBar) {
        payload.preferredBar    = existing.preferredBar;
        payload.shiftPreference = existing.shiftPreference;
      }
      const updated = await api.availability.set(payload);
      setAvailabilities(prev => [
        ...prev.filter(a => a.date.split('T')[0] !== dateStr),
        updated,
      ]);
    } finally {
      setSavingDate(null);
    }
  }

  async function removeStatus(dateStr: string) {
    const existing = getAvailForDate(dateStr);
    if (!existing) return;
    setSavingDate(dateStr);
    try {
      await api.availability.delete(existing.id);
      setAvailabilities(prev => prev.filter(a => a.date.split('T')[0] !== dateStr));
    } finally {
      setSavingDate(null);
    }
  }

  async function savePreferred(dateStr: string, preferredBar: string, shiftPreference: string) {
    setSavingDate(dateStr);
    try {
      const updated = await api.availability.set({
        date: dateStr,
        status: 'PREFERRED',
        preferredBar:     preferredBar     || null,
        shiftPreference:  shiftPreference  || null,
      });
      setAvailabilities(prev => [
        ...prev.filter(a => a.date.split('T')[0] !== dateStr),
        updated,
      ]);
    } finally {
      setSavingDate(null);
    }
  }

  // Calendar grid
  const firstDayOfWeek = (firstDay.getDay() + 6) % 7; // 0=Mo…6=So
  const totalDays  = lastDay.getDate();
  const totalCells = Math.ceil((firstDayOfWeek + totalDays) / 7) * 7;
  const todayStr   = toDateString(new Date());

  // Planning week = next Monday to Saturday
  const planningMonday = getMondayOfCurrentWeek();
  planningMonday.setDate(planningMonday.getDate() + 7);
  const planningSaturday = new Date(planningMonday);
  planningSaturday.setDate(planningMonday.getDate() + 5);
  const planningMondayStr  = toDateString(planningMonday);
  const planningSaturdayStr = toDateString(planningSaturday);

  const monthLabel = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric' }).format(firstDay);
  const selAvail   = selectedDay ? getAvailForDate(selectedDay) : null;

  function isInPlanningWeek(dateStr: string): boolean {
    return dateStr >= planningMondayStr && dateStr <= planningSaturdayStr;
  }

  function handleDayClick(dateStr: string) {
    setSelectedDay(prev => (prev === dateStr ? null : dateStr));
  }

  const shortBar = selAvail?.preferredBar
    ? selAvail.preferredBar
        .replace('MBAR', 'MB').replace('BAR5', 'B5').replace('BAR4', 'B4')
        .replace('BAR1', 'B1').replace('BAUCH', 'BL').replace('GARTEN', 'G')
        .replace('SCHNAPS', 'Sch').replace('SRV', 'Srv')
    : null;

  return (
    <div className="max-w-lg mx-auto px-4 py-6">
      {/* Header */}
      <div className="mb-5">
        <h1 className="text-2xl font-bold text-white">Verfügbarkeit</h1>
        <p className="text-sm text-white/60 mt-0.5">Tippe auf einen Tag um deinen Status zu setzen</p>
      </div>

      {/* Month navigation */}
      <div className="flex items-center justify-between mb-4">
        <button
          onClick={() => { setViewDate(new Date(year, month - 1, 1)); setSelectedDay(null); }}
          className="w-10 h-10 flex items-center justify-center rounded-xl hover:bg-white/10 text-white/80 text-xl transition-colors"
        >
          ‹
        </button>
        <span className="font-semibold text-white capitalize">{monthLabel}</span>
        <button
          onClick={() => { setViewDate(new Date(year, month + 1, 1)); setSelectedDay(null); }}
          className="w-10 h-10 flex items-center justify-center rounded-xl hover:bg-white/10 text-white/80 text-xl transition-colors"
        >
          ›
        </button>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-3 mb-4 text-xs text-white/60">
        {([
          { s: 'AVAILABLE'   as AvailabilityStatus, label: 'Verfügbar'        },
          { s: 'PREFERRED'   as AvailabilityStatus, label: 'Wunsch'           },
          { s: 'UNAVAILABLE' as AvailabilityStatus, label: 'Nicht verfügbar'  },
        ]).map(({ s, label }) => (
          <div key={s} className="flex items-center gap-1.5">
            <div className={`w-4 h-4 rounded ${STATUS_META[s].bg} flex items-center justify-center text-[10px] font-bold ${STATUS_META[s].text}`}>
              {STATUS_META[s].label}
            </div>
            {label}
          </div>
        ))}
        <div className="flex items-center gap-1.5">
          <div className="w-4 h-4 rounded bg-blue-500/20 border border-blue-400/50" />
          Planungswoche
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <LoadingSpinner size="lg" />
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          {/* Day headers */}
          <div className="grid grid-cols-7 border-b border-gray-100">
            {DAY_NAMES.map((d, i) => (
              <div key={d} className={`py-2 text-center text-xs font-medium ${
                i >= 5 ? 'text-[#e62233]' : 'text-gray-500'
              }`}>
                {d}
              </div>
            ))}
          </div>

          {/* Cells */}
          <div className="grid grid-cols-7 divide-x divide-y divide-gray-50">
            {Array.from({ length: totalCells }).map((_, idx) => {
              const dayNum = idx - firstDayOfWeek + 1;
              if (dayNum < 1 || dayNum > totalDays) {
                return <div key={idx} className="aspect-square bg-gray-50/40" />;
              }

              const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
              const avail      = getAvailForDate(dateStr);
              const isSaving   = savingDate === dateStr;
              const isToday    = dateStr === todayStr;
              const isSelected = selectedDay === dateStr;
              const isPlanWeek = isInPlanningWeek(dateStr);
              const meta       = avail ? STATUS_META[avail.status] : null;

              const cellShortBar = avail?.preferredBar
                ? avail.preferredBar
                    .replace('MBAR', 'MB').replace('BAR5', 'B5').replace('BAR4', 'B4')
                    .replace('BAR1', 'B1').replace('BAUCH', 'BL').replace('GARTEN', 'G')
                    .replace('SCHNAPS', 'Sch').replace('SRV', 'Srv')
                : null;

              return (
                <button
                  key={dateStr}
                  onClick={() => handleDayClick(dateStr)}
                  disabled={isSaving}
                  className={[
                    'aspect-square flex flex-col items-center justify-center relative transition-all',
                    meta ? meta.bg : isPlanWeek ? 'bg-blue-50 hover:bg-blue-100' : 'hover:bg-gray-50',
                    isToday    ? 'ring-2 ring-inset ring-[#e62233]' : '',
                    isSelected ? 'ring-2 ring-inset ring-indigo-400' : '',
                    isPlanWeek && !meta ? 'ring-1 ring-inset ring-blue-300/50' : '',
                  ].join(' ')}
                >
                  {isSaving ? (
                    <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin opacity-40" />
                  ) : (
                    <>
                      <span className={`text-sm font-medium leading-none ${
                        isToday ? 'text-[#e62233]' :
                        meta    ? meta.text :
                        isPlanWeek ? 'text-blue-700' :
                        (idx % 7) >= 5 ? 'text-gray-400' : 'text-gray-700'
                      }`}>
                        {dayNum}
                      </span>
                      {meta && (
                        <span className={`text-[9px] font-bold leading-none mt-0.5 ${meta.text}`}>
                          {meta.label}
                        </span>
                      )}
                      {cellShortBar && avail?.status === 'PREFERRED' && (
                        <span className="text-[7px] text-green-600 leading-none mt-0.5">{cellShortBar}</span>
                      )}
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Action Panel ── */}
      {selectedDay && (
        <div className="mt-4 bg-white rounded-2xl border border-gray-200 shadow-sm p-4 fade-in">
          {/* Panel header */}
          <div className="flex items-center justify-between mb-4">
            <span className="font-semibold text-gray-900 text-sm">
              {new Intl.DateTimeFormat('de-DE', {
                weekday: 'long', day: '2-digit', month: 'long',
              }).format(new Date(selectedDay + 'T12:00:00'))}
            </span>
            <button
              onClick={() => setSelectedDay(null)}
              className="text-gray-400 hover:text-gray-600 transition-colors text-lg leading-none"
            >
              ×
            </button>
          </div>

          {/* State 1: not set or UNAVAILABLE → show "Verfügbar" */}
          {(!selAvail || selAvail.status === 'UNAVAILABLE') && (
            <div className="flex gap-2">
              <button
                onClick={() => setStatus(selectedDay, 'AVAILABLE')}
                disabled={savingDate === selectedDay}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 transition-colors disabled:opacity-40"
              >
                ✓ Verfügbar markieren
              </button>
              {selAvail?.status === 'UNAVAILABLE' && (
                <button
                  onClick={() => removeStatus(selectedDay)}
                  disabled={savingDate === selectedDay}
                  className="px-3 py-2.5 rounded-xl text-sm text-gray-400 hover:text-gray-600 border border-gray-200 hover:border-gray-400 transition-colors disabled:opacity-40"
                >
                  Entfernen
                </button>
              )}
            </div>
          )}

          {/* State 2: AVAILABLE → show "Nicht verfügbar" + "Wunsch" */}
          {selAvail?.status === 'AVAILABLE' && (
            <div className="flex gap-2">
              <button
                onClick={() => removeStatus(selectedDay)}
                disabled={savingDate === selectedDay}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium border-2 border-gray-300 text-gray-700 hover:bg-gray-50 hover:border-gray-500 transition-colors disabled:opacity-40"
              >
                ✗ Nicht verfügbar
              </button>
              <button
                onClick={() => setStatus(selectedDay, 'PREFERRED')}
                disabled={savingDate === selectedDay}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-green-600 text-white hover:bg-green-700 transition-colors disabled:opacity-40"
              >
                ★ Wunsch eintragen
              </button>
            </div>
          )}

          {/* State 3: PREFERRED → bar + shift selection */}
          {selAvail?.status === 'PREFERRED' && (
            <>
              <div className="grid grid-cols-2 gap-3 mb-3">
                {/* Bar selection */}
                <div>
                  <label className="text-xs font-medium text-gray-500 mb-1.5 block">Bar-Bereich</label>
                  <select
                    value={selAvail.preferredBar ?? ''}
                    onChange={e => savePreferred(selectedDay, e.target.value, selAvail.shiftPreference ?? '')}
                    className="w-full px-2 py-2 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-[#e62233]"
                  >
                    <option value="">Keine Präferenz</option>
                    {BAR_GROUPS.map(g => (
                      <option key={g.key} value={g.key}>{g.label}</option>
                    ))}
                  </select>
                </div>

                {/* Shift selection */}
                <div>
                  <label className="text-xs font-medium text-gray-500 mb-1.5 block">Schicht</label>
                  <div className="flex gap-1">
                    {(['', 'FR', 'SP'] as const).map(s => (
                      <button
                        key={s}
                        onClick={() => savePreferred(selectedDay, selAvail.preferredBar ?? '', s)}
                        className={`flex-1 py-2 rounded-xl text-xs font-medium transition-all border ${
                          (selAvail.shiftPreference ?? '') === s
                            ? 'bg-[#e62233] text-white border-[#e62233] shadow-[0_0_8px_rgba(230,34,51,0.5)]'
                            : 'bg-white border-gray-200 text-gray-600 hover:border-gray-400'
                        }`}
                      >
                        {s === '' ? 'Beide' : s === 'FR' ? 'Fr' : 'Sp'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Downgrade actions */}
              <div className="flex gap-2 pt-2 border-t border-gray-100">
                <button
                  onClick={() => setStatus(selectedDay, 'AVAILABLE')}
                  disabled={savingDate === selectedDay}
                  className="flex-1 py-2 rounded-xl text-xs font-medium border-2 border-blue-200 text-blue-600 hover:bg-blue-50 transition-colors disabled:opacity-40"
                >
                  Nur verfügbar (kein Wunsch)
                </button>
                <button
                  onClick={() => removeStatus(selectedDay)}
                  disabled={savingDate === selectedDay}
                  className="flex-1 py-2 rounded-xl text-xs font-medium border-2 border-gray-200 text-gray-500 hover:bg-gray-50 transition-colors disabled:opacity-40"
                >
                  Entfernen
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
