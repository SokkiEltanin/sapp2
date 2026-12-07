import { payrollPlan, payrollDiff } from '@/utils/payroll';
import { accountBalance } from '@/utils/balance';
import { fvSplitOf } from '@/utils/fixedVariable';
import { detectPaySources, employerPaychecks } from '@/utils/etat';
import type { Expense } from '@/types/finances';
import type { Employer } from '@/types/work';

const I = (date: string, amount: number, note: string): Expense => ({ id: note + date, type: 'income', amount, date, note, tags: [], source: 'bank', createdAt: '', updatedAt: '' } as unknown as Expense);
const emp: Employer = { id: 'p', name: 'P&W', monthlySalary: 0, hoursPerMonth: 168, createdAt: 0, payKind: 'etat', paySenders: ['pratt whitney'],
  deductions: [{ id: 'lux', name: 'LuxMed', amount: 120, since: '2026-11' }] };
const pays = [I('2026-11-10', 6100, 'PRATT WHITNEY'), I('2026-12-10', 6000, 'PRATT WHITNEY')];

describe('potrącenia z wypłaty', () => {
  const plan = payrollPlan([emp], pays);
  test('para wpisów tylko od miesiąca since', () => {
    expect(plan.map((e) => e.id)).toEqual(['pd_p_lux_2026-11_x', 'pd_p_lux_2026-11_w']);
    expect(plan[0]).toMatchObject({ type: 'expense', amount: 120, date: '2026-12-10', fvOverride: 'fixed' });
    expect(fvSplitOf(plan[0]).fixed).toBe(120);
  });
  test('saldo konta bez zmian, wypłata nie dubluje się', () => {
    const all = [...pays, ...plan];
    expect(accountBalance(all, 0)).toBe(12100);
    expect(employerPaychecks(all, emp)).toHaveLength(2);
    expect(detectPaySources(all, [])).toHaveLength(0); // wpis z potrącenia (kategoria pensja) nie jest propozycją szablonu
  });
  test('diff: brak zmian = nic; zmiana kwoty = update; usunięte potrącenie = remove', () => {
    const all = [...pays, ...plan];
    expect(payrollDiff(plan, all)).toEqual({ add: [], update: [], remove: [] });
    const p2 = payrollPlan([{ ...emp, deductions: [{ id: 'lux', name: 'LuxMed', amount: 150, since: '2026-11' }] }], pays);
    expect(payrollDiff(p2, all).update.map((u) => u.patch.amount)).toEqual([150, 150]);
    expect(payrollDiff(payrollPlan([{ ...emp, deductions: [] }], pays), all).remove).toHaveLength(2);
  });
});
