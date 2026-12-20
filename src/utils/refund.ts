import type { Expense } from '@/types/finances';
import { isOthersMoney } from './payer';

// Zwrot pod wydatek (2026-12-20, user: „Olesia chce mi wysłać za zakupy — podpinam tę płatność pod nie”).
// Przychód z `linkedTo` (id wydatku) = oddana część tego wydatku — od 2026-12-20 TYLKO jako informacja (niżej).
// Indeks liczy się z całej listy przy każdej jej zmianie (subskrypcja w expensesStore.ts, jak payer.ts),
// więc nic pochodnego nie jest zapisywane ani synchronizowane. Wydatek usunięty albo przelew własny →
// link nieważny i przychód znów jest przychodem (`linkedTo` zostaje — „Cofnij” usunięcia go przywraca).

interface RefundIndex {
  byExpense: Map<string, number>;                          // id wydatku → suma zwrotów
  linked: Map<string, { id: string; label: string; date: string }>; // id przychodu → wydatek, pod który podpięty
}
const EMPTY: RefundIndex = { byExpense: new Map(), linked: new Map() };
let index: RefundIndex = EMPTY;

/** Czy pod ten wpis da się podpiąć zwrot (zwykły wydatek, nie przelew własny). */
export function canTakeRefund(e: Pick<Expense, 'type' | 'fvOverride'>): boolean {
  return e.type === 'expense' && e.fvOverride !== 'transfer';
}

export function buildRefundIndex(expenses: Expense[]): RefundIndex {
  if (!expenses.some((e) => e.linkedTo)) return EMPTY;
  const targets = new Map<string, Expense>();
  for (const e of expenses) if (canTakeRefund(e)) targets.set(e.id, e);
  const byExpense = new Map<string, number>();
  const linked: RefundIndex['linked'] = new Map();
  for (const e of expenses) {
    const t = e.type === 'income' && e.linkedTo && e.fvOverride !== 'transfer' && e.amount > 0 ? targets.get(e.linkedTo) : undefined;
    if (!t) continue;
    linked.set(e.id, { id: t.id, label: titleOf(t), date: t.date.slice(0, 10) });
    byExpense.set(t.id, (byExpense.get(t.id) ?? 0) + e.amount);
  }
  return { byExpense, linked };
}

const titleOf = (e: Expense) => e.storeName || e.note || (e.type === 'income' ? 'Przychód' : 'Wydatek');

export function setRefundIndex(expenses: Expense[]): void { index = buildRefundIndex(expenses); }

/** Ile oddano do tego wydatku (suma podpiętych przychodów). */
export function refundOf(e: Pick<Expense, 'id'>): number {
  return Math.round((index.byExpense.get(e.id) ?? 0) * 100) / 100;
}

/** Przychód podpięty pod istniejący wydatek — zwrot, nie zarobek. */
export function isLinkedIncome(e: Pick<Expense, 'id' | 'type'>): boolean {
  return e.type === 'income' && index.linked.has(e.id);
}

/** Wydatek, pod który podpięto ten przychód (ważny link), z nazwą i datą — do list. */
export function refundTarget(e: Pick<Expense, 'id' | 'type'>): { id: string; label: string; date: string } | null {
  return e.type === 'income' ? index.linked.get(e.id) ?? null : null;
}

// TYLKO INFORMACYJNIE (2026-12-20, user: „zwrot ma nie liczyć — po prostu kto za co oddał, informacyjnie; teraz prąd
// liczy mi mniej w wydatkach”): podpięcie nie zmienia żadnej sumy — wydatek liczy się w całości, przelew zwrotu jest
// zwykłym przychodem. Zostają podpisy (txDetail: „zwrot za X”, „zwrot 40 zł”) i lista w edycji. Funkcje niżej
// zostają jako jedno miejsce decyzji (wołają je statystyki), gdyby zwroty miały kiedyś znów coś liczyć.

/** Przychód liczony do przychodów: bez przelewów własnych (zwrot pod wydatek też się liczy — tylko informacja). */
export function countsAsIncome(e: Pick<Expense, 'id' | 'type' | 'fvOverride'>): boolean {
  return e.type === 'income' && e.fvOverride !== 'transfer';
}

/** Część wydatku, która zostaje moim kosztem — zawsze całość (zwroty tylko informacyjnie). */
export function costShare(_e: Pick<Expense, 'id' | 'amount'>): number {
  return 1;
}

/** Kwota wydatku do sum — pełna (zwroty tylko informacyjnie). */
export function netSpent(e: Pick<Expense, 'id' | 'amount'>): number {
  return e.amount;
}

const DAY = 86400000;
const dayOf = (d: string) => Date.parse(`${(d ?? '').slice(0, 10)}T12:00:00Z`) / DAY;
const fold = (x: string) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');

/**
 * Do czego można podpiąć wpis `self`: przychód → wydatki (moje, nie przelew własny), wydatek → przychody
 * jeszcze niepodpięte gdzie indziej. Bez szukania: okno dat (zwrot zwykle przychodzi po zakupie, do 60 dni),
 * najbliższe datą pierwsze. Z szukaniem: nazwa/opis/tagi albo kwota, w całej historii, najnowsze pierwsze.
 */
export function linkCandidates(all: Expense[], self: { id?: string; type: 'expense' | 'income'; date: string }, query = '', limit = 6): Expense[] {
  const forIncome = self.type === 'income';
  const pool = all.filter((e) => e.id !== self.id && (forIncome
    ? canTakeRefund(e) && !isOthersMoney(e) && !e.payroll && e.amount > 0
    : e.type === 'income' && e.fvOverride !== 'transfer' && !e.payroll && e.amount > 0 && (!index.linked.has(e.id) || index.linked.get(e.id)!.id === self.id)));
  const q = query.trim();
  if (q) {
    const num = /^\d+([.,]\d{1,2})?$/.test(q) ? parseFloat(q.replace(',', '.')) : null;
    const words = fold(q).split(/\s+/).filter(Boolean);
    return pool
      .filter((e) => (num != null && Math.abs(e.amount - num) < 0.005)
        || words.every((w) => fold(`${e.storeName ?? ''} ${e.note ?? ''} ${e.description ?? ''} ${(e.tags ?? []).join(' ')}`).includes(w)))
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, limit);
  }
  const d0 = dayOf(self.date);
  return pool
    .map((e) => ({ e, dd: dayOf(e.date) - d0 }))
    .filter(({ dd }) => (forIncome ? dd >= -60 && dd <= 7 : dd >= -7 && dd <= 60))
    .sort((a, b) => Math.abs(a.dd) - Math.abs(b.dd) || b.e.amount - a.e.amount)
    .slice(0, limit)
    .map(({ e }) => e);
}
