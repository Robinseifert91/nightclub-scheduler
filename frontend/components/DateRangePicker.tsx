'use client';

import React, { useState } from 'react';

interface DateRangePickerProps {
  startDate: string | null;
  endDate: string | null;
  onConfirm: (from: string, until: string) => void;
  onClose: () => void;
  label?: string;
}

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const MONTHS_DE = [
  'Januar','Februar','März','April','Mai','Juni',
  'Juli','August','September','Oktober','November','Dezember',
];

function toISO(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
}

export default function DateRangePicker({
  startDate,
  endDate,
  onConfirm,
  onClose,
  label,
}: DateRangePickerProps) {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1);

  // Selection state: first click = from, second = until
  const [selFrom, setSelFrom] = useState<string | null>(startDate);
  const [selUntil, setSelUntil] = useState<string | null>(endDate);
  const [phase, setPhase] = useState<'from' | 'until'>(startDate ? 'until' : 'from');
  const [hovered, setHovered] = useState<string | null>(null);

  const firstDay = new Date(year, month - 1, 1);
  const lastDay = new Date(year, month, 0);
  const startDow = firstDay.getDay() === 0 ? 6 : firstDay.getDay() - 1;

  const cells: (number | null)[] = [
    ...Array(startDow).fill(null),
    ...Array.from({ length: lastDay.getDate() }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  function handleDayClick(iso: string) {
    if (phase === 'from') {
      setSelFrom(iso);
      setSelUntil(null);
      setPhase('until');
    } else {
      if (selFrom && iso < selFrom) {
        setSelUntil(selFrom);
        setSelFrom(iso);
      } else {
        setSelUntil(iso);
      }
      setPhase('from');
    }
  }

  function inRange(iso: string): boolean {
    const from = selFrom;
    const until = selUntil ?? (phase === 'until' ? hovered : null);
    if (!from || !until) return false;
    const f = from < until ? from : until;
    const u = from < until ? until : from;
    return iso > f && iso < u;
  }

  function isStart(iso: string) {
    return iso === (selFrom && selUntil && selFrom > selUntil ? selUntil : selFrom);
  }
  function isEnd(iso: string) {
    const end = selUntil ?? (phase === 'until' ? hovered : null);
    return iso === (selFrom && end && selFrom > end ? selFrom : end);
  }

  function handlePrev() {
    if (month === 1) { setYear(y => y - 1); setMonth(12); }
    else setMonth(m => m - 1);
  }
  function handleNext() {
    if (month === 12) { setYear(y => y + 1); setMonth(1); }
    else setMonth(m => m + 1);
  }

  const canConfirm = !!(selFrom && selUntil);
  const todayISO = today.toISOString().split('T')[0];

  function formatDisplay(iso: string | null) {
    if (!iso) return '—';
    const [y, m, d] = iso.split('-').map(Number);
    return `${d}. ${MONTHS_DE[m - 1]} ${y}`;
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="w-full sm:w-auto sm:min-w-[360px] bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div>
            <h3 className="font-bold text-gray-900">{label ?? 'Zeitraum auswählen'}</h3>
            <p className="text-xs text-gray-500 mt-0.5">
              {phase === 'from' ? 'Startdatum auswählen' : 'Enddatum auswählen'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors"
          >
            ✕
          </button>
        </div>

        {/* Selected range display */}
        <div className="flex gap-3 px-5 py-3 bg-gray-50">
          <div className={`flex-1 text-center p-2 rounded-xl border-2 transition-colors ${
            phase === 'from' ? 'border-[#e62233] bg-red-50' : 'border-gray-200'
          }`}>
            <p className="text-[10px] uppercase font-semibold text-gray-400 mb-0.5">Von</p>
            <p className={`text-sm font-bold ${selFrom ? 'text-gray-900' : 'text-gray-300'}`}>
              {formatDisplay(selFrom)}
            </p>
          </div>
          <div className="flex items-center text-gray-400">→</div>
          <div className={`flex-1 text-center p-2 rounded-xl border-2 transition-colors ${
            phase === 'until' ? 'border-[#e62233] bg-red-50' : 'border-gray-200'
          }`}>
            <p className="text-[10px] uppercase font-semibold text-gray-400 mb-0.5">Bis</p>
            <p className={`text-sm font-bold ${selUntil ? 'text-gray-900' : 'text-gray-300'}`}>
              {formatDisplay(selUntil)}
            </p>
          </div>
        </div>

        {/* Calendar */}
        <div className="px-5 py-4">
          {/* Month nav */}
          <div className="flex items-center justify-between mb-4">
            <button
              onClick={handlePrev}
              className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 text-gray-600 transition-colors"
            >
              ‹
            </button>
            <span className="font-semibold text-gray-900 text-sm">{MONTHS_DE[month - 1]} {year}</span>
            <button
              onClick={handleNext}
              className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 text-gray-600 transition-colors"
            >
              ›
            </button>
          </div>

          {/* Weekday labels */}
          <div className="grid grid-cols-7 mb-1">
            {WEEKDAYS.map(d => (
              <div key={d} className="text-center text-[11px] font-semibold text-gray-400 py-1">{d}</div>
            ))}
          </div>

          {/* Day cells */}
          <div className="grid grid-cols-7 gap-y-1">
            {cells.map((day, idx) => {
              if (!day) return <div key={`e-${idx}`} />;
              const iso = toISO(year, month, day);
              const isToday = iso === todayISO;
              const start = isStart(iso);
              const end = isEnd(iso);
              const inR = inRange(iso);

              return (
                <button
                  key={iso}
                  onClick={() => handleDayClick(iso)}
                  onMouseEnter={() => setHovered(iso)}
                  onMouseLeave={() => setHovered(null)}
                  className={[
                    'relative h-9 w-full flex items-center justify-center text-sm font-medium transition-all select-none',
                    start || end
                      ? 'bg-[#e62233] text-white rounded-xl shadow-sm z-10'
                      : inR
                      ? 'bg-red-100 text-red-900 rounded-none'
                      : isToday
                      ? 'ring-2 ring-blue-400 rounded-xl text-gray-900 hover:bg-gray-100'
                      : 'text-gray-700 hover:bg-gray-100 rounded-xl',
                    // Range edge rounding
                    start && selUntil ? 'rounded-l-xl rounded-r-none' : '',
                    end && selFrom ? 'rounded-r-xl rounded-l-none' : '',
                  ].filter(Boolean).join(' ')}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex gap-3 px-5 py-4 border-t border-gray-100">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors"
          >
            Abbrechen
          </button>
          <button
            onClick={() => canConfirm && onConfirm(selFrom!, selUntil!)}
            disabled={!canConfirm}
            className="flex-1 py-2.5 rounded-xl bg-[#e62233] text-white text-sm font-bold disabled:opacity-40 hover:shadow-[0_0_12px_rgba(230,34,51,0.4)] transition-all"
          >
            Bestätigen
          </button>
        </div>
      </div>
    </div>
  );
}
