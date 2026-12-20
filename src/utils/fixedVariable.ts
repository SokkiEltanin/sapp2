import { isOthersMoney } from './payer';
import { costShare } from './refund';
import type { Expense, FvBucket } from '@/types/finances';
import { looksLikeBill } from './recurringBills';
import { foodAmountOf } from './food';
import { round2, zl } from './money';

// Port z sapp (src/utils/fixedVariable.ts), logika 1:1, JEDNA adaptacja: sapp sprawdzał
// `e.category === 'housing' || e.category === 'subscriptions'` — sapp2 nie ma sztywnej
// kategorii (patrz types/finances.ts), więc Stałe = obecność `subscriptionId` ZAMIAST
// kategorii 'subscriptions', reszta (dopasowanie słownika rachunków) bez zmian.
// `isSelfTransfer` — automatyczne WYKRYWANIE przelewu do siebie/Revolut z heurystyki
// bank-parsingu (sapp-specific) dalej pominięte, nie ma sensu bez tej warstwy. Ale
// RĘCZNE oznaczenie "przelew własny" na pojedynczym wydatku (2026-11-08, user:
// "opcje przelewu własnego ktory nie wlicza się do liczenia stałych zmiennych i
// jedzenia") JEST zaimplementowane — `fvOverride === 'transfer'`, patrz `fvSplitOf`.
// Przelew własny (między moimi kontami) — rusza saldo, ale NIE jest wydatkiem/przychodem:
// pomijany w sumach miesiąca, kategoriach, budżetach, trendzie, wykrywaniu subskrypcji.
export const isOwnTransfer = (e: Pick<Expense, 'fvOverride'>): boolean => e.fvOverride === 'transfer';

export function isFixedExpense(e: Expense): boolean {
  if (e.type === 'income') return false;
  if (e.subscriptionId) return true;
  return looksLikeBill(`${e.note ?? ''} ${e.storeName ?? ''} ${(e.tags ?? []).join(' ')}`);
}

export interface FvSplit { fixed: number; variable: number; food: number }

// Rozbija JEDEN wydatek na wkłady do kubłów Stałe/Zmienne/Jedzenie — pojedynczy
// paragon (np. spożywczy) może mieć wymieszane produkty, część faktycznie jedzeniem,
// część nie (`ReceiptItem.foodSubcat` per-pozycja, patrz food.ts), więc CAŁA kwota nie
// wpada ślepo w jeden kubeł. `fvOverride` i rozpoznany rachunek stały mają
// pierwszeństwo i idą w 100% do jednego kubła — rozbicie dotyczy tylko zwykłych
// zakupów.
export function fvSplitOf(e: Expense): FvSplit {
  const s = rawSplitOf(e);
  // Zwrot pod wydatek (2026-12-20, utils/refund.ts): kubły proporcjonalnie po odjęciu oddanej części —
  // stąd korzystają kategorie, jedzenie per rodzaj, budżety, trend, rekordy i karty miesięcy.
  const k = costShare(e);
  return k === 1 ? s : { fixed: s.fixed * k, variable: s.variable * k, food: s.food * k };
}

// Rozbicie bez zwrotów — `bucketOf` z niego, żeby całkiem oddany wydatek dalej miał swój kubeł.
function rawSplitOf(e: Expense): FvSplit {
  // Zero wkładu do WSZYSTKICH trzech kubłów (nie czwarty kubeł, patrz komentarz
  // przy `FvOverride` w types/finances.ts) — transakcja dalej istnieje (widoczna
  // np. w "Ostatnie transakcje", dalej rusza saldo), po prostu nie liczy się jako
  // Stałe/Zmienne/Jedzenie.
  if (e.fvOverride === 'transfer') return { fixed: 0, variable: 0, food: 0 };
  // Podarowane / zapłacone przez inną osobę (2026-11-29) — w historii, ale nie moje wydatki (utils/payer.ts).
  if (isOthersMoney(e)) return { fixed: 0, variable: 0, food: 0 };
  if (e.fvOverride === 'fixed') return { fixed: e.amount, variable: 0, food: 0 };
  if (e.fvOverride === 'variable') return { fixed: 0, variable: e.amount, food: 0 };
  if (e.fvOverride === 'food') return { fixed: 0, variable: 0, food: e.amount };
  if (isFixedExpense(e)) return { fixed: e.amount, variable: 0, food: 0 };
  const food = Math.min(e.amount, Math.max(0, foodAmountOf(e)));
  return { fixed: 0, variable: Math.max(0, e.amount - food), food };
}

// Dominujący kubeł JEDNEGO wydatku — do widoków z JEDNĄ etykietą (np. odznaka na
// liście transakcji). Dla mieszanego paragonu (jedzenie+zmienne oba >0) UI pokazujące
// oba kubły wprost powinno czytać `fvSplitOf` bezpośrednio, nie to uproszczenie.
export function bucketOf(e: Expense): FvBucket {
  const s = rawSplitOf(e);
  if (s.fixed > 0 && s.fixed >= s.variable && s.fixed >= s.food) return 'fixed';
  if (s.food > 0 && s.food >= s.variable) return 'food';
  return 'variable';
}

export interface FVMonth {
  month: string;   // YYYY-MM
  fixed: number;
  variable: number; // dyskrecjonalne, BEZ jedzenia (trzymane osobno dla jasności)
  food: number;
}

// Stałe vs zmienne vs jedzenie za ostatnie `n` miesięcy (od najstarszego do najnowszego).
export function fixedVariableMonths(expenses: Expense[], n = 4, now = new Date()): FVMonth[] {
  const out: FVMonth[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    let fixed = 0, variable = 0, food = 0;
    for (const e of expenses) {
      if (e.type === 'income') continue;
      if ((e.date ?? '').slice(0, 7) !== key) continue;
      const s = fvSplitOf(e);
      fixed += s.fixed; food += s.food; variable += s.variable;
    }
    out.push({ month: key, fixed: round2(fixed), variable: round2(variable), food: round2(food) });
  }
  return out;
}

// Eksportowane (2026-11-10) — `utils/expenseCategory.ts` reużywa tę samą
// etykietę dla grupowania CAŁYCH wydatków po `expenseCategory`.
export function labelFor(e: Expense): string {
  return (e.note ?? '').trim() || (e.storeName ?? '').trim() || 'Wydatek';
}

export interface FixedItem { label: string; amount: number }

// Nazwane rachunki stałe danego miesiąca (YYYY-MM), grupowane po note/storeName i
// zsumowane — "Mieszkanie 1200 · Prąd 180 · PLAY 60".
export function fixedBreakdown(expenses: Expense[], month: string): FixedItem[] {
  const map: Record<string, number> = {};
  for (const e of expenses) {
    if (e.type === 'income') continue;
    if ((e.date ?? '').slice(0, 7) !== month) continue;
    const fixedAmt = fvSplitOf(e).fixed;
    if (fixedAmt <= 0) continue;
    const label = labelFor(e);
    map[label] = (map[label] ?? 0) + fixedAmt;
  }
  return Object.entries(map)
    .map(([label, amount]) => ({ label, amount: round2(amount) }))
    .sort((a, b) => b.amount - a.amount);
}

export interface FixedDeviation {
  label: string;
  amount: number;
  avgAmount: number;
  deltaPct: number; // (amount - avgAmount) / avgAmount, ze znakiem
}

// Porównuje rachunki stałe tego miesiąca (grupowane jak `fixedBreakdown`) z ich
// WŁASNĄ historyczną średnią z poprzednich `lookback` miesięcy — żeby niezwykle
// wysoki (albo niski) rachunek wyróżniał się, zamiast ginąć w płaskiej sumie "Stałe".
// Potrzebuje ≥1 wcześniejszego miesiąca z TĄ SAMĄ etykietą — zupełnie nowy rachunek
// nie ma względem czego odchylać się, więc jest pomijany zamiast fałszywie flagowany
// jako 100% skok. Próg (≥15% I ≥20 zł) odfiltrowuje normalny szum (np. prąd
// zależny od zużycia) od odchylenia wartego pokazania.
export function fixedDeviations(expenses: Expense[], month: string, lookback = 3): FixedDeviation[] {
  const cur = fixedBreakdown(expenses, month);
  if (cur.length === 0) return [];
  const [y, m] = month.split('-').map(Number);
  const history: Record<string, number[]> = {};
  for (let i = 1; i <= lookback; i++) {
    const d = new Date(y, m - 1 - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    for (const it of fixedBreakdown(expenses, key)) {
      (history[it.label] ??= []).push(it.amount);
    }
  }
  const out: FixedDeviation[] = [];
  for (const it of cur) {
    const hist = history[it.label];
    if (!hist || hist.length === 0) continue;
    const avgAmount = hist.reduce((a, b) => a + b, 0) / hist.length;
    if (avgAmount <= 0) continue;
    const deltaPct = (it.amount - avgAmount) / avgAmount;
    if (Math.abs(deltaPct) < 0.15 || Math.abs(it.amount - avgAmount) < 20) continue;
    out.push({ label: it.label, amount: it.amount, avgAmount: Math.round(avgAmount), deltaPct });
  }
  return out.sort((a, b) => Math.abs(b.deltaPct) - Math.abs(a.deltaPct));
}

export interface FvTransaction { id: string; label: string; amount: number; date: string; overridden: boolean }

/** Kwota transakcji na liście: zawsze z groszami ("36,47 zł", "40,00 zł"). */
export function fmtTxAmount(v: number): string {
  return zl(v);
}

// Chronologiczna (najnowsze pierwsze) lista POJEDYNCZYCH transakcji liczonych w danym
// kuble (fixed/variable/food) w danym miesiącu — do drill-down w popupie
// Stałe/Zmienne/Jedzenie (każda transakcja osobno, żeby dało się ją pojedynczo
// przeklasyfikować przez `fvOverride`, `overridden` flaguje już ręcznie poprawione).
export function bucketTransactions(expenses: Expense[], month: string, bucket: FvBucket): FvTransaction[] {
  const out: FvTransaction[] = [];
  for (const e of expenses) {
    if (e.type === 'income') continue;
    if ((e.date ?? '').slice(0, 7) !== month) continue;
    // Kwota = WKŁAD tego wydatku do TEGO kubła, nie zawsze cała `e.amount` — mieszany
    // paragon (jedzenie+chemia) może pojawić się w OBU zakładkach naraz, każda z
    // tylko swoją częścią kwoty, patrz `fvSplitOf`.
    const amt = fvSplitOf(e)[bucket];
    if (amt <= 0) continue;
    // Grosze (2026-11-15): lista pojedynczych transakcji pokazuje dokładną kwotę —
    // zaokrąglanie do złotówek dawało "0 zł" dla drobnej części mieszanego paragonu.
    out.push({ id: e.id, label: labelFor(e), amount: Math.round(amt * 100) / 100, date: e.date, overridden: !!e.fvOverride });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}
