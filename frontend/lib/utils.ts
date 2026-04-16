import { AvailabilityStatus, ScheduleStatus, SwapStatus } from '@/types';

export function getWeekDates(weekStart: Date): Date[] {
  const dates: Date[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + i);
    dates.push(d);
  }
  return dates;
}

export function getMondayOfWeek(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function getWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export function formatDate(date: string | Date, format: 'short' | 'long' | 'day' = 'short'): string {
  const d = typeof date === 'string' ? new Date(date) : date;

  switch (format) {
    case 'long':
      return new Intl.DateTimeFormat('de-DE', {
        weekday: 'long', day: '2-digit', month: 'long', year: 'numeric',
      }).format(d);
    case 'day':
      return new Intl.DateTimeFormat('de-DE', {
        weekday: 'short', day: '2-digit', month: '2-digit',
      }).format(d);
    default:
      return new Intl.DateTimeFormat('de-DE', {
        day: '2-digit', month: '2-digit', year: 'numeric',
      }).format(d);
  }
}

export function toDateString(date: Date): string {
  return date.toISOString().split('T')[0];
}

export function isWeekend(date: Date): boolean {
  const day = date.getDay();
  return day === 0 || day === 5 || day === 6; // Fri, Sat, Sun
}

export function getAvailabilityColor(status: AvailabilityStatus | undefined): string {
  switch (status) {
    case 'PREFERRED':
      return 'bg-green-100 text-green-800 border-green-300';
    case 'AVAILABLE':
      return 'bg-blue-100 text-blue-800 border-blue-300';
    case 'UNAVAILABLE':
      return 'bg-red-100 text-red-800 border-red-300';
    default:
      return 'bg-gray-100 text-gray-500 border-gray-200';
  }
}

export function getAvailabilityLabel(status: AvailabilityStatus | undefined): string {
  switch (status) {
    case 'PREFERRED':
      return 'Bevorzugt';
    case 'AVAILABLE':
      return 'Verfügbar';
    case 'UNAVAILABLE':
      return 'Nicht verfügbar';
    default:
      return 'Keine Angabe';
  }
}

export function getScheduleStatusColor(status: ScheduleStatus): string {
  switch (status) {
    case 'PUBLISHED':
      return 'bg-green-100 text-green-800';
    case 'DRAFT':
      return 'bg-yellow-100 text-yellow-800';
    case 'ARCHIVED':
      return 'bg-gray-100 text-gray-600';
  }
}

export function getScheduleStatusLabel(status: ScheduleStatus): string {
  switch (status) {
    case 'PUBLISHED':
      return 'Veröffentlicht';
    case 'DRAFT':
      return 'Entwurf';
    case 'ARCHIVED':
      return 'Archiviert';
  }
}

export function getSwapStatusColor(status: SwapStatus): string {
  switch (status) {
    case 'PENDING':
      return 'bg-yellow-100 text-yellow-800';
    case 'APPROVED':
      return 'bg-green-100 text-green-800';
    case 'REJECTED':
      return 'bg-red-100 text-red-800';
    case 'CANCELLED':
      return 'bg-gray-100 text-gray-600';
  }
}

export function getSwapStatusLabel(status: SwapStatus): string {
  switch (status) {
    case 'PENDING':
      return 'Ausstehend';
    case 'APPROVED':
      return 'Genehmigt';
    case 'REJECTED':
      return 'Abgelehnt';
    case 'CANCELLED':
      return 'Storniert';
  }
}

export function getScoreColor(score: number | null | undefined): string {
  if (score === null || score === undefined) return 'text-gray-400';
  if (score >= 80) return 'text-green-600';
  if (score >= 60) return 'text-yellow-600';
  return 'text-red-600';
}

export function getScoreBg(score: number | null | undefined): string {
  if (score === null || score === undefined) return 'bg-gray-100';
  if (score >= 80) return 'bg-green-100';
  if (score >= 60) return 'bg-yellow-100';
  return 'bg-red-100';
}

export function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(' ');
}
