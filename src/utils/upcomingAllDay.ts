import type { CalendarEvent } from '@/types/calendar';

/** Wydarzenie całodniowe w „Najbliższych” (2026-12-28): dzień, pod którym stoi, i czy trwa od wcześniej. null = minęło albo ma godzinę. */
export function upcomingAllDay(e: CalendarEvent, today: string): { day: string; running: boolean } | null {
  if (e.startTime) return null;
  const start = (e.date || '').slice(0, 10);
  if (!start || (e.endDate || start).slice(0, 10) < today) return null;
  return start < today ? { day: today, running: true } : { day: start, running: false };
}
