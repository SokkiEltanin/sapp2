import type { CalendarEvent } from '@/types/calendar';
import type { Employer } from '@/types/work';
import { addDaysISO, dailyHours, plHolidays } from './etat';
import { editedShiftHours, hasShiftTimes, isLeaveEvent, isWorkEvent, uniqueShifts } from './workEvents';

// Urlop w Pracy (2027-01-01). Jedno miejsce, które mówi, co z kalendarza jest pracą: `jobCalendar` = zmiany + dni urlopu.
// Urlop płatny wchodzi do godzin i wypłaty jak zmiana, bezpłatny nie. Cały dzień urlopu zastępuje zmianę wpisaną tego dnia
// (grafik z Google często zostaje), pół dnia dokłada się najwyżej do pełnego dnia.

export type JobMatch = Pick<Employer, 'workPrefix' | 'workColor'> & Partial<Pick<Employer, 'shiftEdits' | 'leavePaid' | 'leaveOff' | 'payKind' | 'etatFraction' | 'startDate' | 'endDate'>>;
export interface LeaveDay {
  id: string; title: string; date: string;
  hours: number;      // tyle urlopu schodzi tego dnia
  payHours: number;   // tyle wchodzi do wypłaty (0 = bezpłatny)
  days: number;       // ułamek dnia do limitu
  baseHours: number;  // z kalendarza, przed poprawką
  full: boolean; paid: boolean; off: boolean; edited: boolean;
  timed: boolean;     // ma godziny, więc da się policzyć jako zwykła zmiana
}
export type JobEvent = CalendarEvent & { leave?: LeaveDay };

/** Godziny wpisu: urlop płatny albo zmiana z poprawkami; null = nie liczy się. */
export const jobHours = (e: JobEvent, edits?: Employer['shiftEdits']) => (e.leave ? e.leave.payHours : editedShiftHours(e, edits));

const median = (xs: number[]) => { const a = [...xs].sort((x, y) => x - y); return a.length ? a[Math.floor((a.length - 1) / 2)] : 0; };
const r2 = (n: number) => Math.round(n * 100) / 100;
const min = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0); };

/** Godziny wpisane wprost: „4h”, „(4 h)”, „8:00-12:00”. Zakres bez dwukropków („urlop 10-14”, „10.02-14.02”) to daty. */
function titleLeaveHours(title: string): number | null {
  const r = title.match(/(\d{1,2}):(\d{2})\s*(?:[-–—]|do)\s*(\d{1,2}):(\d{2})/i);
  if (r) { let d = min(`${r[3]}:${r[4]}`) - min(`${r[1]}:${r[2]}`); if (d <= 0) d += 1440; return d / 60; }
  const h = title.match(/(?:^|[^\d.,])(\d{1,2}(?:[.,]\d+)?)\s*(?:h|godz)(?!\p{L}{4,})/iu);
  const v = h ? parseFloat(h[1].replace(',', '.')) : NaN;
  return v > 0 && v <= 24 ? v : null;
}

/** Dni wydarzenia; przy kilku dniach bez weekendów i świąt, chyba że jest wtedy wpisana zmiana. */
function daysOf(ev: CalendarEvent, hasShift: (d: string) => boolean): string[] {
  const from = (ev.date ?? '').slice(0, 10);
  let to = (ev.endDate ?? from).slice(0, 10);
  if (to > from && ev.startTime && ev.endTime === '00:00') to = addDaysISO(to, -1);
  if (!from) return [];
  if (to <= from) return [from];
  const out: string[] = [];
  for (let d = from, i = 0; d <= to && i < 370; d = addDaysISO(d, 1), i++) {
    const w = new Date(`${d}T12:00:00`).getDay();
    if ((w !== 0 && w !== 6 && !plHolidays(+d.slice(0, 4)).has(d)) || hasShift(d)) out.push(d);
  }
  return out;
}

function build(events: CalendarEvent[], emp: JobMatch): { work: JobEvent[]; leave: LeaveDay[] } {
  const edits = emp.shiftEdits;
  // Dwie umowy z tym samym znakiem w kalendarzu (2027-01-02): każda liczy tylko swój okres, oprócz zmian dołączonych ręcznie.
  const mine = (d: string) => !(emp.startDate && d < emp.startDate) && !(emp.endDate && d > emp.endDate);
  const shifts = uniqueShifts(events.filter((e) => isWorkEvent(e, emp) && (mine((e.date ?? '').slice(0, 10)) || edits?.[e.id]?.on)), edits);
  const found = emp.leaveOff ? [] : uniqueShifts(events.filter((e) => isLeaveEvent(e, emp)), edits);
  if (!found.length) return { work: shifts, leave: [] };

  const byDay = new Map<string, number>(); // ile godzin zmian jest danego dnia
  for (const e of shifts) { const h = editedShiftHours(e, edits) ?? 0, d = (e.date ?? '').slice(0, 10); if (h > 0) byDay.set(d, (byDay.get(d) ?? 0) + h); }
  const shiftDays = [...byDay.entries()];
  const usual = (d: string) => {
    if (emp.payKind === 'etat') return dailyHours(emp);
    const from = addDaysISO(d, -90), near = shiftDays.filter(([x]) => x >= from && x < d);
    return median((near.length >= 3 ? near : shiftDays).map(([, h]) => h)) || 8;
  };

  const leave: LeaveDay[] = [], used = new Map<string, number>(); // ułamek dnia już zajęty urlopem
  for (const ev of found) {
    const span = (ev.endDate ?? ev.date).slice(0, 10) === ev.date.slice(0, 10);
    const own = span && !ev.allDay && ev.startTime && ev.endTime ? ((min(ev.endTime) - min(ev.startTime) + 1440) % 1440) / 60 : 0;
    const said = titleLeaveHours(ev.title) ?? (own >= 2 ? own : null); // domyślna godzina z Google to nie pół dnia urlopu
    const paid = /bezp[łl]atn|unpaid/i.test(ev.title) ? false : /p[łl]atn|\bpaid/i.test(ev.title) ? true : emp.leavePaid !== false;
    for (const date of daysOf(ev, (d) => byDay.has(d))) {
      if (!mine(date)) continue;
      const ed = edits?.[`${ev.id}@${date}`] ?? edits?.[ev.id]; // poprawka jednego dnia urlopu, starsze są pod całym wydarzeniem
      const shift = byDay.get(date) ?? 0, day = shift || usual(date), base = said ?? day;
      const hours = ed?.hours ?? base, off = !!ed?.off, full = hours >= day - 0.01;
      if (!off && (used.get(date) ?? 0) >= 1) continue; // ten sam dzień wpisany drugi raz
      const days = r2(Math.min(1 - (off ? 0 : used.get(date) ?? 0), hours / day));
      if (!off) used.set(date, r2((used.get(date) ?? 0) + days));
      leave.push({
        id: ev.id, title: ev.title, date, hours, baseHours: base, days, full, paid, off, edited: !!ed && (off || ed.hours != null), timed: hasShiftTimes(ev),
        payHours: !paid || off ? 0 : full ? hours : Math.min(hours, Math.max(0, usual(date) - shift)),
      });
    }
  }
  leave.sort((a, b) => a.date.localeCompare(b.date));
  const gone = new Set(leave.filter((l) => l.full && !l.off).map((l) => l.date));
  const src = new Map(found.map((e) => [e.id, e]));
  return {
    work: [
      ...shifts.filter((e) => !gone.has((e.date ?? '').slice(0, 10)) || edits?.[e.id]?.on),
      ...leave.filter((l) => l.payHours > 0).map((l): JobEvent => ({ ...src.get(l.id)!, date: l.date, endDate: undefined, startTime: undefined, endTime: undefined, allDay: true, leave: l })),
    ],
    leave,
  };
}

// Ten sam kalendarz czyta po kilkanaście miesięcy naraz — wynik trzymany, póki nie zmieni się lista albo praca.
const memo = new WeakMap<CalendarEvent[], WeakMap<object, ReturnType<typeof build>>>();
export function jobCalendar(events: CalendarEvent[], emp: JobMatch): ReturnType<typeof build> {
  let m = memo.get(events);
  if (!m) memo.set(events, (m = new WeakMap()));
  let r = m.get(emp);
  if (!r) m.set(emp, (r = build(events, emp)));
  return r;
}

export interface LeavePeriod { id: string; from: string; to: string; days: number; paid: boolean; title: string }
export interface LeaveYear { used: number; planned: number; left: number | null; periods: LeavePeriod[] }

/** Urlop w roku: wykorzystany (z dzisiejszym), zaplanowany i ile zostało z limitu. */
export function leaveYear(events: CalendarEvent[], emp: JobMatch & Pick<Employer, 'leaveDays'>, today: string): LeaveYear {
  const list = jobCalendar(events, emp).leave.filter((l) => !l.off && l.date.startsWith(today.slice(0, 4)));
  // „Urlop bezpłatny” przy płatnym urlopie nie schodzi z puli dni; widać go w terminach.
  const sum = (xs: LeaveDay[]) => r2(xs.reduce((a, l) => a + (l.paid || emp.leavePaid === false ? l.days : 0), 0));
  const used = sum(list.filter((l) => l.date <= today)), planned = sum(list.filter((l) => l.date > today));
  const periods: LeavePeriod[] = [];
  for (const l of list) {
    const p = periods.find((x) => x.id === l.id);
    if (p) { p.to = l.date; p.days = r2(p.days + l.days); } else periods.push({ id: l.id, from: l.date, to: l.date, days: l.days, paid: l.paid, title: l.title });
  }
  return { used, planned, left: emp.leaveDays ? r2(emp.leaveDays - used - planned) : null, periods };
}

/** Co wpisać w kalendarzu: „[UABC]” i „[ABC] urlop”. */
export function leaveExamples(prefix: string): [string, string] {
  const wp = prefix.trim(), i = Math.max(0, wp.search(/[\p{L}\p{N}]/u));
  return [`${wp.slice(0, i)}U${wp.slice(i)}`, `${wp} urlop`];
}
