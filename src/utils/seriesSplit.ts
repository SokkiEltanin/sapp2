import type { CalendarEvent } from '@/types/calendar';
import { buildEventBody, dayDiff as diff, localTz, seriesPatch, seriesTimeMoved, type EventInput, type GCalEvent } from '@/utils/googleCalendarMap';
import { ymd } from '@/utils/date';

// „To i następne” w serii Google (2026-12-28). Google nie ma na to jednego zapytania: stara seria kończy się przed tym dniem,
// a od tego dnia powstaje nowa z tą samą regułą powtarzania. Tu sama treść zapytań; kolejność i cofanie: googleCalendarService.
type When = { dateTime?: string; date?: string; timeZone?: string };
export interface GMaster extends Omit<GCalEvent, 'start' | 'end'> {
  start: When; end: When;
  recurrence?: string[];
  eventType?: string;
  organizer?: { self?: boolean };
  [k: string]: unknown;
}
const COPY = ['summary', 'description', 'location', 'colorId', 'attendees', 'reminders', 'transparency', 'visibility', 'guestsCanModify', 'guestsCanInviteOthers', 'guestsCanSeeOtherGuests', 'extendedProperties', 'source'];
const WD = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const noon = (d: string) => new Date(`${d}T12:00:00`);
const shift = (d: string, n: number) => { const x = noon(d); x.setDate(x.getDate() + n); return ymd(x); };
const utc = (d: Date) => d.toISOString().replace(/[-:]|\.\d+/g, '');
const isRule = (l: string) => l.startsWith('RRULE:');
const parts = (l: string) => l.slice(6).split(';').map((p) => p.split('=') as [string, string]);
const get = (p: [string, string][], k: string) => p.find((x) => x[0] === k)?.[1];
const join = (p: [string, string][]) => `RRULE:${p.map((x) => x.join('=')).join(';')}`;

/** Dzień wydarzenia w czasie telefonu. */
export const whenDay = (w: When): string => (w.date ? w.date : ymd(new Date(w.dateTime!)));
const sameStart = (a: When, b: When) => (a.date ? a.date === b.date : !!b.dateTime && new Date(a.dateTime!).getTime() === new Date(b.dateTime).getTime());
export const isFirst = (m: GMaster, original: When): boolean => sameStart(m.start, original);

/** Serię da się podzielić: moja, zwykłe wydarzenie, jedna reguła i bez ręcznie dopisanych dat. */
export const canSplit = (m: GMaster): boolean =>
  (!m.organizer || m.organizer.self === true) && (!m.eventType || m.eventType === 'default')
  && (m.recurrence ?? []).filter(isRule).length === 1 && !(m.recurrence ?? []).some((l) => /^(RDATE|EXRULE)/.test(l));
/** Seria „N razy”: nowa dostaje tyle, ile zostało, więc trzeba policzyć minione. */
export const hasCount = (m: GMaster): boolean => (m.recurrence ?? []).some((l) => isRule(l) && !!get(parts(l), 'COUNT'));

/** Reguła starej serii: koniec tuż przed `original`. */
export function endBefore(m: GMaster, original: When): string[] {
  const until = original.date ? shift(original.date, -1).replace(/-/g, '') : utc(new Date(new Date(original.dateTime!).getTime() - 1000));
  return (m.recurrence ?? []).map((l) => (isRule(l) ? join([...parts(l).filter(([k]) => k !== 'COUNT' && k !== 'UNTIL'), ['UNTIL', until]]) : l));
}

/** Reguła na nowy dzień; null = nie da się (np. „pon, śr, pt” albo „drugi wtorek miesiąca”). */
function moveRule(p: [string, string][], from: string, to: string): [string, string][] | null {
  if (from === to) return p;
  const by = p.filter(([k]) => k.startsWith('BY'));
  if (!by.length) return p;
  if (by.length > 1) return null;
  const [k, v] = by[0], freq = get(p, 'FREQ');
  if (freq === 'WEEKLY' && k === 'BYDAY' && v === WD[noon(from).getDay()]) return p.map((x) => (x[0] === k ? [k, WD[noon(to).getDay()]] : x));
  if (freq === 'MONTHLY' && k === 'BYMONTHDAY' && v === String(Number(from.slice(8)))) return p.map((x) => (x[0] === k ? [k, String(Number(to.slice(8)))] : x));
  return null;
}

/**
 * Treść serii od tego dnia. `original` = dzień i godzina z reguły (samo wydarzenie mogło być przesunięte), `past` = ile było przed nim.
 * Nieruszone pola biorą wartości z serii. null = nowego dnia nie da się zapisać w regule.
 */
export function followingBody(before: CalendarEvent, e: EventInput, m: GMaster, original: When, past = 0, tz = localTz()): Record<string, unknown> | null {
  const day0 = before.date.slice(0, 10), from = whenDay(original), to = e.date === day0 ? from : e.date;
  const spanMoved = (e.endDate ?? e.date) !== shift(before.endDate ?? day0, diff(day0, e.date));
  const timeMoved = seriesTimeMoved({ ...before, date: e.date, endDate: before.endDate ? shift(before.endDate, diff(day0, e.date)) : undefined }, e);
  const body: Record<string, unknown> = {};
  for (const k of COPY) if (m[k] !== undefined) body[k] = m[k];
  Object.assign(body, seriesPatch(before, e));

  if (original.date) {
    const len = spanMoved ? diff(e.date, e.endDate ?? e.date) + 1 : diff(m.start.date!, m.end.date!);
    body.start = { date: to };
    body.end = { date: shift(to, len) };
  } else if (timeMoved || to !== from) {
    const days = e.endDate && e.endDate > e.date ? diff(e.date, e.endDate) : 0;
    const b = buildEventBody({ ...e, date: to, endDate: days ? shift(to, days) : undefined }, tz);
    body.start = b.start; body.end = b.end;
  } else {
    const len = new Date(m.end.dateTime!).getTime() - new Date(m.start.dateTime!).getTime();
    const zone = m.start.timeZone ?? tz;
    body.start = { dateTime: original.dateTime, timeZone: zone };
    body.end = { dateTime: new Date(new Date(original.dateTime!).getTime() + len).toISOString(), timeZone: m.end.timeZone ?? zone };
  }

  const moved = timeMoved || to !== from;
  const rules: string[] = [];
  for (const l of m.recurrence ?? []) {
    if (!isRule(l)) { if (!moved) rules.push(l); continue; } // wyjątki mają stare dni i godziny
    const p = moveRule(parts(l), from, to);
    if (!p) return null;
    rules.push(join(p.map(([k, v]) => {
      if (k === 'COUNT') return [k, String(Math.max(1, Number(v) - past))];
      // Koniec serii o starej godzinie uciąłby ostatnie wydarzenie przesunięte na później → koniec tego dnia.
      if (k === 'UNTIL' && moved && /T\d{6}Z$/.test(v)) {
        const last = shift(ymd(new Date(v.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/, '$1-$2-$3T$4:$5:$6Z'))), Math.max(0, diff(from, to)));
        return [k, utc(new Date(`${last}T23:59:59`))];
      }
      if (k === 'UNTIL' && moved && /^\d{8}$/.test(v)) return [k, shift(`${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6)}`, Math.max(0, diff(from, to))).replace(/-/g, '')];
      return [k, v];
    })));
  }
  body.recurrence = rules;
  return body;
}
