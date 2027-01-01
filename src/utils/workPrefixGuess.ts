import type { CalendarEvent } from '@/types/calendar';
import type { Employer } from '@/types/work';
import { hasShiftTimes, isLeaveEvent, isWorkEvent, shiftHours, titleTimeRange, uniqueShifts } from './workEvents';

// Prefiks pracy podpowiedziany z kalendarza (2026-12-20, user o telefonie dziewczyny: zmiany „SPHINX 12:00-17:00 5H
// 34 ZŁ/H” widać w kalendarzu appki, a Praca ich nie łapie i nawet nie proponuje). Kandydat = pierwsze słowo tytułu
// wydarzeń z godzinami, które powtarza się w oknie −120…+60 dni i nie liczy się jeszcze jako praca żadnego
// pracodawcy. Wyżej te z godzinami w tytule (typowy zapis zmiany). Ekran Pracy: podpowiedź, gdy nic nie łapie;
// Edytuj: chipy pod „Prefiks / tag”.

export interface PrefixGuess {
  prefix: string;   // jak w kalendarzu, np. „SPHINX”, „[JD]”
  count: number;    // ile wydarzeń (bez dubli) w oknie
  hours: number;    // ich godziny razem
}

const DAYS_BACK = 120;
const DAYS_FORWARD = 60;
const MIN_COUNT = 3;

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const shift = (now: Date, days: number) => ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + days));

/** Pierwsze słowo tytułu jako prefiks: „SPHINX”, „[JD]”, „Praca:” → „Praca”; godzina/liczba na początku = brak. */
export function titleLead(title?: string | null): string | null {
  const t = (title ?? '').replace(/^[\s\u200b-\u200f\u2060\ufeff]+/, '');
  const m = t.match(/^(\[[^\]\s]{1,16}\]|[^\s\d:.,;!?()[\]{}\-–—/|"'„”]{2,24})/);
  return m ? m[1] : null;
}

const norm = (s: string) => s.trim().toLowerCase();

/** Tylko zmiany w trybie kalendarza łapią z kalendarza (etat i „ręcznie” nie). */
const usesCalendar = (e: Employer) => e.payKind !== 'etat' && (e.workMode ?? 'calendar') === 'calendar';

/** Ile zmian łapie pracodawca w oknie podpowiedzi (0 = pora podpowiedzieć prefiks). */
export function caughtShiftsNear(events: CalendarEvent[], emp: Employer, now: Date = new Date()): number {
  const from = shift(now, -DAYS_BACK);
  const to = shift(now, DAYS_FORWARD);
  const opts = { workColor: emp.workColor, workPrefix: emp.workPrefix, shiftEdits: emp.shiftEdits, leaveOff: emp.leaveOff };
  return events.filter((e) => {
    const d = (e.date ?? '').slice(0, 10);
    return d >= from && d <= to && isWorkEvent(e, opts);
  }).length;
}

export function guessWorkPrefixes(events: CalendarEvent[], employers: Employer[], now: Date = new Date(), limit = 3): PrefixGuess[] {
  const from = shift(now, -DAYS_BACK);
  const to = shift(now, DAYS_FORWARD);
  const taken = new Set(employers.map((e) => norm(e.workPrefix ?? '')).filter(Boolean));
  const asWork = employers.filter(usesCalendar).map((e) => ({ workColor: e.workColor, workPrefix: e.workPrefix, shiftEdits: e.shiftEdits, leaveOff: e.leaveOff }));
  const timed = uniqueShifts(events.filter((e) => {
    const d = (e.date ?? '').slice(0, 10);
    return d >= from && d <= to && !e.id.startsWith('hol-') && hasShiftTimes(e) && !asWork.some((o) => isWorkEvent(e, o) || isLeaveEvent(e, o));
  }));
  const by = new Map<string, PrefixGuess & { inTitle: number }>();
  for (const e of timed) {
    const lead = titleLead(e.title);
    if (!lead) continue;
    const k = norm(lead);
    if (taken.has(k)) continue;
    const h = shiftHours(e);
    if (h < 1 || h > 16) continue; // nie zmiana: krótkie spotkanie albo coś na kilka dni
    const cur = by.get(k) ?? { prefix: lead, count: 0, hours: 0, inTitle: 0 };
    cur.count += 1;
    cur.hours += h;
    if (titleTimeRange(e.title)) cur.inTitle += 1;
    by.set(k, cur);
  }
  return [...by.values()]
    .filter((g) => g.count >= MIN_COUNT)
    .sort((a, b) => (b.inTitle > 0 ? 1 : 0) - (a.inTitle > 0 ? 1 : 0) || b.count - a.count || a.prefix.localeCompare(b.prefix))
    .slice(0, limit)
    .map(({ prefix, count, hours }) => ({ prefix, count, hours }));
}

/** Podpowiedź na ekranie Pracy: tryb kalendarza, w oknie nic nie łapie, kandydat nieodrzucony. */
export function workPrefixHint(events: CalendarEvent[], emp: Employer, employers: Employer[], now: Date = new Date()): PrefixGuess | null {
  if (!usesCalendar(emp) || emp.hidden || (emp.endDate && emp.endDate < ymd(now))) return null; // była/ukryta praca: nie podpowiadaj
  if (caughtShiftsNear(events, emp, now) > 0) return null;
  const off = new Set((emp.prefixGuessOff ?? []).map(norm));
  return guessWorkPrefixes(events, employers, now, 5).find((g) => !off.has(norm(g.prefix))) ?? null;
}

// Stawka z tytułów zmian (2026-12-20, ten sam kalendarz: „SPHINX 12:00-17:00 5H 34 ZŁ/H”) — przy braku stawki
// karta Pracy proponuje ją jako stałą (Employer.rateMode 'fixed'). „34 zł/h”, „34,50zl/h”, „34 PLN/godz.”.
const RATE_RE = /(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:[zZ][łŁlL]|[pP][lL][nN])\s*\/\s*(?:[hH]|[gG][oO][dD][zZ])/;

export function titleRate(title?: string | null): number | null {
  const m = (title ?? '').match(RATE_RE);
  if (!m) return null;
  const v = parseFloat(m[1].replace(',', '.'));
  return v >= 10 && v <= 500 ? v : null;
}

/** Najczęstsza stawka z tytułów zmian tej pracy w oknie (min. 2 zmiany z tą samą), inaczej null. */
export function rateFromShiftTitles(events: CalendarEvent[], emp: Employer, now: Date = new Date()): number | null {
  if (!usesCalendar(emp)) return null;
  const from = shift(now, -DAYS_BACK);
  const to = shift(now, DAYS_FORWARD);
  const opts = { workColor: emp.workColor, workPrefix: emp.workPrefix, shiftEdits: emp.shiftEdits, leaveOff: emp.leaveOff };
  const n = new Map<number, number>();
  for (const e of events) {
    const d = (e.date ?? '').slice(0, 10);
    if (d < from || d > to || !isWorkEvent(e, opts)) continue;
    const r = titleRate(e.title);
    if (r != null) n.set(r, (n.get(r) ?? 0) + 1);
  }
  const best = [...n.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
  return best && best[1] >= 2 ? best[0] : null;
}
