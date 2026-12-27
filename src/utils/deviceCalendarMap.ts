import type { CalendarEvent } from '@/types/calendar';

// Wydarzenia z kalendarzy telefonu (2026-12-19, services/deviceCalendar.ts) → CalendarEvent. Czysta funkcja (testy).
// expo-calendar na Androidzie zwraca instancje z CalendarContract: początek/koniec jako ISO w UTC. Z godziną → czas
// lokalny telefonu; całodniowe → data UTC (Android zapisuje je jako północ UTC), koniec EXCLUSIVE (−1 ms → ostatni dzień).
// Id `dev-<event>-<start>`: wydarzenie cykliczne ma jedno id dla wszystkich powtórzeń. Tylko do odczytu (eventEditor).

export interface DeviceEventLike {
  id: string;
  title?: string | null;
  notes?: string | null;
  startDate: string | Date;
  endDate: string | Date;
  allDay: boolean;
  status?: string;
}

const pad = (n: number) => String(n).padStart(2, '0');
const localYmd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const localHm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

export const isDeviceEvent = (e: { id: string }) => e.id.startsWith('dev-');

export function mapDeviceEvent(e: DeviceEventLike, color?: string): CalendarEvent | null {
  if (e.status === 'canceled' || e.status === 'cancelled') return null;
  const s = new Date(e.startDate);
  const en = new Date(e.endDate);
  if (Number.isNaN(s.getTime())) return null;
  const hasEnd = !Number.isNaN(en.getTime()) && en.getTime() > s.getTime();
  const base = {
    id: `dev-${e.id}-${s.getTime()}`,
    title: (e.title ?? '').trim() || '(bez tytułu)',
    ...(e.notes ? { description: e.notes } : {}),
    priority: 'normal' as CalendarEvent['priority'],
    ...(color ? { color } : {}),
    createdAt: s.toISOString(),
  };
  if (e.allDay) {
    const date = s.toISOString().slice(0, 10);
    const last = hasEnd ? new Date(en.getTime() - 1).toISOString().slice(0, 10) : date;
    return { ...base, date, allDay: true, ...(last > date ? { endDate: last } : {}) };
  }
  const date = localYmd(s);
  const endDay = hasEnd ? localYmd(en) : date;
  return { ...base, date, allDay: false, startTime: localHm(s), ...(hasEnd ? { endTime: localHm(en) } : {}), ...(endDay > date ? { endDate: endDay } : {}) };
}

/**
 * Kalendarze zaznaczane same przy pierwszej zgodzie (2026-12-20: domyślnie nic nie było zaznaczone, więc zmiany
 * w kalendarzu „Rodzina” dalej nie trafiały do Pracy). Wszystkie poza świętami i urodzinami (appka ma własne święta,
 * urodziny dublowałyby się co rok).
 */
export function autoPickCalendars(list: { id: string; title: string; owner?: string }[]): string[] {
  const skip = /holiday|#contacts|birthday|urodzin|święt|swiet|imieniny|feiertag/i;
  return list.filter((k) => !skip.test(`${k.title} ${k.owner ?? ''} ${k.id}`)).map((k) => k.id);
}

const dupKey = (e: CalendarEvent) => `${e.date}|${e.endDate ?? ''}|${e.startTime ?? ''}|${e.endTime ?? e.startTime ?? ''}|${(e.title ?? '').trim().toLowerCase().replace(/\s+/g, ' ')}`;

/** Bez wydarzeń, które już przyszły z Google (ten sam kalendarz Google bywa też na liście telefonu) i bez dubli między kalendarzami. */
export function withoutDuplicates(device: CalendarEvent[], google: CalendarEvent[]): CalendarEvent[] {
  const seen = new Set(google.map(dupKey));
  const out: CalendarEvent[] = [];
  for (const e of device) {
    const k = dupKey(e);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(e);
  }
  return out;
}
