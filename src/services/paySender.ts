import { useWorkStore } from '@/store/workStore';
import { useExpensesStore } from '@/store/expensesStore';
import { senderKey, isGenericSender, templateTagPatches, startFromFirstPay } from '@/utils/etat';

// Przypisanie nadawcy przelewu do pracy jako szablon wypłaty (2026-12-08) — wspólne dla Pracy (Edytuj),
// Szablonów płatności i kafla „do zatwierdzenia” w Finansach. `employerId = null` = „to nie wypłata”
// (zdejmuje nadawcę ze wszystkich prac). Dotyczy też wpływów już zaksięgowanych: wypłaty liczą się po
// nadawcy (`isEmployerPaycheck`), a tagi pracy dopisują się/zdejmują przez `templateTagPatches`.
export function assignPaySender(senderName: string, employerId: string | null): void {
  const key = senderKey({ note: senderName });
  if (!key || isGenericSender(key)) return;
  const work = useWorkStore.getState();
  const ex = useExpensesStore.getState();
  const now = new Date().toISOString();
  for (const emp of work.employers) {
    const has = (emp.paySenders ?? []).includes(key);
    const want = emp.id === employerId;
    if (has === want) continue;
    for (const p of templateTagPatches(ex.expenses, emp, key, want)) ex.updateExpense(p.id, { tags: p.tags, updatedAt: now });
    const first = want ? ex.expenses.filter((e) => e.type === 'income' && senderKey(e) === key).map((e) => e.date).sort()[0] : undefined;
    work.updateEmployer(emp.id, {
      paySenders: want ? [...(emp.paySenders ?? []), key] : (emp.paySenders ?? []).filter((x) => x !== key),
      ...(want && first && !emp.startDate ? { startDate: startFromFirstPay(first) } : {}),
    });
  }
}

/** Do której pracy nadawca jest przypisany (albo null). */
export function paySenderEmployer(senderName: string): string | null {
  const key = senderKey({ note: senderName });
  return useWorkStore.getState().employers.find((e) => key && (e.paySenders ?? []).includes(key))?.id ?? null;
}
