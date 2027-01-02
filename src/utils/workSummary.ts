import type { Expense } from '@/types/finances';
import type { CalendarEvent } from '@/types/calendar';
import type { Employer } from '@/types/work';
import { jobCalendar, jobHours, type JobMatch } from './workLeave';
import { isLeaveEvent, isWorkEvent, hasShiftTimes, uniqueShifts, shiftHours, shiftClockRange, editedShiftHours, shiftSpan, realMinutes, clockChange } from './workEvents';
import { etatMonth, isEmployerPaycheck, normHours } from './etat';
import { paycheckTargetMonth } from './paycheck';

// Port z sapp (src/utils/workSummary.ts) — zaadaptowany na `Employer` zamiast
// sapp's osobnego `WorkSettings` (patrz komentarz w src/types/work.ts: sapp2 nie
// trzyma mirrorowanego globalnego store'a, `Employer` SAM jest "ustawieniami").

export interface PayMonthRow {
  month: string;      // YYYY-MM za który jest wypłata
  amount: number;     // realna kwota wypłaty
  hours: number;      // godziny kalendarza tego miesiąca
  excluded: boolean;  // wykluczony przez usera ze średniej
  date: string;       // data wypłaty (YYYY-MM-DD)
  count: number;      // ile wypłat trafia w ten miesiąc (flaga duplikatu)
  parts: { date: string; amount: number }[]; // pojedyncze wpłaty — rok liczymy po nich (30.12 + 4.01 to dwa lata)
  id?: string;        // id wydatku-wypłaty (najnowszej za ten miesiąc)
}

// Jeden wiersz na realną wypłatę (docelowy miesiąc + kwota + godziny kalendarza tego
// miesiąca), najnowsze pierwsze.
export function computePayMonths(expenses: Expense[], events: CalendarEvent[], emp: Pick<Employer, 'workPrefix' | 'workColor' | 'excludedPayMonths'> & Partial<Pick<Employer, 'shiftEdits' | 'payTiming' | 'payKind' | 'paySenders' | 'startDate' | 'endDate' | 'etatFraction' | 'workMode' | 'hoursPerMonth'>>): PayMonthRow[] {
  const wp = (emp.workPrefix ?? '').trim();
  const wc = emp.workColor;
  const etat = emp.payKind === 'etat';
  if (!wp && !wc && !(emp.paySenders ?? []).length) return [];
  // Etat: godziny = wymiar miesiąca (dni robocze × 8 h), wypłaty po nadawcy i okresie pracy (utils/etat.ts).
  const manual = !etat && (emp as Partial<Employer>).workMode === 'manual';
  const workOnly = jobCalendar(events, emp).work;
  const hoursIn = (ym: string) => etat ? normHours(emp, ym) : manual ? ((emp as Partial<Employer>).hoursPerMonth ?? 0) : workOnly
    .filter((e) => (e.date ?? '').slice(0, 7) === ym)
    .reduce((s, e) => s + (jobHours(e, emp.shiftEdits) ?? 0), 0);
  const excluded = new Set(emp.excludedPayMonths ?? []);
  const paychecks = expenses
    .filter((e) => isEmployerPaycheck(e, emp, expenses))
    .sort((a, b) => b.date.localeCompare(a.date));
  // Dwa przelewy za jeden miesiąc (np. pensja + premia) to suma, nie sam późniejszy (2026-12-26).
  const countByMonth: Record<string, number> = {}, sumByMonth: Record<string, number> = {}, parts: Record<string, PayMonthRow['parts']> = {};
  for (const p of paychecks) { const m = paycheckTargetMonth(p, emp, paychecks); countByMonth[m] = (countByMonth[m] ?? 0) + 1; sumByMonth[m] = Math.round(((sumByMonth[m] ?? 0) + p.amount) * 100) / 100; (parts[m] ??= []).push({ date: p.date.slice(0, 10), amount: p.amount }); }
  const seen = new Set<string>();
  const rows: PayMonthRow[] = [];
  for (const p of paychecks) {
    const month = paycheckTargetMonth(p, emp, paychecks);
    if (seen.has(month)) continue;
    seen.add(month);
    rows.push({ month, amount: sumByMonth[month], hours: hoursIn(month), excluded: excluded.has(month), date: p.date.slice(0, 10), count: countByMonth[month], parts: parts[month], id: p.id });
  }
  return rows;
}

// Średnia zł/h = Σ(wliczona wypłata z godzinami) ÷ Σ(ich godziny) + suma zarobków.
export function payMonthsSummary(rows: PayMonthRow[]): { avgRate: number | null; includedCount: number; totalEarned: number } {
  let sal = 0, hrs = 0, cnt = 0, total = 0;
  for (const r of rows) {
    total += r.amount;
    if (!r.excluded && r.hours > 0) { sal += r.amount; hrs += r.hours; cnt++; }
  }
  return { avgRate: hrs > 0 ? sal / hrs : null, includedCount: cnt, totalEarned: total };
}

export interface EmployerPayMonthRow extends PayMonthRow {
  employerId: string;
  employerName: string;
  employerHidden: boolean;
}

// Łączy `computePayMonths` PER pracodawca w jedną, otagowaną listę — ekran Pracy
// filtruje po `employerId`, ukryci pracodawcy są WYŁĄCZENI z domyślnego (łącznego)
// widoku, ale ich wiersze ZOSTAJĄ w zwróconej liście (wywołujący decyduje czy pokazać).
export function computePayMonthsForEmployers(expenses: Expense[], events: CalendarEvent[], employers: Employer[]): EmployerPayMonthRow[] {
  const rows: EmployerPayMonthRow[] = [];
  for (const emp of employers) {
    const empRows = computePayMonths(expenses, events, emp);
    for (const r of empRows) rows.push({ ...r, employerId: emp.id, employerName: emp.name, employerHidden: !!emp.hidden });
  }
  return rows.sort((a, b) => b.month.localeCompare(a.month));
}

// Jak `payMonthsSummary`, ale tylko po widocznych (nie `hidden`) pracodawcach —
// domyślny widok "łącznie". `includeHidden:true` pokazuje chwilowo wszystko.
export function employerPayMonthsSummary(rows: EmployerPayMonthRow[], opts: { includeHidden?: boolean } = {}): { avgRate: number | null; includedCount: number; totalEarned: number } {
  return payMonthsSummary(opts.includeHidden ? rows : rows.filter((r) => !r.employerHidden));
}

export interface EmployerShift {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  hours: number;
  baseHours: number;   // z kalendarza, przed poprawką
  off?: boolean;       // wyłączona przez usera (zwracana tylko z withOff)
  edited?: boolean;
  leave?: 'paid' | 'unpaid'; // dzień urlopu (utils/workLeave.ts); bezpłatny ma 0 h i jest tylko na liście (withOff)
  leaveHours?: number;
  clock?: number;      // minuty dłużej/krócej przez zmianę czasu (tylko gdy ≠ 0)
  timed?: boolean;     // urlop z godzinami: można policzyć jako zmianę (shiftEdits `on`)
  added?: boolean;     // nie pasuje do koloru/prefiksu, dołączona ręcznie (shiftEdits `on`)
}

// Pojedyncze zmiany danego pracodawcy w danym miesiącu ("mini-kalendarz jak
// pracowałem i ile zarobiłem").
export function shiftsForEmployerInMonth(events: CalendarEvent[], emp: JobMatch, ym: string, opts: { withOff?: boolean } = {}): EmployerShift[] {
  if (!(emp.workPrefix ?? '').trim() && !emp.workColor) return [];
  const cal = jobCalendar(events, emp);
  const leave = cal.leave.filter((l) => l.date.slice(0, 7) === ym && (opts.withOff || l.payHours > 0)).map((l): EmployerShift => ({
    id: l.id, title: l.title, date: l.date, startTime: '', endTime: '', hours: l.payHours, leaveHours: l.hours, baseHours: l.baseHours,
    off: l.off, edited: l.edited, leave: l.paid ? 'paid' : 'unpaid', timed: l.timed,
  }));
  return cal.work.filter((e) => !e.leave && (e.date ?? '').slice(0, 7) === ym)
    .map((e): EmployerShift => {
      const r = shiftClockRange(e);
      const ed = emp.shiftEdits?.[e.id];
      const base = shiftHours(e);
      return {
        id: e.id, title: e.title ?? '', date: (e.date ?? '').slice(0, 10),
        startTime: r?.start ?? e.startTime ?? '', endTime: r?.end ?? e.endTime ?? '',
        hours: ed?.off ? 0 : ed?.hours ?? base, baseHours: base, off: !!ed?.off, edited: !!ed && (ed.off || ed.hours != null),
        ...(ed?.on ? { added: true } : {}),
        ...(ed?.hours == null && clockChange(e) ? { clock: clockChange(e) } : {}),
      };
    })
    .concat(leave)
    .filter((x) => opts.withOff || !x.off)
    .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
}

/**
 * Inne wydarzenia z godzinami w miesiącu, które NIE liczą się jako praca (2026-12-19, user: „z listopada w ogóle
 * nie łapie, złapało 5 godzin”): widać, co appka w ogóle widzi w kalendarzu — zmiany zapisane innym tytułem albo
 * kolorem można dołączyć („Licz jako pracę” → shiftEdits `on`). Pusta lista = tych zmian nie ma w kalendarzach,
 * które appka czyta (Google + wybrane kalendarze telefonu). Bez dubli z już liczonymi zmianami.
 */
export function otherTimedEventsInMonth(events: CalendarEvent[], emp: JobMatch, ym: string): EmployerShift[] {
  const opts = emp;
  const inMonth = events.filter((e) => (e.date ?? '').slice(0, 7) === ym && !e.id.startsWith('hol-') && hasShiftTimes(e) && !isLeaveEvent(e, opts));
  const key = (e: CalendarEvent) => `${(e.date ?? '').slice(0, 10)}|${e.startTime ?? ''}|${e.endTime ?? ''}|${(e.title ?? '').trim().toLowerCase().replace(/\s+/g, ' ')}`;
  const workKeys = new Set(inMonth.filter((e) => isWorkEvent(e, opts)).map(key));
  return uniqueShifts(inMonth.filter((e) => !isWorkEvent(e, opts) && !workKeys.has(key(e))))
    .map((e) => {
      const r = shiftClockRange(e);
      const h = shiftHours(e);
      return { id: e.id, title: e.title ?? '', date: (e.date ?? '').slice(0, 10), startTime: r?.start ?? e.startTime ?? '', endTime: r?.end ?? e.endTime ?? '', hours: h, baseHours: h };
    })
    .filter((x) => x.hours > 0)
    .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
}

export interface WorkHistoryRow {
  month: string;         // YYYY-MM
  hours: number;         // przepracowane (bieżący miesiąc: do dziś)
  shifts: number;        // liczba zmian z kalendarza (0 w trybie ręcznym/etat)
  pay: number | null;    // wypłata ZA ten miesiąc (null = jeszcze nie wpłynęła)
  rate: number | null;   // pay ÷ hours
  current: boolean;      // bieżący, niepełny miesiąc
}

// Porównanie miesięcy (2026-12-17, user: „porównanie godzin z poprzednich miesięcy, ile przepracowanych,
// jaka wypłata”): od najstarszego miesiąca z danymi (zmiana albo wypłata) do bieżącego, max `limit`,
// najstarszy pierwszy. Godziny jak w stawce: kalendarz z poprawkami (shiftEdits), etat = wymiar, ręczne = hoursPerMonth.
export function workHistory(expenses: Expense[], events: CalendarEvent[], emp: Employer, now: Date = new Date(), limit = 12): WorkHistoryRow[] {
  const pad = (n: number) => String(n).padStart(2, '0');
  const curYm = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
  const today = `${curYm}-${pad(now.getDate())}`;
  const yd = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yesterday = `${yd.getFullYear()}-${pad(yd.getMonth() + 1)}-${pad(yd.getDate())}`;
  const etat = emp.payKind === 'etat';
  const manual = !etat && emp.workMode === 'manual';
  const pays = new Map(computePayMonths(expenses, events, emp).map((r) => [r.month, r.amount]));
  const wp = (emp.workPrefix ?? '').trim().toLowerCase();
  const work = !etat && !manual && (wp || emp.workColor)
    ? jobCalendar(events, emp).work.filter((e) => (e.date ?? '').slice(0, 10) <= today)
    : [];
  const byMonth = new Map<string, { h: number; n: number }>();
  for (const e of work) {
    let h = jobHours(e, emp.shiftEdits);
    if (h == null) continue;
    // Dzisiejsza zmiana i nocka z wczoraj: tylko to, co już minęło (jak licznik na żywo w workMonthProgress).
    const d = (e.date ?? '').slice(0, 10);
    if (!e.leave && (d === today || d === yesterday)) {
      const sp = shiftSpan(e);
      const nowMin = now.getHours() * 60 + now.getMinutes() + (d === yesterday ? 1440 : 0);
      if (d === today && (!sp || nowMin <= sp.start)) continue;
      if (sp) h = Math.min(h, realMinutes(d, sp.start, nowMin) / 60);
    }
    const ym = (e.date ?? '').slice(0, 7);
    const cur = byMonth.get(ym) ?? { h: 0, n: 0 };
    cur.h += h; if (!e.leave) cur.n += 1;
    byMonth.set(ym, cur);
  }
  const months = [...byMonth.keys(), ...pays.keys()].filter((m) => m <= curYm).sort();
  let start = months[0] ?? curYm;
  if (emp.startDate && emp.startDate.slice(0, 7) > start) start = emp.startDate.slice(0, 7);
  // Praca zakończona: historia do końca umowy (albo ostatniej wypłaty), nie do dziś — dalej były miesiące, których nie było.
  const endYm = emp.endDate && emp.endDate < today ? [emp.endDate.slice(0, 7), months[months.length - 1] ?? ''].sort().pop()! : curYm;
  const rows: WorkHistoryRow[] = [];
  let [y, m] = start.split('-').map(Number);
  while (true) {
    const ym = `${y}-${pad(m)}`;
    if (ym > curYm || ym > endYm) break;
    const cal = byMonth.get(ym);
    const hours = etat ? (ym === curYm ? Math.round(etatMonth(emp, expenses, now).hoursDone * 10) / 10 : normHours(emp, ym)) : manual ? (emp.hoursPerMonth ?? 0) : cal?.h ?? 0;
    const pay = pays.get(ym) ?? null;
    rows.push({ month: ym, hours, shifts: cal?.n ?? 0, pay, // Wypłata za bieżący miesiąc przyszła przed jego końcem: godziny są dopiero „do dziś”, stawka wyszłaby zawyżona.
      rate: pay != null && hours > 0 && !(ym === curYm && (cal || etat)) ? pay / hours : null, current: ym === curYm });
    m += 1; if (m > 12) { m = 1; y += 1; }
  }
  return rows.slice(-limit);
}
