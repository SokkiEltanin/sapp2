import type { Employer } from '@/types/work';

// Netto ↔ brutto i status studenta (2026-12-02, user: "w pracodawcy ustawić stałą wypłatę netto lub brutto i żeby
// rozumiał, że student — z datą zakończenia studiów"). Przybliżenie polskich zasad 2026, miesięcznie:
//  - umowa o pracę: ZUS pracownika 13,71% (emerytalna 9,76 + rentowa 1,5 + chorobowa 2,45), zdrowotna 9% od
//    (brutto − ZUS), koszty 250 zł, PIT 12% − 300 zł (PIT-2); do 26. urodzin PIT 0 (ulga dla młodych).
//  - zlecenie: student do 26 lat → bez ZUS, zdrowotnej i PIT (netto = brutto). Poza tym ZUS 13,71% (z chorobową),
//    zdrowotna 9%, koszty 20%, PIT 12% bez kwoty zmniejszającej; do 26 lat PIT 0.
// Status studenta kończy się datą `studentUntil` albo 26. urodzinami (co pierwsze). Data urodzenia z profilu —
// rejestrowana przez profileStore (`setPayBirthDate`), żeby czyste funkcje stawki jej nie przekazywały.
// Stopy na 2027 bez zmian (sprawdzone 31.12.2026: 13,71% / 9% / 12% i 32% / 300 zł / 250 zł).
// UWAGA: od 2026-12-07 NIC tego nie używa — user usunął brutto/netto z formularza pracy, stawka idzie z wypłat.
// Testy: __tests__/payCalc.test.ts.

export type Contract = 'uop' | 'zlecenie';
export interface PayStatus { under26: boolean; student: boolean }

let birthDateRef: string | null = null;
export const setPayBirthDate = (b: string | null | undefined) => { birthDateRef = b ?? null; };
export const getPayBirthDate = () => birthDateRef;

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** 26. urodziny (YYYY-MM-DD) albo null. */
export function turns26(birth: string | null | undefined): string | null {
  if (!birth || !/^\d{4}-\d{2}-\d{2}$/.test(birth)) return null;
  return `${Number(birth.slice(0, 4)) + 26}${birth.slice(4)}`;
}

export function payStatus(at: Date, birth: string | null | undefined, studentUntil?: string | null): PayStatus {
  const day = ymd(at);
  const t26 = turns26(birth);
  const under26 = !!t26 && day < t26;
  const student = !!studentUntil && day <= studentUntil.slice(0, 10) && (!t26 || day < t26);
  return { under26, student };
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export interface NetBreakdown { gross: number; zus: number; health: number; pit: number; net: number }

export function netFromGross(gross: number, contract: Contract, st: PayStatus): NetBreakdown {
  if (!(gross > 0)) return { gross: 0, zus: 0, health: 0, pit: 0, net: 0 };
  if (contract === 'zlecenie' && st.student) return { gross, zus: 0, health: 0, pit: 0, net: gross };
  const zus = r2(gross * 0.1371);
  const health = r2((gross - zus) * 0.09);
  const kup = contract === 'uop' ? 250 : (gross - zus) * 0.2;
  const base = Math.max(0, Math.round(gross - zus - kup));
  const pit = st.under26 ? 0 : Math.max(0, Math.round(base * 0.12 - (contract === 'uop' ? 300 : 0)));
  return { gross, zus, health, pit, net: r2(gross - zus - health - pit) };
}

/** Brutto, które daje dane netto (wyszukiwanie po groszach). */
export function grossFromNet(net: number, contract: Contract, st: PayStatus): number {
  if (!(net > 0)) return 0;
  let lo = net, hi = net * 2;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (netFromGross(mid, contract, st).net < net) lo = mid; else hi = mid;
  }
  return Math.round(hi * 100) / 100;
}

/** Netto miesięcznie z pensji pracodawcy (kwota wpisana jako netto albo brutto) na dany dzień. */
export function employerNet(e: Pick<Employer, 'monthlySalary' | 'salaryBasis' | 'contract' | 'studentUntil'>, at: Date = new Date(), birth: string | null = birthDateRef): number {
  if (e.salaryBasis !== 'brutto') return e.monthlySalary;
  return netFromGross(e.monthlySalary, e.contract ?? 'uop', payStatus(at, birth, e.studentUntil)).net;
}

export interface PayChange { date: string; why: string; netBefore: number; netAfter: number }
/** Najbliższe zmiany wypłaty netto (koniec studiów, 26. urodziny) — tylko te, które coś zmieniają. */
export function upcomingPayChanges(e: Pick<Employer, 'monthlySalary' | 'salaryBasis' | 'contract' | 'studentUntil'>, now: Date = new Date(), birth: string | null = birthDateRef): PayChange[] {
  const today = ymd(now);
  const cands: { date: string; why: string }[] = [];
  if (e.studentUntil && e.studentUntil.slice(0, 10) >= today) cands.push({ date: e.studentUntil.slice(0, 10), why: 'koniec studiów' });
  const t26 = turns26(birth);
  if (t26 && t26 > today) cands.push({ date: t26, why: '26. urodziny' });
  const out: PayChange[] = [];
  for (const c of cands.sort((a, b) => a.date.localeCompare(b.date))) {
    const d = new Date(`${c.date}T12:00:00`);
    const before = employerNet(e, new Date(d.getTime() - 86400000), birth);
    const after = employerNet(e, new Date(d.getTime() + 86400000), birth);
    if (Math.abs(before - after) >= 1) out.push({ date: c.date, why: c.why, netBefore: before, netAfter: after });
  }
  return out;
}
