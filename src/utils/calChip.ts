import type { CalendarEvent } from '@/types/calendar';

/** Krótszy tytuł do kafelka kalendarza: godziny bez ":00", "-" → "–". */
export function shortChipTitle(t: string): string {
  return t
    .replace(/(\d{1,2}):00(?!\d)/g, '$1')
    .replace(/(\d)\s*[-–—]\s*(\d)/g, '$1–$2')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Linie kafelka: „06:30–14:30” dzielimy na „06:30” / „–14:30”, gdy jest miejsce; krótkie „8–16” zostaje w jednej. */
export function chipLines(title: string, room: boolean): string[] {
  const t = shortChipTitle(title);
  const m = /^(\d{1,2}(?::\d{2})?)–(\d{1,2}(?::\d{2})?)$/.exec(t);
  if (m && t.length > 7) return room ? [m[1], `–${m[2]}`] : [`${m[1]}–`]; // bez miejsca sam początek; bez spacji, bo wtedy kafel ściska tekst (FitText) zamiast go uciąć
  return [t || title];
}

// `day` (2026-12-26): wydarzenie przez północ pokazywało drugiego dnia te same godziny („22:00 / 06:00”), jakby
// zaczynało się dopiero wtedy. Pierwszy dzień = od której, ostatni = do której, środek = cały dzień.
export function eventDayTimes(e: CalendarEvent, day?: string): { from?: string; to?: string; allDay?: boolean } {
  if (!e.startTime && !e.endTime) return { allDay: true };
  const start = e.date.slice(0, 10), end = e.endDate?.slice(0, 10);
  if (!day || !end || end <= start) return { from: e.startTime, to: e.endTime };
  if (day <= start) return { from: e.startTime };
  if (day >= end) return { to: e.endTime };
  return { allDay: true };
}

/** Kolejność wydarzeń w dniu: nocka z wczoraj („do 06:00”) stoi pierwsza, nie pod wydarzeniem o 9:00. */
export const byDayStart = (day: string) => (a: CalendarEvent, b: CalendarEvent) => {
  const at = (e: CalendarEvent) => (e.date.slice(0, 10) < day ? '' : e.startTime ?? '');
  return at(a).localeCompare(at(b));
};
