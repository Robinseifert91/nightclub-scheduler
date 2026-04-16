'use client';

import React from 'react';

interface MonthCalendarProps {
  /** YYYY-MM-DD strings for days that have assignments */
  assignmentDates: string[];
  /** Called when user clicks a day */
  onDayClick: (date: string) => void;
  /** Gray out and disable days before today */
  disablePast?: boolean;
  /** Currently selected date */
  selectedDate?: string | null;
  /** Controlled month – year */
  year: number;
  /** Controlled month – 1-based month number */
  month: number;
  onMonthChange: (year: number, month: number) => void;
}

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const MONTHS_DE = [
  'Januar','Februar','März','April','Mai','Juni',
  'Juli','August','September','Oktober','November','Dezember',
];

export default function MonthCalendar({
  assignmentDates,
  onDayClick,
  disablePast = false,
  selectedDate,
  year,
  month,
  onMonthChange,
}: MonthCalendarProps) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const todayISO = today.toISOString().split('T')[0];

  // Build calendar grid
  const firstDay = new Date(year, month - 1, 1);
  const lastDay = new Date(year, month, 0);

  // Monday-first: 0=Mo … 6=So
  const startDow = firstDay.getDay() === 0 ? 6 : firstDay.getDay() - 1;

  const assignmentSet = new Set(assignmentDates);

  const cells: (number | null)[] = [
    ...Array(startDow).fill(null),
    ...Array.from({ length: lastDay.getDate() }, (_, i) => i + 1),
  ];
  // Pad to complete last row
  while (cells.length % 7 !== 0) cells.push(null);

  function toISO(day: number) {
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  function handlePrev() {
    if (month === 1) onMonthChange(year - 1, 12);
    else onMonthChange(year, month - 1);
  }

  function handleNext() {
    if (month === 12) onMonthChange(year + 1, 1);
    else onMonthChange(year, month + 1);
  }

  const canGoPrev = !disablePast || new Date(year, month - 1, 1) > new Date(today.getFullYear(), today.getMonth(), 1);

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <button
          onClick={handlePrev}
          disabled={!canGoPrev}
          className="w-9 h-9 flex items-center justify-center rounded-xl text-white/70 hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>

        <h3 className="font-bold text-white text-base">
          {MONTHS_DE[month - 1]} {year}
        </h3>

        <button
          onClick={handleNext}
          className="w-9 h-9 flex items-center justify-center rounded-xl text-white/70 hover:bg-white/10 transition-colors"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </div>

      {/* Weekday labels */}
      <div className="grid grid-cols-7 mb-1">
        {WEEKDAYS.map(d => (
          <div key={d} className="text-center text-[11px] font-semibold text-white/35 py-1">
            {d}
          </div>
        ))}
      </div>

      {/* Days grid */}
      <div className="grid grid-cols-7 gap-y-1">
        {cells.map((day, idx) => {
          if (!day) return <div key={`empty-${idx}`} />;

          const iso = toISO(day);
          const dayDate = new Date(year, month - 1, day);
          const isPast = disablePast && dayDate < today;
          const isToday = iso === todayISO;
          const hasAssignment = assignmentSet.has(iso);
          const isSelected = iso === selectedDate;

          return (
            <button
              key={iso}
              disabled={isPast}
              onClick={() => !isPast && onDayClick(iso)}
              className={[
                'relative flex flex-col items-center justify-center h-10 w-full rounded-xl text-sm font-medium transition-all select-none',
                isPast
                  ? 'opacity-30 cursor-not-allowed text-white/40'
                  : isSelected
                  ? 'bg-[#e62233] text-white shadow-[0_0_12px_rgba(230,34,51,0.6)]'
                  : hasAssignment
                  ? 'bg-white/10 text-white hover:bg-white/20'
                  : 'text-white/60 hover:bg-white/5',
                isToday && !isSelected ? 'ring-2 ring-blue-400' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <span>{day}</span>
              {hasAssignment && !isSelected && (
                <span className="absolute bottom-1 w-1.5 h-1.5 rounded-full bg-[#e62233]" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
