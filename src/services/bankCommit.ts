import { useExpensesStore } from '@/store/expensesStore';
import { useWorkStore } from '@/store/workStore';
import { findExpenseForBankTx, findIncomeForBankTx, localDayKey, bankPaidWith } from '@/utils/bankNotification';
import { withLock } from '@/utils/asyncLock';
import { recordMerchantAccept, MerchantInfo } from '@/utils/merchantMemory';
import { rememberPaycheckSender, rememberPaycheckSenderEmployer } from '@/utils/paycheckSenders';
import { useHistoryStore } from '@/store/historyStore';
import { PendingBankTx, useBankQueue, type BankIngestHistoryEntry, type BankUndo } from '@/store/bankQueueStore';
import type { Expense } from '@/types/finances';
import type { Employer } from '@/types/work';
import { senderKey, isGenericSender } from '@/utils/etat';
import { removeWithUndo, offerUndo } from '@/services/undo';
import { zl } from '@/utils/money';

// Port z sapp (src/services/bankCommit.ts), ZMNIEJSZONY do tego co sapp2 faktycznie ma:
// sapp tu też auto-opłacał subskrypcje (`subscriptionsStore`) i oznaczał "payday handled"
// (`payday.ts`) — sapp2 jeszcze nie auto-opłaca Subskrypcji z banku (osobna, odłożona
// runda, patrz ARCHITECTURE.md §SUBSKRYPCJE), więc TA konkretna integracja odpada.
// Dopisywanie prefiksu pracodawcy ("workStore") NATOMIAST JEST wpięte (2026-11-09, bug:
// tag 'wypłata' sam nie wystarczał Pracy, patrz `paycheckEmployerId` niżej). Druga,
// ważniejsza różnica: sapp pisał do Firestore NAJPIERW (`await expensesService.add()`),
// dopiero potem do lokalnego store'a — sapp2 jest celowo offline-first (patrz CLAUDE.md/
// AddExpenseModal.tsx), więc commit jest SYNCHRONICZNY: `useExpensesStore.getState()`
// bezpośrednio, Firestore sync to osobna, ręczna warstwa (nigdy nie blokuje zapisu).
function genId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export interface CommitResult {
  ok: boolean;
  matched: boolean;        // scalono z już dodanym wydatkiem, zamiast dodać nowy
  merchant?: MerchantInfo; // zaktualizowane zaufanie (cleanAccepts/auto)
  undo?: BankUndo;
  expenseId?: string;      // do historii/"Cofnij" (patrz bankQueueStore.ts)
}

/** Uczy Pracę nadawcy (etat, 2026-12-06): kolejne przelewy od niego = wypłaty tej pracy (utils/etat.ts). */
function teachSender(p: PendingBankTx, emp: Employer | undefined): BankUndo | undefined {
  if (!p.isPaycheck) return undefined;
  rememberPaycheckSender(p.storeKey).catch(() => {});
  if (!emp) return undefined;
  rememberPaycheckSenderEmployer(p.storeKey, emp.id).catch(() => {});
  const sk = senderKey({ note: p.store });
  if (!sk || isGenericSender(sk) || (emp.paySenders ?? []).includes(sk)) return undefined;
  useWorkStore.getState().updateEmployer(emp.id, { paySenders: [...(emp.paySenders ?? []), sk] });
  return { sender: { employerId: emp.id, key: sk } };
}

// Zamienia JEDNĄ potwierdzoną płatność z banku w prawdziwy wydatek: jeśli pasujący
// wydatek (ta sama kwota, blisko w czasie) już istnieje, oznacza go jako dopasowany
// zamiast dodawać drugi; inaczej dodaje nowy. Potem uczy pamięć sprzedawcy (chyba że
// `learn:false`). Współdzielone przez ekran przeglądu i auto-procesor, więc oba
// zachowują się identycznie.
export async function commitBankTx(
  p: PendingBankTx,
  opts?: { corrected?: boolean; learn?: boolean },
): Promise<CommitResult> {
  // Zamek kluczowany kierunek+kwota+dzień — bez tego dwa NIEZALEŻNE commity tej samej
  // płatności (powiadomienie z banku + ręcznie dodany paragon, w odstępie milisekund)
  // oba czytałyby `st.expenses` ZANIM drugi zdążył dopisać swój wpis — każdy z osobna
  // poprawnie NIE widziałby duplikatu, bo go jeszcze nie było. `st` jest POBIERANE
  // WEWNĄTRZ zamka, nie raz na starcie funkcji.
  const lockKey = `${p.direction}:${p.amount.toFixed(2)}:${localDayKey(new Date(p.dateISO).getTime())}`;
  const from = { bankAt: p.dateISO, ...(p.exact && p.pkg ? { bankSrc: p.pkg } : {}) };
  return withLock(lockKey, async (): Promise<CommitResult> => {
    const st = useExpensesStore.getState();
    const now = new Date().toISOString();
    const source: Expense['source'] = p.auto ? 'bank-auto' : 'bank';
    // Waluta obca (2026-11-09, user: "jak obca waluta niech się nie liczy
    // bezpośrednio tylko po kliknięciu trzeba wprowadzić ile to w PLN żeby
    // zapisać i wtedy się liczy") — surowe cyfry obcej waluty NIE wchodzą jako
    // `amount` (zafałszowałyby sumy/saldo, które zakładają PLN); zamiast tego
    // `amount: 0` (0 nic nie wnosi do żadnej sumy, zero specjalnej obsługi
    // potrzebnej w balance.ts/fixedVariable.ts) + oryginał w `originalAmount`/
    // `originalCurrency` — `AddExpenseModal.tsx` pokazuje to jako baner i
    // wymaga realnej kwoty PLN zanim pozwoli zapisać. `originalAmount` to
    // JUŻ ISTNIEJĄCE pole które `amountMatches` (bankNotification.ts) sprawdza
    // jako fallback dedup — powtórnie dostarczone powiadomienie o TEJ SAMEJ
    // płatności (surowa kwota, nie 0) dalej trafi w już-zaksięgowany wpis.
    const isForeign = p.currency !== 'PLN';
    const fxFields = isForeign ? { originalAmount: p.amount, originalCurrency: p.currency } : {};

    // ── Przelew przychodzący → przychód ────────────────────────────────────
    if (p.direction === 'in') {
      const picked = p.sameIncome ? st.expenses.find((e) => e.id === p.sameIncome && e.type === 'income' && !e.bankMatched) : undefined;
      const existing = findIncomeForBankTx(p, st.expenses) ?? picked;
      if (existing?.bankMatched) return { ok: true, matched: true, expenseId: existing.id, undo: { noop: true } };
      // Prefiks pracodawcy (2026-11-09, bug — user: "zaznaczyłem w potwierdzeniach
      // że to wypłata ale nie miałem jak prefiksu... i mi nie łapie"): sam tag
      // 'wypłata' NIE wystarczał `utils/paycheck.ts`'s `isPaycheck()`, która wymaga
      // taga/notatki pasującej do KONKRETNEGO `Employer.workPrefix` — appka po
      // prostu nie dawała gdzie ten prefiks wpisać. `p.paycheckEmployerId` (ustawiane
      // w bank-review.tsx przy przełączeniu "Wypłata z pracy", domyślnie aktywny
      // pracodawca) wskazuje KTÓREGO — jego `workPrefix` dołącza się jako DRUGI tag
      // obok generycznego 'wypłata' (ten zostaje dla ogólnego filtrowania/importu z
      // sapp, patrz dataImportFromSapp.ts's CATEGORY_TO_TAG).
      const payEmployer = p.isPaycheck
        ? useWorkStore.getState().employers.find((e) => e.id === p.paycheckEmployerId)
        : undefined;
      const payTags = p.isPaycheck ? ['wypłata', ...(payEmployer?.workPrefix ? [payEmployer.workPrefix] : [])] : [];
      // Przelew połączony z wpisem dodanym ręcznie (2027-01-02): wybór „Wypłata” i pracodawca też trafiają na ten wpis.
      if (existing) {
        const was = st.expenses.find((e) => e.id === existing.id);
        const addTags = payTags.filter((t) => !(was?.tags ?? []).includes(t));
        st.updateExpense(existing.id, {
          bankMatched: true, ...from, updatedAt: now, ...(p.fvOverride ? { fvOverride: p.fvOverride } : {}),
          ...(addTags.length ? { tags: [...(was?.tags ?? []), ...addTags] } : {}),
        });
        return { ok: true, matched: true, expenseId: existing.id, undo: {
          prev: { fvOverride: was?.fvOverride ?? null, expenseCategory: was?.expenseCategory ?? null, bankAt: was?.bankAt ?? null },
          ...(addTags.length ? { addTags } : {}), ...teachSender(p, payEmployer),
        } };
      }
      const newIncomeId = genId();
      st.addExpense({
        id: newIncomeId, type: 'income', amount: isForeign ? 0 : p.amount, date: p.dateISO,
        note: p.store || 'Przychód', tags: payTags,
        paymentMethod: 'card', bankMatched: true, ...from, source, createdAt: now, updatedAt: now,
        ...(p.fvOverride === 'transfer' ? { fvOverride: 'transfer' as const } : {}), // z własnego konta: nie przychód
        ...fxFields,
      });
      return { ok: true, matched: false, expenseId: newIncomeId, undo: teachSender(p, payEmployer) };
    }

    // Dedup: redostarczone/powtórnie osuszone powiadomienie NIE może zaksięgować tej
    // samej płatności drugi raz — w tym jednej, którą już kiedyś zaksięgowaliśmy z banku
    // (findMatchingExpense pomija bankMatched, więc nie złapie re-drainu).
    // Wspólna logika z podglądem w bank-review (bankNotification.ts's
    // `findExpenseForBankTx`) — co user widzi jako "połączę z…", to się dzieje.
    const existing = findExpenseForBankTx(p, st.expenses);
    let expenseId: string;
    let match = false;
    let undo: BankUndo | undefined;
    // Już podpięty = to samo powiadomienie drugi raz → nic, bez nauki pamięci
    // sprzedawcy (nie liczyć tej samej płatności dwa razy do zaufania).
    if (existing?.bankMatched) return { ok: true, matched: true, expenseId: existing.id, undo: { noop: true } };
    // Grupa / kategoria wybrana na karcie przeglądu (2026-12-26): sam tag „jedzenie” zostawiał wydatek w Zmiennych.
    const picked = { ...(p.fvOverride ? { fvOverride: p.fvOverride } : {}), ...(p.expenseCategory ? { expenseCategory: p.expenseCategory } : {}) };
    if (existing) {
      const was = st.expenses.find((e) => e.id === existing.id);
      undo = { prev: { fvOverride: was?.fvOverride ?? null, expenseCategory: was?.expenseCategory ?? null, bankAt: was?.bankAt ?? null } };
      // Paragon ze zgubioną pozycją (80 zł z 92,40): tyle zeszło z konta, ile mówi bank (2026-12-27). Własna, niższa
      // kwota wpisu bez pozycji (podział rachunku) zostaje.
      const paid = !isForeign && was?.receiptItems?.length ? { amount: bankPaidWith(p.amount, was.receiptItems), bankPaid: p.amount } : {};
      if (was && paid.amount != null && paid.amount !== was.amount) { undo.prev!.amount = was.amount; undo.prev!.amountTo = paid.amount; }
      // Podpowiedź z pamięci sklepu nie nadpisuje grupy wpisu; robi to tylko wybór na karcie.
      const mine = p.fvOverride !== p.suggestedFv || p.expenseCategory !== p.suggestedCat ? picked : {};
      // Tag dopisany ręcznie na karcie dochodzi do wpisu; podpowiedziane z pamięci sklepu nie (2027-01-02).
      const addTags = (p.tags ?? []).filter((t) => !(p.suggestedTags ?? []).includes(t) && !(was?.tags ?? []).includes(t));
      if (addTags.length) undo.addTags = addTags;
      st.updateExpense(existing.id, { bankMatched: true, ...from, updatedAt: now, ...paid, ...mine, ...(addTags.length ? { tags: [...(was?.tags ?? []), ...addTags] } : {}) });
      expenseId = existing.id;
      match = true;
    } else {
      expenseId = genId();
      st.addExpense({
        id: expenseId, type: 'expense', amount: isForeign ? 0 : p.amount, date: p.dateISO,
        note: p.store || (p.selfTransfer ? 'Przelew na oszczędności' : 'Płatność'),
        tags: p.tags ?? [],
        ...(p.store ? { storeName: p.store } : {}),
        paymentMethod: p.fvOverride === 'transfer' ? 'transfer' : p.method === 'cash' ? 'cash' : (p.method === 'blik' ? 'blik' : (p.method === 'transfer' ? 'transfer' : 'card')),
        bankMatched: true, ...from, source, createdAt: now, updatedAt: now,
        ...picked, ...fxFields,
      });
    }
    let merchant: MerchantInfo | undefined;
    if (opts?.learn !== false) {
      merchant = await recordMerchantAccept(p.storeKey, { tags: p.tags ?? [], name: p.store, nameFrom: p.rawStore ?? p.store, corrected: !!opts?.corrected, fvOverride: p.fvOverride, expenseCategory: p.expenseCategory });
    }
    return { ok: true, matched: match, merchant, expenseId, undo };
  });
}

// "Cofnij" w historii (2026-11-01, user: "mam nadzieję że zrobiłeś w zatwierdzeniu
// historię żebym mógł cofnąć") — para do `commitBankTx`. `matched:false` (commit
// DODAŁ nowy wydatek) → cofnięcie go usuwa całkiem. `matched:true` (commit tylko
// SCALIŁ z już istniejącym wydatkiem, ustawiając `bankMatched`) → cofnięcie NIE
// usuwa tego wydatku (istniał niezależnie od powiadomienia z banku, mógł być dodany
// ręcznie) — tylko odpina `bankMatched`, żeby znowu mógł dopasować się do powiadomienia
// później. Nie "oducza" pamięci sprzedawcy (merchantMemory) — to by wymagało wiedzieć
// czy user zaakceptował tego sprzedawcy inne płatności w międzyczasie, osobny,
// nieproszony problem.
export async function undoBankHistoryEntry(entry: BankIngestHistoryEntry, opts?: { silent?: boolean }): Promise<boolean> {
  if (!entry.expenseId) return false;
  if (entry.undo?.noop) { useBankQueue.getState().updateHistoryEntry(entry.id, { undone: true }); return true; }
  const st = useExpensesStore.getState();
  if (entry.matched) {
    const p = entry.undo?.prev;
    const cur = st.expenses.find((e) => e.id === entry.expenseId);
    // Grupa, kategoria i godzina sprzed połączenia wracają (2026-12-27).
    st.updateExpense(entry.expenseId, {
      bankMatched: false, updatedAt: new Date().toISOString(),
      ...(cur && entry.undo?.addTags?.length ? { tags: (cur.tags ?? []).filter((t) => !entry.undo!.addTags!.includes(t)) } : {}),
      ...(p && cur ? { fvOverride: p.fvOverride as Expense['fvOverride'], expenseCategory: p.expenseCategory ?? undefined, bankAt: p.bankAt ?? undefined, bankSrc: undefined, bankPaid: undefined,
        // kwota wraca tylko, gdy nikt jej potem nie poprawił
        ...(p.amount != null && (p.amountTo == null || p.amountTo === cur.amount) ? { amount: p.amount } : {}) } : {}),
    });
  } else {
    // Cofany wydatek mógł już dostać paragon albo poprawki — zostaje „Cofnij” na pasku (2026-12-26).
    const gone = st.expenses.find((e) => e.id === entry.expenseId);
    if (gone && !opts?.silent) {
      removeWithUndo(useExpensesStore, 'expenses', gone, `Usunięto: ${gone.storeName || gone.note || zl(gone.amount)}`, {
        after: () => useBankQueue.getState().updateHistoryEntry(entry.id, { undone: false }),
      });
    } else st.deleteExpense(entry.expenseId);
  }
  // Nadawca dopisany przez to zatwierdzenie jako pracodawca — inaczej każdy kolejny przelew tej osoby = wypłata.
  const snd = entry.undo?.sender;
  const emp = snd && useWorkStore.getState().employers.find((x) => x.id === snd.employerId);
  if (snd && emp) useWorkStore.getState().updateEmployer(emp.id, { paySenders: (emp.paySenders ?? []).filter((x) => x !== snd.key) });
  useBankQueue.getState().updateHistoryEntry(entry.id, { undone: true });
  return true;
}

/** Zatwierdź płatność z kolejki (przegląd banku i kafel Finansów, 2026-12-08) — commit + historia + usunięcie z kolejki. */
export async function acceptPendingBankTx(p: PendingBankTx, opts?: { undo?: boolean }): Promise<boolean> {
  const corrected = JSON.stringify([...p.tags].sort()) !== JSON.stringify([...p.suggestedTags].sort())
    || p.fvOverride !== p.suggestedFv || p.expenseCategory !== p.suggestedCat;
  const res = await commitBankTx(p, { corrected });
  if (!res.ok) return false;
  const q = useBankQueue.getState();
  q.updateHistoryEntry(p.id, { tags: p.tags, matched: res.matched, expenseId: res.expenseId, undo: res.undo, undone: false });
  q.remove(p.id);
  if (opts?.undo) offerAcceptUndo([p], `Zatwierdzono: ${p.store || zl(p.amount)}`);
  return true;
}

/** „Cofnij” po zatwierdzeniu: cofa wydatki jak w historii i wraca płatności do przejrzenia. */
function offerAcceptUndo(done: PendingBankTx[], label: string): void {
  offerUndo(label, () => {
    const q = useBankQueue.getState();
    for (const p of done) {
      const h = q.history.find((x) => x.id === p.id);
      if (h && !h.undone) void undoBankHistoryEntry(h, { silent: true });
    }
    useBankQueue.setState((st) => ({ pending: [...done.filter((p) => !st.pending.some((x) => x.id === p.id)), ...st.pending] }));
  // płatność ma już swój wiersz w dzwoneczku („zapisane w Finansach”), drugi byłby powtórką
  }, done.every((p) => useHistoryStore.getState().entries.some((e) => e.data?.bankId === p.id)) ? '' : '/bank-history');
}

/** Odrzucenie płatności z kolejki z „Cofnij” (2026-12-20, audyt UX: × leży tuż obok ✓, pomyłka = płatność przepada). */
export function rejectPendingBankTx(p: PendingBankTx): void {
  removeWithUndo(useBankQueue, 'pending', p, `Odrzucono: ${p.store || zl(p.amount)}`, { touch: false });
}

/**
 * Zatwierdź wszystkie bez uwag (2026-12-20, audyt UX: po weekendzie kilkanaście płatności = kilkanaście stuknięć).
 * Po kolei, jak pojedyncze; „Cofnij” cofa całą paczkę (wydatki jak w historii) i wraca je do przejrzenia.
 */
export async function acceptAllPendingBankTx(list: PendingBankTx[]): Promise<number> {
  const done: PendingBankTx[] = [];
  for (const p of list) if (await acceptPendingBankTx(p)) done.push(p);
  if (done.length) offerAcceptUndo(done, `Zatwierdzono ${done.length}`);
  return done.length;
}
