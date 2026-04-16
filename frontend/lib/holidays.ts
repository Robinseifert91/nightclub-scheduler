/**
 * Bayern Feiertagslogik (Frontend-Duplikat für Header-Icons ohne API-Roundtrip)
 */

function getEasterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31) - 1;
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month, day));
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

function toKey(date: Date): string {
  return date.toISOString().split('T')[0];
}

function toUTCDate(date: Date): Date {
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
}

export function getHolidayMap(year: number): Map<string, string> {
  const map = new Map<string, string>();
  const easter = getEasterSunday(year);

  const fixed: [number, number, string][] = [
    [1, 1, 'Neujahr'],
    [1, 6, 'Heilige Drei Könige'],
    [5, 1, 'Tag der Arbeit'],
    [8, 15, 'Mariä Himmelfahrt'],
    [10, 3, 'Tag der Deutschen Einheit'],
    [11, 1, 'Allerheiligen'],
    [12, 25, '1. Weihnachtstag'],
    [12, 26, '2. Weihnachtstag'],
  ];
  for (const [month, day, name] of fixed) {
    map.set(toKey(new Date(Date.UTC(year, month - 1, day))), name);
  }

  map.set(toKey(addDays(easter, -2)), 'Karfreitag');
  map.set(toKey(addDays(easter, 1)), 'Ostermontag');
  map.set(toKey(addDays(easter, 39)), 'Christi Himmelfahrt');
  map.set(toKey(addDays(easter, 50)), 'Pfingstmontag');
  map.set(toKey(addDays(easter, 60)), 'Fronleichnam');

  return map;
}

/** Gibt true zurück wenn der nächste Tag ein Bayern-Feiertag ist */
export function isPreHoliday(date: Date): boolean {
  const utc = toUTCDate(date);
  const nextDay = addDays(utc, 1);
  const map = getHolidayMap(nextDay.getUTCFullYear());
  return map.has(toKey(nextDay));
}

/** Gibt den Feiertagsnamen zurück wenn date selbst ein Bayern-Feiertag ist */
export function getHolidayName(date: Date): string | null {
  const utc = toUTCDate(date);
  const map = getHolidayMap(utc.getUTCFullYear());
  return map.get(toKey(utc)) ?? null;
}

/** Name des Feiertags am nächsten Tag (für Vorfeiertags-Tooltip) */
export function getNextHolidayName(date: Date): string | null {
  const utc = toUTCDate(date);
  const nextDay = addDays(utc, 1);
  return getHolidayName(nextDay);
}
