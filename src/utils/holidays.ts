import type { CalendarEvent } from '@/types/calendar';

// Święta w kalendarzu (2026-12-18, user: „dodać święta, bo dużo osób korzysta, i w ustawieniach kalendarza
// zrobić im widoczność”). Liczone lokalnie (bez sieci): stałe daty + ruchome od Wielkanocy. Tryb w
// Ustawieniach → Kalendarz (store/tagPrefsStore `holidays`): 'off' ukryte / 'free' dni wolne / 'all' + okazje.
// Wydarzenia mają id `hol-…` — tylko do odczytu (services/eventEditor.ts ich nie otwiera).
export type HolidayMode = 'off' | 'free' | 'all';
export type HolidayKind = 'off' | 'obs';
export interface Holiday { date: string; name: string; kind: HolidayKind }

export const HOLIDAY_COLOR_OFF = '#D9534F';
export const HOLIDAY_COLOR_OBS = '#8E7CC3';

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Wielkanoc (kalendarz gregoriański, algorytm Meeusa/Jonesa/Butchera). */
export function easter(year: number): Date {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

const FIXED: [number, number, string, HolidayKind][] = [
  [1, 1, 'Nowy Rok', 'off'],
  [1, 6, 'Trzech Króli', 'off'],
  [1, 21, 'Dzień Babci', 'obs'],
  [1, 22, 'Dzień Dziadka', 'obs'],
  [2, 14, 'Walentynki', 'obs'],
  [3, 8, 'Dzień Kobiet', 'obs'],
  [4, 1, 'Prima aprilis', 'obs'],
  [5, 1, 'Święto Pracy', 'off'],
  [5, 3, 'Święto Konstytucji 3 Maja', 'off'],
  [5, 26, 'Dzień Matki', 'obs'],
  [6, 1, 'Dzień Dziecka', 'obs'],
  [6, 23, 'Dzień Ojca', 'obs'],
  [8, 15, 'Wniebowzięcie NMP', 'off'],
  [11, 1, 'Wszystkich Świętych', 'off'],
  [11, 11, 'Święto Niepodległości', 'off'],
  [11, 29, 'Andrzejki', 'obs'],
  [12, 6, 'Mikołajki', 'obs'],
  [12, 25, 'Boże Narodzenie', 'off'],
  [12, 26, 'Drugi dzień świąt', 'off'],
  [12, 31, 'Sylwester', 'obs'],
];

const EASTER_REL: [number, string, HolidayKind][] = [
  [-52, 'Tłusty czwartek', 'obs'],
  [0, 'Wielkanoc', 'off'],
  [1, 'Poniedziałek Wielkanocny', 'off'],
  [49, 'Zielone Świątki', 'off'],
  [60, 'Boże Ciało', 'off'],
];

/** Polskie święta i okazje w danym roku, posortowane po dacie. */
export function polishHolidays(year: number): Holiday[] {
  const out: Holiday[] = FIXED.map(([m, d, name, kind]) => ({ date: `${year}-${pad(m)}-${pad(d)}`, name, kind }));
  // Wigilia — dzień wolny od 2025 (wcześniej zwykły dzień, ale i tak „okazja”).
  out.push({ date: `${year}-12-24`, name: 'Wigilia', kind: year >= 2025 ? 'off' : 'obs' });
  const e = easter(year);
  for (const [off, name, kind] of EASTER_REL) {
    out.push({ date: iso(new Date(e.getFullYear(), e.getMonth(), e.getDate() + off)), name, kind });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** Święta jako wydarzenia kalendarza (całodniowe, tylko do odczytu) dla lat [from, to]. */
export function holidayEvents(mode: HolidayMode, fromYear: number, toYear: number): CalendarEvent[] {
  if (mode === 'off') return [];
  const out: CalendarEvent[] = [];
  for (let y = fromYear; y <= toYear; y++) {
    for (const h of polishHolidays(y)) {
      if (mode === 'free' && h.kind !== 'off') continue;
      out.push({
        id: `hol-${h.kind}-${h.date}`,
        title: h.name,
        description: h.kind === 'off' ? 'Dzień wolny od pracy' : undefined,
        date: h.date,
        allDay: true,
        priority: 'normal',
        color: h.kind === 'off' ? HOLIDAY_COLOR_OFF : HOLIDAY_COLOR_OBS,
        createdAt: `${y}-01-01T00:00:00.000Z`,
      } as CalendarEvent);
    }
  }
  return out;
}

export const isHolidayEvent = (e: { id: string }) => e.id.startsWith('hol-');
export const isDayOffHoliday = (e: { id: string }) => e.id.startsWith('hol-off-');
