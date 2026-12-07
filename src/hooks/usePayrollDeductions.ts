import { useEffect } from 'react';
import { useExpensesStore } from '@/store/expensesStore';
import { useWorkStore } from '@/store/workStore';
import { payrollPlan, payrollDiff } from '@/utils/payroll';

// Utrzymuje wpisy z potrąceń z wypłaty (utils/payroll.ts) w zgodzie z wypłatami i ustawieniami pracy.
// Idempotentne: gdy wszystko się zgadza, nic nie zapisuje (brak pętli z subskrypcją).
export function usePayrollDeductions() {
  useEffect(() => {
    const run = () => {
      if (!useExpensesStore.persist.hasHydrated() || !useWorkStore.persist.hasHydrated()) return;
      const { expenses, addExpenses, updateExpense, deleteExpense } = useExpensesStore.getState();
      const employers = useWorkStore.getState().employers;
      if (!employers.some((e) => e.deductions?.length) && !expenses.some((e) => e.payroll)) return;
      const d = payrollDiff(payrollPlan(employers, expenses), expenses);
      if (d.add.length) addExpenses(d.add);
      for (const u of d.update) updateExpense(u.id, u.patch);
      for (const id of d.remove) deleteExpense(id);
    };
    run();
    const u1 = useExpensesStore.subscribe((s, p) => { if (s.expenses !== p.expenses) run(); });
    const u2 = useWorkStore.subscribe((s, p) => { if (s.employers !== p.employers) run(); });
    const u3 = useExpensesStore.persist.onFinishHydration(run);
    const u4 = useWorkStore.persist.onFinishHydration(run);
    return () => { u1(); u2(); u3(); u4(); };
  }, []);
}
