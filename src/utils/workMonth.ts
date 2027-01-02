import type { Expense } from '@/types/finances';
import type { CalendarEvent } from '@/types/calendar';
import type { Employer } from '@/types/work';
import { computeWorkRate } from './workRate';
import { shiftsForEmployerInMonth } from './workSummary';
import { paycheckTargetMonth } from './paycheck';
import { isEtat, etatMonth, isEmployerPaycheck, employerPaychecks, etatSalary } from './etat';

/** Stała pensja przy godzinach z kalendarza/ręcznie (Employer.rateMode 'salary', 2026-12-22, user: „na umowie o pracę
 *  wypłata co miesiąc jest taka sama, niezależnie od godzin”): mediana ≤3 ostatnich wypłat, inaczej null. */
export function fixedSalary(emp: Employer, expenses: Expense[]): number | null {
  if (isEtat(emp) || emp.rateMode !== 'salary') return null;
  const a = etatSalary(emp, employerPaychecks(expenses, emp)).amount;
  return a > 0 ? a : null;
}

// Kafel "Praca" w Finansach (2026-11-11, user: "więcej info w kafelku pracy może
// ile wypłaty przyszłej oraz ile godzin przepracowanych z ilu oraz ile średnio na
// h wychodzi"). Jedno czyste miejsce, żeby kafel nie liczył niczego sam:
//   • hoursDone / hoursPlanned — zmiany tego miesiąca z kalendarza: ile już
//     MINĘŁO (trwająca zmiana liczy się częściowo) z ilu w ogóle zaplanowanych,
//   • rate — ta sama stawka co wszędzie (`computeWorkRate`, bez drugiej definicji),
//   • nextPay — NAJBLIŻSZA wypłata, której jeszcze nie ma w historii. Pensja idzie
//     z dołu, więc na początku miesiąca to zwykle jeszcze wypłata ZA POPRZEDNI
//     (gdy jej nie zaksięgowano), a po jej wpłynięciu — prognoza za bieżący
//     (wszystkie zaplanowane godziny × stawka).
// Tryb ręczny (bez kalendarza) nie zna zmian → godziny null, wypłata = pensja.
const pad = (n: number) => String(n).padStart(2, '0');
const ymOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;

function at(date: string, hhmm: string): Date | null {
  const [y, m, d] = date.split('-').map(Number);
  const [h, mi] = hhmm.split(':').map(Number);
  if (!y || !m || !d || Number.isNaN(h) || Number.isNaN(mi)) return null;
  return new Date(y, m - 1, d, h, mi);
}

export interface WorkMonthProgress {
  rate: number | null;
  hoursDone: number | null;
  hoursPlanned: number | null;
  nextPay: { month: string; amount: number; date?: string } | null;
  isCalendarMode: boolean;
  earned?: number;   // etat: zarobione w tym miesiącu do teraz
  /** Trwająca teraz zmiana (2026-12-17, user: „jak jestem w pracy, licznik powinien doliczać na żywo”). */
  live?: { doneH: number; hours: number; end: Date } | null;
}

/** Koniec zmiany na zegarze: nocka 22–6 w noc zmiany czasu też kończy się o 6 (2027-01-02). */
const wallEnd = (start: Date, hours: number) => { const d = new Date(start); d.setMinutes(d.getMinutes() + Math.round(hours * 60)); return d; };

export function workMonthProgress(emp: Employer, events: CalendarEvent[], expenses: Expense[], now: Date = new Date()): WorkMonthProgress {
  if (isEtat(emp)) {
    const m = etatMonth(emp, expenses, now);
    return { rate: m.rate, hoursDone: m.hoursDone, hoursPlanned: m.hoursTotal, isCalendarMode: false, earned: m.earned,
      nextPay: m.nextPay ? { month: m.nextPay.month, amount: m.nextPay.amount, date: m.nextPay.date } : null };
  }
  const wr = computeWorkRate(emp, events, expenses, now);
  const ym = ymOf(now);
  if (!wr.isCalendarMode) {
    // Godziny ręcznie: plan = `hoursPerMonth`, wypłata ≈ stawka z wpływów × plan.
    const planned = emp.hoursPerMonth > 0 ? emp.hoursPerMonth : null;
    const amount = fixedSalary(emp, expenses) ?? (wr.rate != null && planned ? wr.rate * planned : wr.salaryUsed);
    // Praca zakończona: najwyżej jedna wypłata za ostatni miesiąc, jeśli jeszcze nie przyszła (do 45 dni po końcu).
    const today = `${ym}-${pad(now.getDate())}`;
    if (emp.endDate && emp.endDate < today) {
      const last = emp.endDate.slice(0, 7);
      const since = (now.getTime() - new Date(`${emp.endDate}T12:00:00`).getTime()) / 86400000;
      const waits = since <= 45 && !employerPaychecks(expenses, emp).some((p) => p.month === last);
      return { rate: wr.rate, hoursDone: null, hoursPlanned: last === ym ? planned : null, nextPay: amount > 0 && waits ? { month: last, amount } : null, isCalendarMode: false };
    }
    // Za który miesiąc (2026-12-31): 5 stycznia bez wypłaty za grudzień to dalej „za grudzień”; opłacony bieżący = następny.
    const paid = new Set(employerPaychecks(expenses, emp).map((p) => p.month));
    const shift = (n: number) => ymOf(new Date(now.getFullYear(), now.getMonth() + n, 1));
    const late = paid.size > 0 && !paid.has(shift(-1)) && (!emp.startDate || emp.startDate.slice(0, 7) <= shift(-1)) && (emp.payTiming !== 'same' || now.getDate() <= 10);
    const month = late ? shift(-1) : paid.has(ym) ? shift(1) : ym;
    return { rate: wr.rate, hoursDone: null, hoursPlanned: planned, nextPay: amount > 0 ? { month, amount } : null, isCalendarMode: false };
  }

  const shifts = shiftsForEmployerInMonth(events, emp, ym);
  let hoursDone = 0;
  let hoursPlanned = 0;
  let live: WorkMonthProgress['live'] = null;
  for (const sh of shifts) {
    hoursPlanned += sh.hours;
    const start = sh.startTime ? at(sh.date, sh.startTime) : null;
    if (!start) {
      // Bez godzin (całodniowa z ręcznie wpisanym czasem w tytule nie dała zakresu)
      // — liczy się jako przepracowana, gdy dzień już minął.
      if (sh.date < `${ym}-${pad(now.getDate())}` || (sh.leave && sh.date === `${ym}-${pad(now.getDate())}`)) hoursDone += sh.hours;
      continue;
    }
    const elapsed = (now.getTime() - start.getTime()) / 3_600_000;
    hoursDone += Math.min(sh.hours, Math.max(0, elapsed));
    const end = wallEnd(start, sh.hours);
    if (elapsed > 0 && now < end) live = { doneH: Math.min(elapsed, sh.hours), hours: sh.hours, end };
  }

  // Nocka z ostatniego dnia miesiąca: po północy 1. trwa dalej, a jest w poprzednim miesiącu (2026-12-26).
  if (!live && now.getDate() === 1) {
    const y = ymOf(new Date(now.getFullYear(), now.getMonth(), 0));
    for (const sh of shiftsForEmployerInMonth(events, emp, y)) {
      const start = sh.startTime ? at(sh.date, sh.startTime) : null;
      const el = start ? (now.getTime() - start.getTime()) / 3_600_000 : -1;
      const end = start && wallEnd(start, sh.hours);
      if (end && el > 0 && now < end) live = { doneH: Math.min(el, sh.hours), hours: sh.hours, end };
    }
  }

  // Stała pensja: miesiąc wypłaty jak niżej, kwota = pensja (godziny nie zmieniają kwoty); stawka tylko informacyjnie.
  const salary = fixedSalary(emp, expenses);
  const rate = salary != null ? (wr.rate ?? (hoursPlanned > 0 ? salary / hoursPlanned : null)) : wr.rate;
  let nextPay: WorkMonthProgress['nextPay'] = null;
  if ((rate != null && rate > 0) || salary != null) {
    const r = rate ?? 0; // stała pensja: kwota nie zależy od godzin, także gdy grafik jeszcze nie wpisany
    const planned = (h: number) => h > 0 || (salary != null && !(emp.endDate && emp.endDate.slice(0, 7) < ym));
    const paychecks = expenses.filter((e) => isEmployerPaycheck(e, emp, expenses));
    const paidMonths = new Set(paychecks.map((p) => paycheckTargetMonth(p, emp, paychecks)));
    const prevYm = ymOf(new Date(now.getFullYear(), now.getMonth() - 1, 1));
    const prevHours = shiftsForEmployerInMonth(events, emp, prevYm).reduce((s, x) => s + x.hours, 0);
    // Tylko gdy wypłaty w ogóle są księgowane (≥1 w historii) — inaczej każdy
    // poprzedni miesiąc wyglądałby na "niewypłacony" na zawsze.
    // Następny miesiąc: godziny z kalendarza, bez nich jak w tym.
    const following = () => {
      const nYm = ymOf(new Date(now.getFullYear(), now.getMonth() + 1, 1));
      const nH = shiftsForEmployerInMonth(events, emp, nYm).reduce((a, x) => a + x.hours, 0) || hoursPlanned;
      if (planned(nH)) nextPay = { month: nYm, amount: nH * r };
    };
    if (emp.payTiming === 'same') {
      // wypłata za bieżący miesiąc (utils/paycheck.ts): póki ten miesiąc nie wpłynął — za ten; po wpływie — za
      // następny (godziny z kalendarza następnego miesiąca, bez nich jak w tym). Wcześniej po wpływie null →
      // kafel „brak stawki” mimo stawki (user 2026-12-22).
      if (paychecks.length > 0 && prevHours > 0 && !paidMonths.has(prevYm) && now.getDate() <= 10) nextPay = { month: prevYm, amount: prevHours * r }; // spóźniona
      else if (!paidMonths.has(ym)) { if (planned(hoursPlanned)) nextPay = { month: ym, amount: hoursPlanned * r }; }
      else following();
    } else if (paychecks.length > 0 && prevHours > 0 && !paidMonths.has(prevYm)) {
      nextPay = { month: prevYm, amount: prevHours * r };
    } else if (paidMonths.has(ym)) {
      following(); // opłacony przed czasem (31. zamiast 1.)
    } else if (planned(hoursPlanned)) {
      nextPay = { month: ym, amount: hoursPlanned * r };
    }
  }

  if (salary != null && nextPay) nextPay = { ...nextPay, amount: salary };
  return { rate, hoursDone, hoursPlanned, nextPay, isCalendarMode: true, live };
}

// Najbliższe zmiany (ekran Praca, 2026-11-12 — CLAUDE.md zasada 10: dane na
// górze). Bieżący + następny miesiąc, tylko te, które jeszcze się nie skończyły.
export function upcomingShifts(
  emp: Employer, events: CalendarEvent[], now: Date = new Date(), limit = 3,
): { id: string; date: string; startTime: string; endTime: string; hours: number }[] {
  const ym = ymOf(now);
  const next = ymOf(new Date(now.getFullYear(), now.getMonth() + 1, 1));
  return [...shiftsForEmployerInMonth(events, emp, ym), ...shiftsForEmployerInMonth(events, emp, next)]
    .filter((sh) => {
      if (sh.leave) return false; // urlop ma własną kartę
      const start = sh.startTime ? at(sh.date, sh.startTime) : null;
      if (!start) return sh.date >= `${ym}-${pad(now.getDate())}`;
      return start.getTime() + sh.hours * 3_600_000 > now.getTime();
    })
    .slice(0, limit);
}

// Kolejne miesiące (2026-12-15, user: „widać, ile godzin w następnym miesiącu, o ile już wpisane
// i złapało z kalendarza”). Bieżący + `count - 1` następnych: godziny i zmiany z kalendarza, prognoza
// = godziny × stawka (null bez stawki). Miesiące bez zmian zostają (0 h) — UI pisze „jeszcze nic”.
/** Bieżący + 12 następnych = tyle, ile appka pobiera z kalendarza (rok w przód, googleCalendarService.fetchEvents). */
export const WORK_MONTHS_AHEAD = 13;
/** Miesiące widoczne od razu; dalsze po „Pokaż więcej miesięcy” (2026-12-29, user: „tyle miesięcy w przód, ile łapie praca”). */
export const WORK_MONTHS_SHOWN = 2;

export function workMonthsAhead(
  emp: Employer, events: CalendarEvent[], rate: number | null, now: Date = new Date(), count = 3, salary: number | null = null,
): { month: string; hours: number; shifts: number; leave: number; pay: number | null }[] {
  const out: ReturnType<typeof workMonthsAhead> = [];
  for (let i = 0; i < count; i++) {
    const ym = ymOf(new Date(now.getFullYear(), now.getMonth() + i, 1));
    const sh = shiftsForEmployerInMonth(events, emp, ym);
    const hours = sh.reduce((s, x) => s + x.hours, 0);
    out.push({ month: ym, hours, shifts: sh.filter((x) => !x.leave).length, leave: sh.filter((x) => x.leave).length, pay: salary != null && hours > 0 ? salary : rate != null && rate > 0 && hours > 0 ? hours * rate : null });
  }
  return out;
}
