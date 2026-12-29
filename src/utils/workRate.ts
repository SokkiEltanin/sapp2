import type { Expense } from '@/types/finances';
import type { CalendarEvent } from '@/types/calendar';
import type { Employer } from '@/types/work';
import { isWorkEvent, uniqueShifts, shiftMinutes, editedShiftHours } from './workEvents';
import { paycheckTargetMonth } from './paycheck';
import { isEtat, etatMonth, isEmployerPaycheck } from './etat';

// Statyczny odpowiednik sapp's `useWorkEarnings.ts`'s `perSecond` — TA SAMA kolejność
// pierwszeństwa (nadpisanie stawki → średnia napędzana wypłatami → potwierdzone
// miesiące → nadpisanie godzin/poprzedni miesiąc → ręczny tryb), ale zwraca zł/h, nie
// zł/s, i bez żywego tickera/aktywnej zmiany/`setInterval` (patrz src/types/work.ts —
// świadomie nieportowane, osobna, większa funkcja).
const pad = (n: number) => String(n).padStart(2, '0');
const ymOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;

/** Stała stawka wpisana przez usera (Employer.rateMode 'fixed'), inaczej null — wtedy stawka z wypłat. */
export function fixedHourlyRate(emp: Pick<Employer, 'rateMode' | 'hourlyRate' | 'payKind'>): number | null {
  if (emp.payKind === 'etat' || emp.rateMode !== 'fixed') return null;
  return emp.hourlyRate != null && Number.isFinite(emp.hourlyRate) && emp.hourlyRate > 0 ? emp.hourlyRate : null;
}

export interface WorkRateResult {
  rate: number | null; // zł/h
  monthWorkHours: number; // godziny tego (częściowego) miesiąca, do teraz
  salaryUsed: number;
  isCalendarMode: boolean;
}

// 2026-12-07 (user: "formularz okropny, nie wiem jak to się liczy — wypłata ma się liczyć z wpływu z Finansów,
// godziny z kalendarza albo ręcznie; brutto/netto wywalamy"): JEDNA reguła, bez ukrytych nadpisań:
//   stawka = Σ wypłat (wpływy: szablon / prefiks / tag, utils/etat.ts isEmployerPaycheck) ÷ Σ godzin miesięcy,
//   ZA które były (kalendarz z prefiksem albo ręczne `hoursPerMonth`), bez miesięcy z `excludedPayMonths`.
// Brak wypłat albo godzin → brak stawki (nic nie zgaduje z umowy). Stare `rateOverride`/`salaryOverride`/
// `hoursOverride`/`confirmedMonths`/`monthlySalary` są ignorowane.
export function computeWorkRate(emp: Employer, events: CalendarEvent[], expenses: Expense[], now: Date = new Date()): WorkRateResult {
  // Etat: stawka informacyjna = pensja ÷ wymiar godzin miesiąca (utils/etat.ts).
  if (isEtat(emp)) {
    const m = etatMonth(emp, expenses, now);
    return { rate: m.rate, monthWorkHours: m.hoursDone, salaryUsed: m.salary, isCalendarMode: false };
  }
  const isCalendarMode = emp.workMode !== 'manual' && !!(emp.workColor || emp.workPrefix?.trim());
  const wp = emp.workPrefix?.trim().toLowerCase();
  const workEvents = isCalendarMode ? uniqueShifts(events.filter((e) => isWorkEvent(e, { workColor: emp.workColor, workPrefix: wp, shiftEdits: emp.shiftEdits })), emp.shiftEdits) : [];
  const hoursForMonth = (ym: string) => (isCalendarMode
    ? workEvents.filter((e) => (e.date ?? '').slice(0, 7) === ym).reduce((s, e) => s + (editedShiftHours(e, emp.shiftEdits) ?? 0), 0)
    : emp.hoursPerMonth > 0 ? emp.hoursPerMonth : 0);
  const monthStart = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`;
  const monthWorkHours = workEvents.filter((e) => (e.date ?? '').slice(0, 10) >= monthStart).reduce((s, e) => s + (editedShiftHours(e, emp.shiftEdits) ?? 0), 0);

  const paychecks = expenses.filter((e) => isEmployerPaycheck(e, emp, expenses)).sort((a, b) => b.date.localeCompare(a.date));
  const sums = new Map<string, number>(); // kilka przelewów za jeden miesiąc = suma
  for (const p of paychecks) { const m = paycheckTargetMonth(p, emp, paychecks); sums.set(m, (sums.get(m) ?? 0) + p.amount); }
  const salaryUsed = paychecks[0] ? sums.get(paycheckTargetMonth(paychecks[0], emp, paychecks))! : 0;
  const excluded = new Set(emp.excludedPayMonths ?? []);
  const seen = new Set<string>();
  let totS = 0, totH = 0;
  for (const p of paychecks) {
    const tm = paycheckTargetMonth(p, emp, paychecks);
    if (seen.has(tm) || excluded.has(tm)) continue;
    seen.add(tm);
    const h = hoursForMonth(tm);
    if (h > 0) { totS += sums.get(tm)!; totH += h; }
  }
  // Stała stawka (2026-12-19) wygrywa z wyliczoną; godziny i wypłaty liczone jak zawsze (historia, średnia obok).
  return { rate: fixedHourlyRate(emp) ?? (totH > 0 ? totS / totH : null), monthWorkHours, salaryUsed, isCalendarMode };
}
