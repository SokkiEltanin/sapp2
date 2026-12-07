import type { Expense } from '@/types/finances';
import type { Employer, PayDeduction } from '@/types/work';
import { employerPaychecks } from './etat';

// Potrącenia z wypłaty (2026-12-07, user: "pakiet medyczny z LuxMedu odejmą mi od wypłaty, nie będzie osobnej
// transakcji — żeby jakoś się to liczyło"). Przy każdej wypłacie pracy (utils/etat.ts employerPaychecks) za miesiąc,
// w którym potrącenie obowiązuje, powstaje PARA wpisów z tą samą datą:
//   - wydatek "LuxMed (z wypłaty)" — stały (`fvOverride: 'fixed'`), liczy się w wydatkach, Stałych, kartach miesięcy,
//   - przychód "Wypłata — potrącone na LuxMed" — ta sama kwota (pensja przed potrąceniem = na rękę + potrącenia),
// oba z `payroll` → poza saldem konta (utils/balance.ts), bo te pieniądze nie przeszły przez konto; bilans miesiąca
// zostaje prawdziwy. Id deterministyczne (`pd_<prac>_<potr>_<mies>_x|w`) — oba urządzenia generują to samo, bez dubli.
// Hook: hooks/usePayrollDeductions.ts. Testy: __tests__/payroll.test.ts.

export const activeIn = (d: PayDeduction, month: string) => d.since <= month && (!d.until || d.until >= month);

export function payrollPlan(employers: Employer[], expenses: Expense[]): Expense[] {
  const out: Expense[] = [];
  for (const emp of employers) {
    const deds = (emp.deductions ?? []).filter((d) => d.amount > 0 && d.name.trim());
    if (!deds.length) continue;
    const seen = new Set<string>();
    for (const p of employerPaychecks(expenses, emp)) {
      if (seen.has(p.month)) continue;           // jedna wypłata na miesiąc (premia osobnym przelewem nie dubluje)
      seen.add(p.month);
      for (const d of deds) {
        if (!activeIn(d, p.month)) continue;
        const base = `pd_${emp.id}_${d.id}_${p.month}`;
        const common = { date: p.date, amount: d.amount, source: 'manual' as const, createdAt: `${p.date}T12:00:00.000Z`, updatedAt: `${p.date}T12:00:00.000Z` };
        out.push({ ...common, id: `${base}_x`, type: 'expense', note: `${d.name} (z wypłaty)`, storeName: d.name, tags: ['potrącenie'], fvOverride: 'fixed',
          payroll: { emp: emp.id, ded: d.id, month: p.month, side: 'expense' } });
        out.push({ ...common, id: `${base}_w`, type: 'income', note: `Wypłata — potrącone na ${d.name}`, tags: [], incomeCategory: 'pensja',
          payroll: { emp: emp.id, ded: d.id, month: p.month, side: 'income' } });
      }
    }
  }
  return out;
}

/** Co dodać / poprawić / usunąć, żeby wpisy z potrąceń zgadzały się z planem. Nie rusza nic poza `payroll`. */
export function payrollDiff(plan: Expense[], expenses: Expense[]): { add: Expense[]; update: { id: string; patch: Partial<Expense> }[]; remove: string[] } {
  const have = new Map(expenses.filter((e) => e.payroll).map((e) => [e.id, e]));
  const want = new Set(plan.map((e) => e.id));
  const add: Expense[] = [], update: { id: string; patch: Partial<Expense> }[] = [];
  for (const p of plan) {
    const cur = have.get(p.id);
    if (!cur) { add.push(p); continue; }
    const patch: Partial<Expense> = {};
    if (cur.amount !== p.amount) patch.amount = p.amount;
    if (cur.date !== p.date) patch.date = p.date;
    if (cur.note !== p.note) patch.note = p.note;
    if (Object.keys(patch).length) update.push({ id: p.id, patch: { ...patch, updatedAt: new Date().toISOString() } });
  }
  const remove = [...have.keys()].filter((id) => !want.has(id));
  return { add, update, remove };
}
