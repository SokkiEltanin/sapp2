import { isEn } from '@/i18n';
import FitText from '@/ui/FitText';
import MoneyScene, { useMoneyReaction, useCountUp, type MoneyReaction } from '@/components/finances/MoneyScene';
import { useEffect, useMemo, useRef, useState } from 'react';
import LazyMount from '@/components/design/LazyMount';
import { View, Text, StyleSheet, TouchableOpacity, TextInput } from 'react-native';
import GlassAddButton from '@/ui/GlassAddButton';
import { router, useLocalSearchParams } from 'expo-router';
import { Plus, Package, Car, ChevronRight, RefreshCw, Target, Check, X, SlidersHorizontal } from 'lucide-react-native';
import { useBankQueue, type PendingBankTx } from '@/store/bankQueueStore';
import { useBankListenerAccess, openBankListenerSettings } from '@/services/bankListener';
import { acceptPendingBankTx, rejectPendingBankTx } from '@/services/bankCommit';
import PayEmployerSheet from '@/components/work/PayEmployerSheet';
import { spacing, radius, themedStyles } from '@/theme';
import { Screen, Row, Tile, Cap, FitList, Item, Price, StackBar } from '@/ui/layout';
import { C, T, S, R } from '@/ui/theme';
import AddExpenseModal from '@/components/finances/AddExpenseModal';
import { money, round2 } from '@/utils/money';
import { useQuickAdd, takeQuickAdd } from '@/services/quickAdd';
import ProductsModal from '@/components/finances/ProductsModal';
import TransactionsModal from '@/components/finances/TransactionsModal';
import WydatkiModal, { type WydatkiTab } from '@/components/dashboard/WydatkiModal';
import BudgetSheet from '@/components/budgets/BudgetSheet';
import { useBudgetsStore } from '@/store/budgetsStore';
import { budgetStatuses } from '@/utils/budgets';
import { useCategoriesVersion } from '@/store/categoriesStore';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { useExpensesStore } from '@/store/expensesStore';
import { usePeopleStore } from '@/store/peopleStore';
import { useModule } from '@/store/modulesStore';
import { payerLabel } from '@/utils/payer';
import { useShareReceiptStore } from '@/store/shareReceiptStore';
import { useWorkStore } from '@/store/workStore';
import { useCalendarStore } from '@/store/calendarStore';
import { useSubscriptionsStore } from '@/store/subscriptionsStore';
import { workMonthProgress } from '@/utils/workMonth';
import { upcomingPayments } from '@/utils/recurringBills';
import { accountBalance, affectsBalance } from '@/utils/balance';
import { isOwnTransfer } from '@/utils/fixedVariable';
import { countsAsIncome, netSpent } from '@/utils/refund';
import { txDetail, txColor, bucketLabel, grayRamp, otherPayer, FLOW_COLOR } from '@/utils/txGroup';
import { useBalanceStore } from '@/store/balanceStore';
import { useWydatkiData } from '@/hooks/useWydatkiData';
import { haptic } from '@/utils/haptics';
import { todayISO } from '@/utils/date';
import { pendingFxOf, formatFx } from '@/utils/fx';
import type { Expense } from '@/types/finances';

// Faza 3.10 (design/rn kit) — Finanse przebudowane na kitu's `src/ui/layout.tsx`
// prymitywy (Screen/Row/Tile/StatTile/Cap/FitList/Item/Price/StackBar), ten sam
// powód co Dashboard/Daily (ARCHITECTURE.md §"Faza 3.10"). Kolejność/spany 1:1 z
// design/app-design.html's `#fin` (`grid-template-rows: auto auto auto auto
// 1fr`): Saldo(4) → Podział(4, StackBar) → Jedzenie kategorie(4, StackBar) →
// Praca(2)|Najbliższa opłata(2) → Ostatnie transakcje(4, fill, FitList).
//
// Najbliższa opłata — REALNA od 2026-11-09 (user: "czy w sapp mozemy eksportować
// szablony te do łapania powiadomien i stałych... w kafelku w stałych opłatach
// zaznaczyć kiedy co musimy opłacić"), patrz `store/subscriptionsStore.ts` +
// `utils/recurringBills.ts`'s `nextDueSubscription` + `app/subscriptions.tsx`.
// `StatTile value={null}` (DESIGN.md's zaprojektowany stan pusty, "0" dim +
// "brak") teraz trafia tylko gdy user nie ma żadnej aktywnej stałej opłaty —
// wcześniej trafiał ZAWSZE, bo appka nie miała store'a "bills" w ogóle.
// Praca — REALNA od 2026-11-09 (user: "lecimy z zakładką Praca", "Pełny port z
// sapp od razu"), patrz app/work.tsx. Kafelek pokazuje stawkę zł/h aktywnego
// pracodawcy (`workStore.ts`), tap → pełny ekran.
//
// "Produkty"/"Pojazdy" (realne funkcje, NIE w spec) — od 2026-11-11 dwa małe
// kafle-przyciski po prawej od Salda (wcześniej malutkie linki pod `Cap`'em
// kafla "Jedzenie · kategorie", user: "bez sensu umiejscowione").
//
// FAB "+" (dodaj wydatek/przychód) — REALNA funkcja appki, nie część
// design/app-design.html (tam nie ma floating-button na Finansach, tylko na
// Zadaniach jako `.add` inline obok segmentu) — zostaje bez zmian, renderowana
// jako ostatnie dziecko `Screen` z `position:'absolute'` (w RN pozycjonuje się
// względem najbliższego rodzica-View niezależnie od jego własnego `position`).
//
// Popupy (AddExpenseModal/ProductsModal/TransactionsModal/WydatkiModal,
// balance-edit) BEZ ZMIAN — `AppBottomSheet` już od Fazy 3.8, kit nie ma
// odpowiednika popupów.
// "1 234,56 zł" → 1234.56 (sumy z wydatkiData są tekstem z groszami, utils/money.ts).
function parseZl(s: string): number {
  const v = parseFloat(s.replace(/[^\d,−-]/g, '').replace(',', '.').replace('−', '-'));
  return Number.isFinite(v) ? v : 0;
}
// Pasek kategorii: 6 największych + reszta szarą "inne" (było kilkanaście kolorów naraz).
const SPLIT_GRAY = grayRamp(3);
// "dziś 12:23" / "wczoraj 14:58" / "16.11" — data na liście ostatnich transakcji.
function txWhen(iso: string): string {
  const d = iso.slice(0, 10);
  const t = iso.length > 10 ? iso.slice(11, 16) : '';
  const now = new Date();
  const ymd = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  const y = new Date(now); y.setDate(y.getDate() - 1);
  const day = d === ymd(now) ? 'dziś' : d === ymd(y) ? 'wczoraj' : `${d.slice(8, 10)}.${d.slice(5, 7)}`;
  return t ? `${day} ${t}` : day;
}
function fmtAmount(n: number): string {
  return money(Math.abs(n));
}
// "wypłata za listopad" — biernik = mianownik dla nazw miesięcy.
const PAY_MONTHS = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
const WEEKDAYS = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];
// "środa, 09.12" — data płatności na kaflu Stałych opłat.
function fmtDueDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const wd = WEEKDAYS[new Date(y, m - 1, d).getDay()];
  return `${wd}, ${String(d).padStart(2, '0')}.${String(m).padStart(2, '0')}`;
}
function fmtHours(h: number): string {
  const r = Math.round(h * 2) / 2; // pół godziny dokładności wystarczy na kaflu
  return Number.isInteger(r) ? String(r) : r.toFixed(1).replace('.', ',');
}
function fmtBalance(n: number): string {
  return money(n);
}
// Osobny komponent: naliczanie salda (useCountUp) przerysowuje tylko liczbę, nie cały ekran.
function BalanceNumber({ react, balance, curStyle }: { react: MoneyReaction; balance: number; curStyle: object }) {
  const v = useCountUp(react, balance);
  return <FitText style={T.numXl} numberOfLines={1} minimumFontScale={0.6}>{fmtBalance(v)} <Text style={curStyle}>PLN</Text></FitText>;
}

export default function FinancesScreen() {
  const s = makeS();
  const expenses = useExpensesStore((st) => st.expenses);
  const [addOpen, setAddOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  // Wynik wyszukiwania (app/search.tsx) → otwórz ten wydatek do podglądu/edycji.
  const { expense: expenseParam } = useLocalSearchParams<{ expense?: string }>();
  useEffect(() => {
    if (!expenseParam) return;
    const e = useExpensesStore.getState().expenses.find((x) => x.id === expenseParam);
    if (e) setEditingExpense(e);
    router.setParams({ expense: undefined } as any);
  }, [expenseParam]);
  const [productsOpen, setProductsOpen] = useState(false);
  const [transactionsOpen, setTransactionsOpen] = useState(false);
  const [wydatkiOpen, setWydatkiOpen] = useState(false);
  const offset = useBalanceStore((st) => st.offset) ?? 0;
  const setOffset = useBalanceStore((st) => st.setOffset);
  const [editingBalance, setEditingBalance] = useState(false);
  const [balanceInput, setBalanceInput] = useState('');
  const balanceInputRef = useRef<TextInput>(null);

  // Udostępnienie paragonu przez Android Share Sheet (2026-11-09) — `_layout.tsx`'s
  // `useShareReceiptLaunch` drenuje natywnie zapisany tekst i odkłada go tu, bo to ten
  // ekran (nie layout) ma dostęp do `setAddOpen`/`AddExpenseModal`. Otwiera modal
  // automatycznie, zamiast czekać aż user sam tapnie FAB — to deep-linkowana reakcja na
  // JEGO własne "Udostępnij", nie zgadywanie jak `clipboardSuggestion` w modalu.
  // Skrót W na komputerze (services/quickAdd.ts).
  const quickAdd = useQuickAdd((st) => st.pending);
  useEffect(() => {
    if (takeQuickAdd('expense')) { setEditingExpense(null); setAddOpen(true); }
  }, [quickAdd]);
  const pendingShareText = useShareReceiptStore((st) => st.pendingText);
  useEffect(() => {
    if (pendingShareText) { setEditingExpense(null); setAddOpen(true); }
  }, [pendingShareText]);

  // "Praca" (2026-11-09, user: "lecimy z zakładką Praca") — kafelek pokazuje realną
  // stawkę zł/h aktywnego pracodawcy (`app/work.tsx` po pełny ekran). `null` zamiast 0
  // gdy brak aktywnego pracodawcy — `StatTile value={null}` już ma zaprojektowany stan
  // pusty, nie trzeba nowego.
  const workEmployers = useWorkStore((st) => st.employers);
  const activeEmployerId = useWorkStore((st) => st.activeEmployerId);
  const calendarEvents = useCalendarStore((st) => st.events);
  const gcalEvents = useCalendarStore((st) => st.gcalEvents);
  const activeEmployer = workEmployers.find((e) => e.id === activeEmployerId) ?? null;
  // 2026-11-11 (user: "więcej info w kafelku pracy... ile wypłaty przyszłej
  // oraz ile godzin przepracowanych z ilu oraz ile średnio na h") — kafel
  // pokazuje teraz najbliższą wypłatę + godziny X/Y + stawkę, wszystko z
  // `utils/workMonth.ts` (stawka nadal z `computeWorkRate`, jedna definicja).
  const work = useMemo(
    () => (activeEmployer ? workMonthProgress(activeEmployer, [...calendarEvents, ...gcalEvents], expenses) : null),
    [activeEmployer, calendarEvents, gcalEvents, expenses],
  );

  const today = todayISO();
  const now = useMemo(() => new Date(), [today]);
  const wydatkiData = useWydatkiData(expenses, now);

  // "Najbliższa opłata" — REALNA od 2026-11-09 (user: "czy w sapp mozemy
  // eksportować szablony te do łapania powiadomien i stałych... w kafelku w
  // stałych opłatach zaznaczyć kiedy co musimy opłacić"), patrz app/subscriptions.tsx
  // + utils/recurringBills.ts. `StatTile value={null}` (poprzedni, zaprojektowany
  // pusty stan — patrz komentarz wyżej przy Faza 3.10) teraz trafia tylko gdy
  // user nie ma jeszcze żadnej aktywnej stałej opłaty ANI rozpoznanego rachunku.
  //
  // ROZSZERZONE 2026-11-09 (user: "ta ostatnia platnosc najbliższą ma być
  // automatyczna po stałych i subskrypcjach łapać... ma przewidywać stałe kiedy
  // są") — pierwsza wersja czytała WYŁĄCZNIE ręcznie dodane Subskrypcje; teraz
  // `nextUpcomingPayment` dolicza też PRZEWIDYWANE terminy rachunków stałych
  // (czynsz/prąd/internet...) rozpoznanych z historii wydatków, bez potrzeby
  // zakładania im osobnej Subskrypcji.
  const subscriptions = useSubscriptionsStore((st) => st.subscriptions);
  const dismissedBills = useSubscriptionsStore((st) => st.dismissedBills);
  const upcoming = useMemo(() => upcomingPayments(expenses, subscriptions, now, dismissedBills), [expenses, subscriptions, now, dismissedBills]);
  const nextDue = upcoming[0] ?? null;
  // Ile KOLEJNYCH płatności w ciągu 30 dni po najbliższej — "+2 w 30 dni".
  const moreSoon = useMemo(() => upcoming.slice(1).filter((p) => p.daysUntil <= 30).length, [upcoming]);


  const balance = useMemo(() => accountBalance(expenses, offset), [expenses, offset]);
  const moneyReact = useMoneyReaction(balance);
  const monthKey = today.slice(0, 7);
  const monthIncome = useMemo(
    // Zwrot pod wydatek (2026-12-20, utils/refund.ts): nie jest przychodem, pomniejsza wydatek — różnica bez zmian.
    () => expenses.filter((e) => countsAsIncome(e) && affectsBalance(e) && e.date.slice(0, 7) === monthKey).reduce((a, e) => a + e.amount, 0),
    [expenses, monthKey],
  );
  const monthExpense = useMemo(
    () => expenses.filter((e) => e.type === 'expense' && affectsBalance(e) && !isOwnTransfer(e) && e.date.slice(0, 7) === monthKey).reduce((a, e) => a + netSpent(e), 0),
    [expenses, monthKey],
  );

  const openEditBalance = () => { setBalanceInput(balance.toFixed(2).replace('.', ',')); setEditingBalance(true); };
  const saveBalance = async () => {
    const real = parseFloat(balanceInput.replace(',', '.'));
    if (isFinite(real)) {
      haptic.success();
      const netWithoutOffset = balance - offset;
      const newOffset = real - netWithoutOffset;
      setOffset(newOffset);
    }
    setEditingBalance(false);
  };

  const people = usePeopleStore((st) => st.people);
  // Moduły (2026-12-12): bez Pojazdów znika przycisk auta, bez Pracy kafel Praca (opłata zajmuje cały rząd).
  const carOn = useModule('vehicles');
  const workOn = useModule('work');
  const recent = useMemo(
    () => [...expenses].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [expenses],
  );
  // Płatności w obcej walucie bez kwoty PLN (2026-11-11) — widoczny licznik w
  // nagłówku "Ostatnich transakcji", stuknięcie otwiera najstarszą do
  // uzupełnienia (po zapisie licznik spada, kolejne stuknięcie → następna).
  // Do zatwierdzenia z banku (2026-12-08, user: „mogą się pokazywać na Finansach w kafelkach jako do
  // zatwierdzenia/odrzucenia”) — na górze Ostatnich transakcji, ✓ / ✗ od razu; stuknięcie = pełny przegląd.
  const bankPending = useBankQueue((st) => st.pending);
  // Brak „Dostępu do powiadomień” przy włączonym banku = nic się nie łapie (2026-12-20) — widać to od razu tutaj.
  const bankOn = useBankQueue((st) => st.enabled);
  const bankAccess = useBankListenerAccess(bankOn);
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const acceptPending = async (p: PendingBankTx) => {
    if (acceptingId) return;
    haptic.success(); setAcceptingId(p.id);
    try { await acceptPendingBankTx(p); } finally { setAcceptingId(null); }
  };
  const PENDING_SHOWN = 3;
  // Przelew przychodzący: „wypłata?” → z której pracy (2026-12-08). Przy ✓ bankCommit uczy nadawcę jako szablon.
  const updatePending = useBankQueue((st) => st.update);
  const [payFor, setPayFor] = useState<PendingBankTx | null>(null);
  const pendingFx = useMemo(
    () => expenses.filter((e) => pendingFxOf(e)).sort((a, b) => a.date.localeCompare(b.date)),
    [expenses],
  );

  const splitTotal = useMemo(
    () => round2(parseZl(wydatkiData.fixed.total) + parseZl(wydatkiData.food.total) + parseZl(wydatkiData.variable.total)),
    [wydatkiData],
  );
  const split = useMemo(() => {
    const fixed = parseZl(wydatkiData.fixed.total);
    const food = parseZl(wydatkiData.food.total);
    const variable = parseZl(wydatkiData.variable.total);
    const min = fixed + food + variable > 0 ? 0.001 : 0; // pusty miesiąc = pusty pasek (StackBar total 0)
    // `Math.max(…, 0.001)` TYLKO dla proporcji słupka (StackBar dzieli szerokość
    // przez `value` — zero zniknęłoby zamiast dać 3px minimum z DESIGN.md), NIE
    // dla `splitTotal` wyżej (ten pokazuje PRAWDZIWĄ sumę, nie podłogę 0,001 ×3).
    return [
      // Szarości (2026-11-23, user: "kolory tylko czerwony/zielony = wychodzi/przychodzi,
      // kategorie białym pinem, kolory dopiero w środku").
      { value: Math.max(fixed, min), color: SPLIT_GRAY[0], label: 'Stałe' },
      { value: Math.max(food, min), color: SPLIT_GRAY[1], label: 'Jedzenie' },
      { value: Math.max(variable, min), color: SPLIT_GRAY[2], label: 'Zmienne' },
    ];
  }, [wydatkiData]);

  // Budżety (2026-11-13): najpilniejsze 3 na kafelku, reszta i ustawienia w sheecie.
  const budgets = useBudgetsStore((st) => st.budgets);
  const budgetStats = useMemo(() => budgetStatuses(budgets, expenses, now), [budgets, expenses, now]);
  const [budgetOpen, setBudgetOpen] = useState(false);
  // Zakładka popupu Wydatki: "Podział" → Stałe, kafel Zmienne · kategorie → Zmienne.
  const [wydatkiTab, setWydatkiTab] = useState<WydatkiTab>('fixed');

  useCategoriesVersion(); // nazwy kategorii w podpisach transakcji
  const budOver = budgetStats.some((b) => b.level === 'over');

  return (
    <Screen
      title="Finanse"
      right={(
        <Text style={T.small} numberOfLines={1}>
          {isEn ? '' : `${wydatkiData.month.toUpperCase()} · `}{now.toLocaleDateString('en-US', { month: 'long' }).toUpperCase()} {now.getFullYear()}
        </Text>
      )}
    >
      {/* Saldo na 3 kolumny + po prawej Produkty/Pojazdy (2026-11-11, user: "w
          JEDZENIE KATEGORIE w kafelku są randomowo PRODUKTY I POJAZDY bez sensu...
          już wolę po prawej skrócić kafelek SUMY KONTA i po prawej zrobić dwa
          przyciski"). Wcześniej dwa malutkie linki pod nagłówkiem kafla Jedzenia —
          ani nie pasowały tematycznie (Pojazdy ≠ jedzenie), ani nie dało się w
          nie wygodnie trafić. Kolumna bez własnej szerokości: dwa `Tile span={1}`
          ją wyznaczają, `alignItems:'stretch'` Row'a daje jej wysokość Salda. */}
      <Row>
        <Tile span={3} onPress={openEditBalance}>
          {/* Stosiki monet (2026-11-24) — za kwotą, w prawym dolnym rogu kafla. */}
          <MoneyScene react={moneyReact} />
          <Cap l="Saldo" r="stuknij, by ustawić" />
          <BalanceNumber react={moneyReact} balance={balance} curStyle={s.balanceCur} />
          <View style={s.balanceSumRow}>
            {/* Zero bez koloru (2026-12-20): kolor tylko, gdy coś znaczy — „−0,00” na czerwono przy pustym miesiącu mylił. */}
            <Text style={[s.balanceIn, !monthIncome && s.balanceZero]}>+{fmtAmount(monthIncome)}</Text>
            <Text style={[s.balanceOut, !monthExpense && s.balanceZero]}>−{fmtAmount(monthExpense)}</Text>
          </View>
        </Tile>
        <View style={s.sideCol}>
          <Tile span={1} center style={s.sideBtn} onPress={() => setProductsOpen(true)} accessibilityLabel="Produkty">
            <Package size={19} color={C.txt} />
          </Tile>
          {carOn && (
            <Tile span={1} center style={s.sideBtn} onPress={() => router.push('/vehicles')} accessibilityLabel="Pojazdy">
              <Car size={19} color={C.txt} />
            </Tile>
          )}
          {/* Wymiany domowe (2026-11-13): filtry, końcówki szczoteczki… — zakupy z
              paragonów podpowiadają wymianę, stąd przy Finansach (jak Pojazdy). */}
          <Tile span={1} center style={s.sideBtn} onPress={() => router.push('/replacements' as any)} accessibilityLabel="Wymiany">
            <RefreshCw size={19} color={C.txt} />
          </Tile>
        </View>
      </Row>

      {/* Wydatki — JEDEN kafel (2026-11-22 merge; 2026-11-23, user: "zostawić tylko Zmienne vs
          Jedzenie vs Stałe, 3 odcienie i tyle — szczegóły dopiero po wejściu"): pasek w 3 szarościach
          + 3 kolumny (kwota i udział). Stuknięcie kolumny = okno Wydatki na tej grupie, reszta
          kafla = okno na Jedzeniu; 🎯 = limity. */}
      <Row>
        <Tile span={4} onPress={() => { setWydatkiTab('food'); setWydatkiOpen(true); }} accessibilityLabel="Wydatki — szczegóły">
          <View style={s.wxHead}>
            <Text style={T.cap}>Wydatki · {wydatkiData.month}</Text>
            <View style={{ flex: 1 }} />
            <Text style={s.wxTotal}>{money(splitTotal)} zł</Text>
            <TouchableOpacity onPress={() => { haptic.tap(); setBudgetOpen(true); }} hitSlop={8} style={s.wxIcon} accessibilityLabel="Limity (budżety)">
              <Target size={15} color={C.mut} />
              {budOver && <View style={s.budDot} />}
            </TouchableOpacity>
          </View>
          <StackBar parts={split} height={12} legend={false} />
          <View style={s.grpRow}>
            {split.map((p, i) => {
              const k = (['fixed', 'food', 'variable'] as const)[i];
              const v = p.value < 0.01 ? 0 : p.value;
              return (
                <TouchableOpacity key={k} style={s.grp} onPress={() => { haptic.tap(); setWydatkiTab(k); setWydatkiOpen(true); }} activeOpacity={0.7} accessibilityLabel={`${p.label}: ${money(v)} zł`}>
                  <View style={s.grpTop}>
                    <View style={[s.grpDot, { backgroundColor: p.color }]} />
                    <Text style={s.grpName}>{p.label}</Text>
                  </View>
                  <Text style={s.grpVal} numberOfLines={1}>{money(v)}</Text>
                  <Text style={s.grpPct} numberOfLines={1}>{splitTotal > 0 ? `${Math.round((v / splitTotal) * 100)}%` : '–'}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </Tile>
      </Row>

      <Row>
        {workOn && (
        <Tile span={2} onPress={() => { haptic.tap(); router.push('/work'); }}>
          <Cap l="Praca" r={work?.rate != null ? `${money(work.rate)} zł/h` : undefined} />
          {!work ? (
            <Text style={[T.small, s.workEmpty]}>Dodaj pracodawcę</Text>
          ) : (
            <>
              <FitText style={[T.num, s.workPay, !work.nextPay && { color: C.dim }]} numberOfLines={1} minimumFontScale={0.45}>
                {work.earned != null ? `≈${money(work.earned)}` : work.nextPay ? `≈${money(work.nextPay.amount)}` : '—'}
                <Text style={s.workPayCur}> zł</Text>
              </FitText>
              <Text style={s.workSub} numberOfLines={1}>
                {/* Etat (2026-12-06): zarobione w tym miesiącu do teraz + data najbliższej wypłaty. */}
                {work.earned != null
                  ? `zarobione${work.nextPay?.date ? ` · wypłata ${work.nextPay.date.slice(8, 10)}.${work.nextPay.date.slice(5, 7)}` : ''}`
                  : work.nextPay ? `wypłata za ${PAY_MONTHS[Number(work.nextPay.month.slice(5, 7)) - 1]}` : work.rate != null ? 'brak zmian w kalendarzu' : 'brak stawki'}
              </Text>
              {work.hoursPlanned != null && work.hoursDone != null && (
                <View style={s.workHours}>
                  <View style={s.workTrack}>
                    <View style={[s.workFill, { width: `${work.hoursPlanned > 0 ? Math.min(100, (work.hoursDone / work.hoursPlanned) * 100) : 0}%` }]} />
                  </View>
                  <Text style={s.workHoursText} numberOfLines={1}>
                    {fmtHours(work.hoursDone)} / {fmtHours(work.hoursPlanned)} h
                  </Text>
                </View>
              )}
            </>
          )}
        </Tile>
        )}
        {/* 2026-11-11 (user: "żeby pisało ile dni, jaka data... taki jak z pracą
            kafelek, żeby więcej informacji było") — ten sam układ co Praca obok:
            nazwa w nagłówku (+ "z historii" dla przewidywanych z wydatków),
            duże dni, data z dniem tygodnia, kwota + ile kolejnych w 30 dni. */}
        <Tile span={workOn ? 2 : 4} onPress={() => { haptic.tap(); router.push('/subscriptions'); }}>
          <Cap l={nextDue ? nextDue.name : 'Najbliższa opłata'} r={nextDue?.kind === 'bill' ? 'z historii' : undefined} />
          {!nextDue ? (
            <Text style={[T.small, s.workEmpty]}>Brak stałych opłat</Text>
          ) : (
            <>
              <Text style={[T.num, s.workPay]} numberOfLines={1}>
                {nextDue.daysUntil < 0 ? 'zaległe' : nextDue.daysUntil === 0 ? 'dziś' : nextDue.daysUntil === 1 ? 'jutro' : nextDue.daysUntil}
                {nextDue.daysUntil > 1 && <Text style={s.workPayCur}> dni</Text>}
              </Text>
              <Text style={s.workSub} numberOfLines={1}>{fmtDueDate(nextDue.dueDate)}</Text>
              <View style={s.dueFoot}>
                <Text style={[s.workHoursText, nextDue.fx && { color: C.warn }]} numberOfLines={1}>
                  {nextDue.fx ? formatFx(nextDue.fx) : `${fmtAmount(nextDue.amount)} zł`}
                </Text>
                {moreSoon > 0 && <Text style={s.workSub} numberOfLines={1}>+{moreSoon} w 30 dni</Text>}
              </View>
            </>
          )}
        </Tile>
      </Row>

      <Row flex={1}>
        <Tile span={4}>
          <TouchableOpacity
            style={s.capRow}
            onPress={() => { haptic.tap(); setTransactionsOpen(true); }}
            activeOpacity={0.6}
            disabled={expenses.length === 0}
          >
            <Text style={T.cap}>Ostatnie transakcje</Text>
            {pendingFx.length > 0 && (
              <TouchableOpacity
                style={s.fxBadge}
                onPress={() => { haptic.tap(); setEditingExpense(pendingFx[0]); }}
                hitSlop={6}
                activeOpacity={0.7}
                accessibilityLabel="Uzupełnij kwotę w PLN"
              >
                <Text style={s.fxBadgeText}>
                  {pendingFx.length === 1 ? `${formatFx(pendingFxOf(pendingFx[0])!)} → wpisz PLN` : `${pendingFx.length} w obcej walucie → wpisz PLN`}
                </Text>
              </TouchableOpacity>
            )}
            {expenses.length > 0 && (
              <View style={s.seeAllRow}>
                <Text style={T.capR}>wszystkie</Text>
                <ChevronRight size={12} color={C.mut} />
              </View>
            )}
          </TouchableOpacity>
          {bankOn && bankAccess === 'denied' && (
            <TouchableOpacity style={s.accessRow} activeOpacity={0.7} onPress={() => { haptic.tap(); openBankListenerSettings(); }}>
              <View style={s.txTextCol}>
                <Text style={T.row} numberOfLines={1}>Bank nic nie łapie</Text>
                <Text style={[T.rowSub, { color: C.warnTxt }]} numberOfLines={2}>Brak dostępu do powiadomień — stuknij i włącz Sapp</Text>
              </View>
              <ChevronRight size={16} color={C.mut} />
            </TouchableOpacity>
          )}
          {bankPending.slice(0, PENDING_SHOWN).map((p) => (
            <View key={p.id} style={s.pendRow}>
              <TouchableOpacity style={s.txTextCol} activeOpacity={0.6} onPress={() => { haptic.tap(); router.push('/bank-review' as any); }}>
                <Text style={T.row} numberOfLines={1}>{p.store || (p.direction === 'in' ? 'Przychód' : 'Płatność')}</Text>
                <Text style={[T.rowSub, { color: C.warnTxt }]} numberOfLines={1}>
                  {['do zatwierdzenia', p.dateISO ? txWhen(p.dateISO) : '', p.isPaycheck ? 'wypłata' : p.tags.join(', ')].filter(Boolean).join(' · ')}
                </Text>
              </TouchableOpacity>
              {p.direction === 'in' && (
                <TouchableOpacity style={[s.payChip, p.isPaycheck && s.payChipOn]} hitSlop={4} onPress={() => { haptic.tap(); setPayFor(p); }}>
                  <Text style={[s.payChipTxt, p.isPaycheck && { color: C.bg }]} numberOfLines={1}>
                    {p.isPaycheck ? (workEmployers.find((e) => e.id === p.paycheckEmployerId)?.name ?? 'wypłata') : 'wypłata?'}
                  </Text>
                </TouchableOpacity>
              )}
              <Text style={[s.txAmt, p.direction === 'in' && { color: C.ok }]}>
                {p.direction === 'in' ? '+' : '−'}{money(p.amount)}{p.currency && p.currency !== 'PLN' ? ` ${p.currency}` : ''}
              </Text>
              <TouchableOpacity style={s.pendNo} hitSlop={4} onPress={() => { haptic.tap(); rejectPendingBankTx(p); }} accessibilityLabel={`Odrzuć ${p.store}`}>
                <X size={15} color={C.mut} />
              </TouchableOpacity>
              <TouchableOpacity style={[s.pendYes, acceptingId === p.id && { opacity: 0.5 }]} hitSlop={4} disabled={!!acceptingId} onPress={() => acceptPending(p)} accessibilityLabel={`Zatwierdź ${p.store}`}>
                <Check size={15} color={C.bg} />
              </TouchableOpacity>
            </View>
          ))}
          {bankPending.length > PENDING_SHOWN && (
            <TouchableOpacity onPress={() => { haptic.tap(); router.push('/bank-review' as any); }} activeOpacity={0.6} style={s.pendMore}>
              <Text style={T.capR}>jeszcze {bankPending.length - PENDING_SHOWN} do zatwierdzenia ›</Text>
            </TouchableOpacity>
          )}
          {/* Wyższe wiersze (2026-11-24, user: "kafelki troszkę większe, tekst ledwo się mieści") —
              mniej wierszy, ale nazwa i podpis mają oddech. */}
          <FitList
            data={recent}
            minRowH={50}
            maxRowH={56}
            gap={6}
            emptyText="Dodaj pierwszą transakcję"
            onEmptyPress={() => { setEditingExpense(null); setAddOpen(true); }}
            renderItem={(e) => (
              // Wiersz jak w liście Transakcji (2026-11-17, user: "coś mi nie gra z Finansami"):
              // bez białej pigułki i surowej daty ISO — pasek kubła, nazwa, co w środku, kwota.
              <Item onPress={() => setEditingExpense(e)} accent={txColor(e)}>
                <View style={s.txTextCol}>
                  <Text style={T.row} numberOfLines={1}>{e.storeName || e.note || (isOwnTransfer(e) ? 'Przelew własny' : e.type === 'income' ? 'Przychód' : 'Wydatek')}</Text>
                  <View style={s.txSubRow}>
                    {/* Inny płatnik (2026-12-11): pigułka z imieniem na początku linii + fioletowa kwota. */}
                    {otherPayer(e) ? (
                      <View style={s.payerPill}><Text style={s.payerPillText} numberOfLines={1}>{payerLabel(e.payer, people)}</Text></View>
                    ) : bucketLabel(e) ? <View style={s.txPin} /> : null}
                    <Text style={[T.rowSub, { flex: 1 }]} numberOfLines={1}>{[bucketLabel(e), txWhen(e.date), txDetail(e)].filter(Boolean).join(' · ')}</Text>
                  </View>
                </View>
                {pendingFxOf(e) ? <Price amount={0} fx={pendingFxOf(e)} /> : (
                  <Text style={[s.txAmt, e.type === 'income' && { color: C.ok }, isOwnTransfer(e) && { color: C.mut }, otherPayer(e) && { color: FLOW_COLOR.other }]}>
                    {e.type === 'income' ? '+' : '−'}{money(e.amount)}
                  </Text>
                )}
              </Item>
            )}
          />
          {/* Dół kafla jak w Zadaniach (2026-12-13): „+” w swoim rzędzie zamiast pływać nad listą — na każdym
              rozmiarze ekranu zasłaniał kwotę ostatniej transakcji. Po lewej wejście w szukanie/filtry. */}
          <View style={s.txFoot}>
            <TouchableOpacity style={s.txFootBtn} onPress={() => { haptic.tap(); setTransactionsOpen(true); }} activeOpacity={0.7} accessibilityLabel="Szukaj i filtruj transakcje">
              <SlidersHorizontal size={16} color={C.mut} />
              <Text style={s.txFootTxt} numberOfLines={1}>Szukaj i filtry</Text>
            </TouchableOpacity>
            <View style={{ flex: 1 }} />
            <GlassAddButton onPress={() => { haptic.tap(); setAddOpen(true); }} accessibilityLabel="Nowy wydatek lub przychód" />
          </View>
        </Tile>
      </Row>

      <PayEmployerSheet sender={payFor?.store ?? null} current={payFor?.isPaycheck ? payFor.paycheckEmployerId ?? null : null}
        onPick={(id) => payFor && updatePending(payFor.id, id ? { isPaycheck: true, paycheckEmployerId: id } : { isPaycheck: false, paycheckEmployerId: undefined })}
        onClose={() => setPayFor(null)} />


      <LazyMount visible={addOpen || !!editingExpense}>
        <AddExpenseModal
          visible={addOpen || !!editingExpense}
          onClose={() => { setAddOpen(false); setEditingExpense(null); }}
          editingExpense={editingExpense}
          initialPasteText={pendingShareText}
          onInitialPasteTextConsumed={() => useShareReceiptStore.getState().clear()}
        />
      </LazyMount>
      <LazyMount visible={budgetOpen}>
        <BudgetSheet visible={budgetOpen} onClose={() => setBudgetOpen(false)} />
      </LazyMount>
      <LazyMount visible={productsOpen}>
        <ProductsModal visible={productsOpen} onClose={() => setProductsOpen(false)} />
      </LazyMount>
      <LazyMount visible={transactionsOpen}>
        <TransactionsModal
          visible={transactionsOpen}
          onClose={() => setTransactionsOpen(false)}
          expenses={expenses}
          onSelect={(e) => setEditingExpense(e)}
          onAdd={() => { setTransactionsOpen(false); setEditingExpense(null); setAddOpen(true); }}
        />
      </LazyMount>
      <LazyMount visible={wydatkiOpen}>
        <WydatkiModal
          visible={wydatkiOpen}
          onClose={() => setWydatkiOpen(false)}
          initialTab={wydatkiTab}
          expenses={expenses}
          today={now}
          onEditExpense={(e) => setEditingExpense(e)}
        />
      </LazyMount>

      <AppBottomSheet visible={editingBalance} onClose={() => setEditingBalance(false)} scrollable={false} initialFocusRef={balanceInputRef}>
        <View style={s.editCard}>
          <Text style={s.editTitle}>Ustaw aktualne saldo</Text>
          <Text style={s.editHint}>Tyle realnie masz teraz na koncie — appka doliczy od tego wszystkie kolejne wydatki/przychody kartą.</Text>
          <View style={s.editInputRow}>
            <TextInput
              ref={balanceInputRef}
              value={balanceInput}
              onChangeText={setBalanceInput}
              keyboardType="decimal-pad"
              style={s.editInput}
              onSubmitEditing={saveBalance}
            />
            <Text style={s.editCurrency}>zł</Text>
          </View>
          <View style={s.editActions}>
            <TouchableOpacity onPress={() => { haptic.tap(); setEditingBalance(false); }} style={s.editCancelBtn}>
              <Text style={s.editCancelLabel}>Anuluj</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={saveBalance} style={s.editSaveBtn}>
              <Text style={s.editSaveLabel}>Zapisz</Text>
            </TouchableOpacity>
          </View>
        </View>
      </AppBottomSheet>
    </Screen>
  );
}

// Wypełnienie pigułki budżetu = % limitu, stonowane (user: "czerwony za bardzo się rzuca").

const makeS = themedStyles((c) => StyleSheet.create({
  capRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  seeAllRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  fxBadge: { flexShrink: 1, marginHorizontal: 8, borderWidth: 1, borderColor: C.warn, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  fxBadgeText: { fontSize: 10, fontFamily: 'Inter_700Bold', color: C.warn },

  balanceCur: { fontSize: 13, fontFamily: 'Inter_700Bold', color: C.mut },
  balanceSumRow: { flexDirection: 'row', gap: spacing[4], marginTop: spacing[2] },
  balanceIn: { fontSize: 12, fontFamily: 'Inter_700Bold', color: C.ok },
  balanceOut: { fontSize: 12, fontFamily: 'Inter_700Bold', color: C.warn },
  balanceZero: { color: C.mut },

  sideCol: { gap: S.gap },
  budgetOf: { fontSize: 11, fontFamily: 'Inter_700Bold', color: C.mut },
  sideBtn: { flex: 1, padding: 4, gap: 2 },

  workEmpty: { marginTop: spacing[3] },
  workPay: { marginTop: spacing[2] },
  workPayCur: { fontSize: 12, fontFamily: 'Inter_700Bold', color: C.mut, letterSpacing: 0 },
  workSub: { fontSize: 10, fontFamily: 'Inter_600SemiBold', color: C.mut, marginTop: 2 },
  workHours: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing[2] },
  workTrack: { flex: 1, height: 4, borderRadius: 2, backgroundColor: C.in2, overflow: 'hidden' },
  workFill: { height: 4, borderRadius: 2, backgroundColor: C.hi },
  dueFoot: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 6, marginTop: spacing[2] },
  workHoursText: { fontSize: 10, fontFamily: 'Inter_700Bold', color: C.txt, fontVariant: ['tabular-nums'] },

  txTextCol: { flex: 1, minWidth: 0 },
  txSubRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  payerPill: { paddingHorizontal: 7, paddingVertical: 1, borderRadius: 999, backgroundColor: FLOW_COLOR.other + '26', maxWidth: 110 },
  payerPillText: { fontSize: 11, fontFamily: 'Inter_700Bold', color: FLOW_COLOR.other },
  txPin: { width: 5, height: 5, borderRadius: 3, backgroundColor: C.hi },
  pendRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 50, paddingHorizontal: 12, marginBottom: 6, borderRadius: 12, borderWidth: 1, borderColor: C.warn, borderStyle: 'dashed' },
  pendNo: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: C.in2 },
  pendYes: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: C.ok },
  payChip: { maxWidth: 90, borderWidth: 1, borderColor: C.ok, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 3 },
  payChipOn: { backgroundColor: C.ok },
  payChipTxt: { fontSize: 10.5, fontFamily: 'Inter_700Bold', color: C.ok },
  pendMore: { alignSelf: 'flex-end', marginBottom: 6 },
  accessRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 50, paddingHorizontal: 12, marginBottom: 6, borderRadius: 12, borderWidth: 1, borderColor: C.warn, borderStyle: 'dashed' },
  txAmt: { fontSize: 13, fontFamily: 'Inter_900Black', color: C.hi, fontVariant: ['tabular-nums'] },

  txFoot: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
  txFootBtn: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 48, paddingHorizontal: 4 },
  txFootTxt: { fontSize: 14, fontFamily: 'Inter_800ExtraBold', color: C.mut },

  editCard: { gap: spacing[2] },
  editTitle: { fontSize: 16, fontFamily: 'Inter_900Black', color: c.text.primary },
  editHint: { fontSize: 11.5, fontFamily: 'Inter_500Medium', color: c.text.muted, lineHeight: 16 },
  editInputRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing[2],
    backgroundColor: c.bg.elevated, borderRadius: radius.md, borderWidth: 1, borderColor: c.border.default,
    paddingHorizontal: spacing[3], marginTop: spacing[1],
  },
  editInput: { flex: 1, fontSize: 20, fontFamily: 'Inter_900Black', color: c.text.bright, paddingVertical: spacing[2] },
  editCurrency: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.muted },
  editActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing[2], marginTop: spacing[1] },
  editCancelBtn: { paddingHorizontal: spacing[3], paddingVertical: spacing[2] },
  editCancelLabel: { fontSize: 12.5, fontFamily: 'Inter_700Bold', color: c.text.muted },
  editSaveBtn: { paddingHorizontal: spacing[4], paddingVertical: spacing[2], borderRadius: radius.md, backgroundColor: c.text.bright },
  editSaveLabel: { fontSize: 12.5, fontFamily: 'Inter_900Black', color: c.bg.primary },
  wxHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  wxTotal: { fontSize: 13, fontFamily: 'Inter_900Black', color: C.hi, fontVariant: ['tabular-nums'] },
  wxIcon: { padding: 2 },
  grpRow: { flexDirection: 'row', gap: 6, marginTop: 8 },
  grp: { flex: 1, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 10, backgroundColor: C.in },
  grpTop: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  grpDot: { width: 7, height: 7, borderRadius: 4 },
  grpName: { fontSize: 10.5, fontFamily: 'Inter_700Bold', color: C.mut },
  grpVal: { fontSize: 14, fontFamily: 'Inter_900Black', color: C.txt, marginTop: 2, fontVariant: ['tabular-nums'] },
  grpPct: { fontSize: 10.5, fontFamily: 'Inter_700Bold', color: C.mut, marginTop: 1, fontVariant: ['tabular-nums'] },
  budDot: { position: 'absolute', top: 0, right: 0, width: 6, height: 6, borderRadius: 3, backgroundColor: C.warn },
}));
