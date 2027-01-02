import { sameStoreName } from './storeWords';
import type { Expense } from '@/types/finances';
import { amountMatches, bankPaidOf, bankPaidWith, sameLocalDay } from './bankNotification';

// Wykrywanie potencjalnego duplikatu przy RĘCZNYM zapisie NOWEGO wydatku
// (2026-11-11, user: "jak dodałem z opóźnieniem paragon to mi nie złapało że
// to ta sama suma pieniążków i dzień, i przez to mi się zdublowało" — paragon
// za zakup w Lidlu dodany ręcznie Z OPÓŹNIENIEM, mimo że TA SAMA transakcja
// była już w historii, złapana wcześniej np. przez powiadomienie z banku).
//
// Inny kierunek niż `findMatchingExpense` (bankNotification.ts): tamta
// funkcja dopasowuje PRZYCHODZĄCE powiadomienie z banku do już istniejącego
// wydatku, żeby je PODPIĄĆ — i świadomie pomija `bankMatched` (szuka
// wydatku jeszcze nie podpiętego). Tu user RĘCZNIE zapisuje nowy wydatek —
// sprawdzamy więc KAŻDY już istniejący wydatek (bankMatched czy nie) z tą
// samą kwotą tego samego dnia, bo właśnie bank-matched wpis jest tym, co
// najczęściej już istnieje, zanim user doda paragon z opóźnieniem.
export function findPossibleDuplicate(
  candidate: { amount: number; date: string },
  expenses: Expense[],
): Expense | null {
  const candTime = new Date(`${candidate.date.slice(0, 10)}T00:00:00`).getTime();
  if (!candTime) return null;
  for (const e of expenses) {
    if (e.type !== 'expense') continue;
    if (!amountMatches(e, candidate.amount)) continue;
    const et = new Date(e.date ?? '').getTime();
    if (!et || !sameLocalDay(et, candTime)) continue;
    return e;
  }
  return null;
}

// Lepszy wybór kandydata + łączenie paragonu z już złapaną płatnością
// (2026-11-12, user: "jak dodaję paragon z lidla to się mnie pyta czy płatność
// dodać i jak klikam tak to mi dubluje a powinno rozumieć że to to samo co
// złapało z powiadomień tylko bez paragonu"). Baner miał tylko "Zapisz mimo
// to" → dubel. Teraz paragon WCHODZI do istniejącego wpisu.
const firstWord = (s?: string) => (s ?? '').trim().toLowerCase().split(/\s+/)[0] ?? '';

export function storesLookSame(a?: string, b?: string): boolean {
  const x = firstWord(a), y = firstWord(b);
  if (!x || !y) return false;
  return x === y || x.startsWith(y) || y.startsWith(x) || sameStoreName(a, b);
}

// Jak findPossibleDuplicate, ale wśród kilku kandydatów woli ten bez
// paragonu i z tym samym sklepem (to właśnie "goła" płatność z banku).
export function findReceiptTarget(
  candidate: { amount: number; date: string; storeName?: string; paid?: number[] },
  expenses: Expense[],
): Expense | null {
  const candTime = new Date(`${candidate.date.slice(0, 10)}T00:00:00`).getTime();
  if (!candTime) return null;
  let best: { e: Expense; score: number } | null = null;
  for (const e of expenses) {
    if (e.type !== 'expense' || e.fvOverride === 'transfer') continue; // wypłata z bankomatu to nie zakup
    // `paid` = pełna suma paragonu: po wykluczeniu pozycji (kaucja, rzeczy współlokatora) kwota jest niższa niż w banku
    const exact = amountMatches(e, candidate.amount);
    if (!exact && !candidate.paid?.some((x) => x > 0 && amountMatches(e, x))) continue;
    const et = new Date(e.date ?? '').getTime();
    if (!et || !sameLocalDay(et, candTime)) continue;
    const score = (exact ? 0.5 : 0) + (e.receiptItems?.length ? 0 : 2) + (storesLookSame(e.storeName || e.note, candidate.storeName) ? 1 : 0);
    if (!best || score > best.score) best = { e, score };
  }
  return best ? best.e : null;
}

// Pewne dopasowanie = łączymy BEZ pytania: wpis z banku (bankMatched), jeszcze
// bez paragonu, ten sam sklep. Wszystko inne → baner z wyborem.
export function isConfidentReceiptMatch(existing: Expense, receiptStore?: string): boolean {
  return !!existing.bankMatched && !existing.receiptItems?.length && storesLookSame(existing.storeName || existing.note, receiptStore);
}

// Pola z paragonu nadpisują/uzupełniają istniejący wpis. Zostaje: id, DATA
// (z godziną powiadomienia — paragon ma sam dzień), bankMatched, source.
export function mergeReceiptInto(
  existing: Expense,
  receipt: Partial<Pick<Expense, 'amount' | 'receiptTotal' | 'note' | 'storeName' | 'tags' | 'receiptItems' | 'fvOverride' | 'expenseCategory' | 'foodSubcat' | 'paymentMethod' | 'payer' | 'description'>>,
): Partial<Expense> {
  const tags = [...(existing.tags ?? [])];
  for (const t of receipt.tags ?? []) if (!tags.some((x) => x.toLowerCase() === t.toLowerCase())) tags.push(t);
  // Kwota (2026-12-27): paragon nie zmienia płatności z banku, odejmują się tylko pozycje odznaczone przez usera
  // (`bankPaidWith`). Płatność w obcej walucie dalej czeka na kwotę w zł — 12 EUR nie może stać się 12 zł.
  const byBank = !!existing.bankMatched && existing.amount > 0;
  const paid = byBank ? bankPaidOf(existing) : 0;
  return {
    ...(paid && !existing.originalCurrency ? { bankPaid: paid } : {}),
    amount: existing.originalCurrency ? existing.amount
      : byBank ? bankPaidWith(paid, receipt.receiptItems?.length ? receipt.receiptItems : existing.receiptItems)
      : receipt.amount ?? existing.amount,
    receiptTotal: receipt.receiptTotal ?? existing.receiptTotal,
    note: receipt.note?.trim() ? receipt.note.trim() : existing.note,
    storeName: receipt.storeName?.trim() ? receipt.storeName.trim() : existing.storeName,
    tags,
    receiptItems: receipt.receiptItems?.length ? receipt.receiptItems : existing.receiptItems,
    fvOverride: receipt.fvOverride ?? existing.fvOverride,
    expenseCategory: receipt.expenseCategory ?? existing.expenseCategory,
    foodSubcat: receipt.foodSubcat ?? existing.foodSubcat,
    paymentMethod: existing.paymentMethod ?? receipt.paymentMethod,
    payer: receipt.payer ?? existing.payer,
    description: receipt.description?.trim() ? receipt.description.trim() : existing.description,
  };
}

/**
 * Przychód wpisywany ręcznie, a ten sam przelew już przyszedł z banku (±3 dni, nazwa dowolna: „Od mamy” a nazwisko) —
 * formularz pyta, czy połączyć (2026-12-27). Druga strona: `incomeTwin` w bankNotification.ts.
 */
export function findIncomeDuplicate(candidate: { amount: number; date: string }, expenses: Expense[]): Expense | null {
  const at = new Date(`${candidate.date.slice(0, 10)}T12:00:00`).getTime();
  let best: Expense | null = null, gap = 3.5 * 86400000;
  for (const e of expenses) {
    if (e.type !== 'income' || !e.bankMatched || e.payroll || e.fvOverride === 'transfer' || !amountMatches(e, candidate.amount)) continue;
    const d = Math.abs(new Date(`${(e.date ?? '').slice(0, 10)}T12:00:00`).getTime() - at);
    if (d < gap) { best = e; gap = d; }
  }
  return best;
}

/** Nadawca z banku zostaje (po nim Praca poznaje wypłatę), a nazwa wpisana przez usera idzie do opisu. */
export function mergeIncomeInto(existing: Expense, mine: Partial<Pick<Expense, 'note' | 'storeName' | 'tags' | 'incomeCategory' | 'linkedTo' | 'description'>>): Partial<Expense> {
  const said = [mine.storeName || mine.note, mine.description].map((x) => (x ?? '').trim()).filter(Boolean).join(' · ');
  return {
    tags: [...new Set([...(existing.tags ?? []), ...(mine.tags ?? [])])],
    incomeCategory: mine.incomeCategory ?? existing.incomeCategory,
    linkedTo: mine.linkedTo ?? existing.linkedTo,
    description: existing.description?.trim() || said || undefined,
  };
}
