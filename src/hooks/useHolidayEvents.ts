import { useMemo } from 'react';
import { useTagPrefsStore } from '@/store/tagPrefsStore';
import { holidayEvents } from '@/utils/holidays';
import type { CalendarEvent } from '@/types/calendar';

/** Święta (rok poprzedni…następny) wg trybu z Ustawień → Kalendarz. Do łączenia z wydarzeniami kalendarza. */
export function useHolidayEvents(): CalendarEvent[] {
  const mode = useTagPrefsStore((s) => s.holidays);
  const y = new Date().getFullYear();
  return useMemo(() => holidayEvents(mode, y - 1, y + 1), [mode, y]);
}
