import { isEn } from '@/i18n';
import FitText from '@/ui/FitText';
import MoneyScene, { useMoneyReaction, useCountUp, type MoneyReaction } from '@/components/finances/MoneyScene';
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import LazyMount from '@/components/design/LazyMount';
import { View, Text, StyleSheet, TouchableOpacity, useWindowDimensions, Pressable } from 'react-native';
import GlassAddButton from '@/ui/GlassAddButton';
import { router, useLocalSearchParams } from 'expo-router';
import { clearParams } from '@/services/nav';
import { spot } from '@/services/spots';
import { Package, Car, ChevronRight, RefreshCw, Target, Check, X, SlidersHorizontal } from 'lucide-react-native';
import { useBankQueue, type PendingBankTx } from '@/store/bankQueueStore';
import { useBankListenerAccess, openBankListenerSettings } from '@/services/bankListener';
import { acceptPendingBankTx, rejectPendingBankTx } from '@/services/bankCommit';
import { unansweredTwin, twinName } from '@/utils/bankNotification';
import PayEmployerSheet from '@/components/work/PayEmployerSheet';
import { spacing, radius, themedStyles } from '@/theme';
import { Screen, Row, Tile, Cap, FitList, Item, StackBar } from '@/ui/layout';
import { C, R, T, S } from '@/ui/theme';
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
import { useExpensesStore } from '@/store/expensesStore';
import { usePeopleStore } from '@/store/peopleStore';
import { useModule } from '@/store/modulesStore';
import { useDashboardLayoutStore } from '@/store/dashboardLayoutStore';
import { shownIn } from '@/utils/dashboardLayout';
import { payerLabel } from '@/utils/payer';
import { useShareReceiptStore } from '@/store/shareReceiptStore';
import { useWorkStore } from '@/store/workStore';
import { useCalendarStore } from '@/store/calendarStore';
import { useSubscriptionsStore } from '@/store/subscriptionsStore';
import { workMonthProgress } from '@/utils/workMonth';
import { upcomingPayments } from '@/utils/recurringBills';
import { accountBalance, accountOut, affectsBalance } from '@/utils/balance';
import { isOwnTransfer } from '@/utils/fixedVariable';
import { countsAsIncome, netSpent } from '@/utils/refund';
import { txDetail, txColor, bucketLabel, grayRamp, otherPayer, FLOW_COLOR } from '@/utils/txGroup';
import { monthShort } from '@/utils/trend';
import { useBalanceStore } from '@/store/balanceStore';
import { useWydatkiData } from '@/hooks/useWydatkiData';
import AmountCol, { TxAmount } from '@/components/finances/AmountCol';
import NumPadSheet from '@/components/design/NumPadSheet';
import PaydaySheet, { paydayHead } from '@/components/finances/PaydaySheet';
import { usePaydayPlan } from '@/hooks/usePaydayPlan';
import { usePaydayStore } from '@/store/paydayStore';
import { usePopupStore } from '@/store/popupStore';
import { haptic } from '@/utils/haptics';
import { useToday } from '@/hooks/useMinuteClock';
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
// "środa, 09.12" — data płatności na kaflu Stałych opłat.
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
  const [sumRight, setSumRight] = useState(0);   // koniec „+wpływy −wydatki” — stosiki monet zaczynają się dalej
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  // Wynik wyszukiwania (app/search.tsx) → otwórz ten wydatek do podglądu/edycji.
  const { expense: expenseParam, add: addParam, budget: budgetParam, warranty: warrantyParam } = useLocalSearchParams<{ expense?: string; add?: string; budget?: string; warranty?: string }>();
  // `add=1` — „Dodaj wydatek” z pierwszego startu.
  useEffect(() => { if (addParam === '1') { setAddOpen(true); clearParams('add'); } }, [addParam]);
  useEffect(() => {
    if (!expenseParam) return;
    const e = useExpensesStore.getState().expenses.find((x) => x.id === expenseParam);
    if (e) setEditingExpense(e);
    clearParams('expense');
  }, [expenseParam]);
  const [productsOpen, setProductsOpen] = useState(false);
  // Gwarancja z powiadomienia, Startu albo szukania: Produkty od razu na tej zakładce (`list` = sama lista).
  const [warrantyId, setWarrantyId] = useState<string | undefined>();
  useEffect(() => { if (warrantyParam) { setWarrantyId(warrantyParam); setProductsOpen(true); clearParams('warranty'); } }, [warrantyParam]);
  const [transactionsOpen, setTransactionsOpen] = useState(false);
  const [wydatkiOpen, setWydatkiOpen] = useState(false);
  const offset = useBalanceStore((st) => st.offset) ?? 0;
  const setOffset = useBalanceStore((st) => st.setOffset);
  const [editingBalance, setEditingBalance] = useState(false);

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
  const pendingShareImage = useShareReceiptStore((st) => st.pendingImage);
  useEffect(() => {
    if (pendingShareText || pendingShareImage) { setEditingExpense(null); setAddOpen(true); }
  }, [pendingShareText, pendingShareImage]);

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
  const today = useToday();
  const work = useMemo(
    () => (activeEmployer ? workMonthProgress(activeEmployer, [...calendarEvents, ...gcalEvents], expenses) : null),
    [activeEmployer, calendarEvents, gcalEvents, expenses, today], // eslint-disable-line react-hooks/exhaustive-deps
  );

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


  const balance = useMemo(() => accountBalance(expenses, offset), [expenses, offset]);
  const moneyReact = useMoneyReaction(balance);
  // „Do wypłaty” (2027-01-01): drugie oblicze kafla salda, liczone tylko, gdy je widać.
  const paydayOn = usePopupStore((st) => st.payday);
  const paydayView = usePaydayStore((st) => st.view) === 'payday' && paydayOn;
  const setPaydayView = usePaydayStore((st) => st.setView);
  const [paydayOpen, setPaydayOpen] = useState(false);
  const plan = usePaydayPlan(paydayView, expenses, balance, upcoming, now, dismissedBills);
  const monthKey = today.slice(0, 7);
  const monthIncome = useMemo(
    // Potrącenia z wypłaty (`payroll`) nie przeszły przez konto, więc nie ma ich też tutaj (2026-12-27).
    // Zwrot pod wydatek (2026-12-20, utils/refund.ts): nie jest przychodem, pomniejsza wydatek — różnica bez zmian.
    () => expenses.filter((e) => countsAsIncome(e) && affectsBalance(e) && !e.payroll && e.date.slice(0, 7) === monthKey).reduce((a, e) => a + e.amount, 0),
    [expenses, monthKey],
  );
  const monthExpense = useMemo(
    () => expenses.filter((e) => e.type === 'expense' && affectsBalance(e) && !e.payroll && !isOwnTransfer(e) && e.date.slice(0, 7) === monthKey)
      // tyle, ile zeszło z konta: z odznaczonymi pozycjami (`accountOut`), minus zwroty
      .reduce((a, e) => a + netSpent(e) + accountOut(e) - e.amount, 0),
    [expenses, monthKey],
  );

  const [minus, setMinus] = useState(false); // klawiatura nie ma minusa, debet to osobny przełącznik
  const openEditBalance = () => { setMinus(balance < 0); setEditingBalance(true); };
  const saveBalance = (v: number) => {
    haptic.success();
    setOffset((minus ? -v : v) - (balance - offset));
    setEditingBalance(false);
  };

  const people = usePeopleStore((st) => st.people);
  // Moduły (2026-12-12): bez Pojazdów znika przycisk auta, bez Pracy kafel Praca (opłata zajmuje cały rząd).
  const carOn = useModule('vehicles');
  const workOn = useModule('work');
  const layout = useDashboardLayoutStore((st) => st.fin);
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
  const twins = useMemo(() => new Map(bankPending.map((p) => [p.id, unansweredTwin(p, expenses)])), [bankPending, expenses]);
  const acceptPending = async (p: PendingBankTx) => {
    if (acceptingId) return;
    haptic.success(); setAcceptingId(p.id);
    try { await acceptPendingBankTx(p, { undo: true }); } finally { setAcceptingId(null); }
  };
  // Ile kart „do zatwierdzenia” na niskim ekranie (2026-12-26): przy trzech stopka z „+” wypadała poza kafel.
  const { height: winH, width: winW } = useWindowDimensions();
  const PENDING_SHOWN = winH < 760 ? 1 : winH < 860 ? 2 : 3;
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
  useEffect(() => { if (budgetParam) { setBudgetOpen(true); clearParams('budget'); } }, [budgetParam]); // powiadomienie o budżecie
  // Zakładka popupu Wydatki: "Podział" → Stałe, kafel Zmienne · kategorie → Zmienne.
  const [wydatkiTab, setWydatkiTab] = useState<WydatkiTab>('fixed');

  useCategoriesVersion(); // nazwy kategorii w podpisach transakcji
  const budOver = budgetStats.some((b) => b.level === 'over');

  // ── Rzędy (kolejność i ukrywanie: Ustawienia → Układ ekranów, `utils/dashboardLayout.ts` LAYOUTS.fin) ──
  // Saldo na 3 kolumny + po prawej Produkty/Pojazdy (2026-11-11, user: "w
  // JEDZENIE KATEGORIE w kafelku są randomowo PRODUKTY I POJAZDY bez sensu...
  // już wolę po prawej skrócić kafelek SUMY KONTA i po prawej zrobić dwa
  // przyciski"). Wcześniej dwa malutkie linki pod nagłówkiem kafla Jedzenia —
  // ani nie pasowały tematycznie (Pojazdy ≠ jedzenie), ani nie dało się w
  // nie wygodnie trafić. Kolumna bez własnej szerokości: dwa `Tile span={1}`
  // ją wyznaczają, `alignItems:'stretch'` Row'a daje jej wysokość Salda.
  // 2026-12-25 (user: „mniejsze, bo to tylko buttony”): kolumna ma stałe 48, resztę szerokości bierze Saldo.
  const balanceRow = () => (
      <Row>
        <Tile spot="fin-balance" style={s.balanceTile} onPress={plan ? () => { haptic.tap(); setPaydayOpen(true); } : openEditBalance}>
          {paydayOn && (
            <View style={s.modeSwitch}>
              {(['balance', 'payday'] as const).map((m) => (
                <Pressable key={m} hitSlop={{ top: 10, bottom: 10 }} onPress={() => { haptic.select(); setPaydayView(m); }} style={[s.modeBtn, paydayView === (m === 'payday') && s.modeBtnOn]}
                  accessibilityRole="button" accessibilityState={{ selected: paydayView === (m === 'payday') }}>
                  <Text style={[s.modeTxt, paydayView === (m === 'payday') && s.modeTxtOn]}>{m === 'payday' ? 'do wypłaty' : 'saldo'}</Text>
                </Pressable>
              ))}
            </View>
          )}
          {plan ? (() => {
            const h = paydayHead(plan);
            return (
              <>
                <FitText style={[T.numXl, h.bad && { color: C.warnInk }]} numberOfLines={1} minimumFontScale={0.6}>{h.big} <Text style={[s.balanceCur, { letterSpacing: 0 }]}>{h.unit}</Text></FitText>
                <View style={[s.cornerLine, { marginTop: spacing[2], marginBottom: 0 }]}>
                  <Text style={s.paydaySub} numberOfLines={1}>{h.sub}</Text>
                  {plan.days > 1 && <Text style={s.paydaySub} numberOfLines={1}>{`${plan.payday.source === 'month' ? 'do' : 'wypłata'} ${plan.payday.date.slice(8, 10)}.${plan.payday.date.slice(5, 7)}`}</Text>}
                </View>
              </>
            );
          })() : <>
          {/* Stosiki monet (2026-11-24) — za kwotą, w prawym dolnym rogu kafla. */}
          <MoneyScene react={moneyReact} textRight={sumRight} />
          {!paydayOn && <Cap l="Saldo" r={moneyReact.ev ? undefined : 'stuknij, by ustawić'} />}
          <BalanceNumber react={moneyReact} balance={balance} curStyle={s.balanceCur} />
          <View style={s.balanceSumRow} onLayout={(e) => { const { x, width } = e.nativeEvent.layout; setSumRight(Math.round(x + width)); }}>
            {/* Zero bez koloru (2026-12-20): kolor tylko, gdy coś znaczy — „−0,00” na czerwono przy pustym miesiącu mylił. */}
            <Text style={[s.balanceIn, !monthIncome && s.balanceZero]}>+{fmtAmount(monthIncome)}</Text>
            <Text style={[s.balanceOut, !monthExpense && s.balanceZero]}>−{fmtAmount(monthExpense)}</Text>
          </View>
          </>}
        </Tile>
        <View style={s.sideCol} ref={spot('fin-side')} collapsable={false}>
          <Tile span={1} center style={s.sideBtn} onPress={() => setProductsOpen(true)} accessibilityLabel="Produkty">
            <Package size={18} color={C.txt} />
          </Tile>
          {carOn && (
            <Tile span={1} center style={s.sideBtn} onPress={() => router.push('/vehicles')} accessibilityLabel="Pojazdy">
              <Car size={18} color={C.txt} />
            </Tile>
          )}
          {/* Wymiany domowe (2026-11-13): filtry, końcówki szczoteczki… — zakupy z
              paragonów podpowiadają wymianę, stąd przy Finansach (jak Pojazdy). */}
          <Tile span={1} center style={s.sideBtn} onPress={() => router.push('/replacements' as any)} accessibilityLabel="Wymiany">
            <RefreshCw size={18} color={C.txt} />
          </Tile>
        </View>
      </Row>
  );

  // Wydatki — JEDEN kafel (2026-11-22 merge; 2026-11-23, user: "zostawić tylko Zmienne vs
  // Jedzenie vs Stałe, 3 odcienie i tyle — szczegóły dopiero po wejściu"): pasek w 3 szarościach
  // + 3 kolumny (kwota i udział). Stuknięcie kolumny = okno Wydatki na tej grupie, reszta
  // kafla = okno na Jedzeniu (gdy jest co pokazać); 🎯 = limity.
  const spendRow = () => (
      <Row>
        <Tile spot="fin-spend" span={4} onPress={() => { setWydatkiTab(parseZl(wydatkiData.food.total) > 0 ? 'food' : parseZl(wydatkiData.variable.total) > 0 ? 'variable' : 'fixed'); setWydatkiOpen(true); }} accessibilityLabel="Wydatki — szczegóły">
          <View style={s.wxHead}>
            <Text style={T.cap}>Wydatki · {wydatkiData.month}</Text>
            <View style={{ flex: 1 }} />
            <FitText style={s.wxTotal} minimumFontScale={0.7}>{money(splitTotal)} zł</FitText>
            <TouchableOpacity onPress={() => { haptic.tap(); setBudgetOpen(true); }} hitSlop={8} style={s.wxIcon} accessibilityLabel={budOver ? 'Limity (budżety), limit przekroczony' : 'Limity (budżety)'}>
              <Target size={16} color={C.mut} />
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
                  <FitText style={s.grpVal} minimumFontScale={0.7}>{money(v)}</FitText>
                  <Text style={s.grpPct} numberOfLines={1}>{splitTotal > 0 ? `${Math.round((v / splitTotal) * 100)}%` : '–'}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </Tile>
      </Row>
  );

  const workRow = () => (
      <Row>
        {/* Praca z danymi w rogach jak auto w Pojazdach, opłata wąska (2026-12-25, user: „w lewym górnym kwota, trochę
            mniejsza, później czas pracy, progres na dole… a następna płatność mniejsza, bo to w większości pusty kafelek”). */}
        {workOn && (
        <Tile span={2.5} onPress={() => { haptic.tap(); router.push('/work'); }}>
          {!work ? (
            <><Cap l="Praca" /><Text style={[T.small, s.workEmpty]}>Dodaj pracodawcę</Text></>
          ) : (
            <>
              <View style={s.corners}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <FitText style={[s.cornerNum, !work.nextPay && { color: C.dim }]} minimumFontScale={0.6}>
                    {work.earned ? `≈${money(work.earned)}` : work.nextPay ? `≈${money(work.nextPay.amount)}` : '—'}
                    <Text style={s.cornerUnit}> zł</Text>
                  </FitText>
                  <FitText style={s.workSub} minimumFontScale={0.75}>
                    {/* Etat (2026-12-06): zarobione w tym miesiącu do teraz + data najbliższej wypłaty. */}
                    {work.earned
                      ? `zarobione${work.nextPay?.date ? ` · wypłata ${work.nextPay.date.slice(8, 10)}.${work.nextPay.date.slice(5, 7)}` : ''}`
                      : work.nextPay ? (winW < 380 ? `wypłata · ${monthShort(work.nextPay.month)}` : `wypłata za ${PAY_MONTHS[Number(work.nextPay.month.slice(5, 7)) - 1]}`) : work.rate != null ? 'brak zmian w kalendarzu' : 'brak stawki'}
                  </FitText>
                </View>
                {work.rate != null && (
                  <View style={s.cornerR}>
                    <Text style={s.cornerNumSm} numberOfLines={1}>{money(work.rate)}</Text>
                    <Text style={s.workSub} numberOfLines={1}>zł za godzinę</Text>
                  </View>
                )}
              </View>
              {work.hoursPlanned != null && work.hoursDone != null && (
                <View style={s.workBottom}>
                  <View style={s.cornerLine}>
                    <Text style={s.workHoursText} numberOfLines={1}>{fmtHours(work.hoursDone)} / {fmtHours(work.hoursPlanned)} h</Text>
                    <Text style={s.workSub} numberOfLines={1}>{work.hoursPlanned > work.hoursDone ? `zostało ${fmtHours(work.hoursPlanned - work.hoursDone)} h` : 'wszystko'}</Text>
                  </View>
                  <View style={s.workTrack}>
                    <View style={[s.workFill, { width: `${work.hoursPlanned > 0 ? Math.min(100, (work.hoursDone / work.hoursPlanned) * 100) : 0}%` }]} />
                  </View>
                </View>
              )}
            </>
          )}
        </Tile>
        )}
        <Tile span={workOn ? 1.5 : 4} onPress={() => { haptic.tap(); router.push('/subscriptions'); }}>
          {!nextDue ? (
            <><Cap l="Stałe opłaty" /><Text style={[T.small, s.workEmpty]}>Dodaj pierwszą</Text></>
          ) : (
            <>
              <FitText style={s.cornerNum} minimumFontScale={0.6}>
                {nextDue.daysUntil < 0 ? 'zaległe' : nextDue.daysUntil === 0 ? 'dziś' : nextDue.daysUntil === 1 ? 'jutro' : `za\u00a0${nextDue.daysUntil}`}
                {nextDue.daysUntil > 1 && <Text style={s.cornerUnit}> dni</Text>}
              </FitText>
              {/* „~” = przewidywana z historii wydatków, nie wpisana ręcznie */}
              <Text style={s.workSub} numberOfLines={1}>opłata · {nextDue.kind === 'bill' ? '~' : ''}{nextDue.dueDate.slice(8, 10)}.{nextDue.dueDate.slice(5, 7)}</Text>
              <View style={s.workBottom}>
                <Text style={s.workHoursText} numberOfLines={1}>{nextDue.name}</Text>
                <FitText style={[s.dueAmt, nextDue.fx && { color: C.warnInk }]} minimumFontScale={0.75}>
                  {nextDue.fx ? formatFx(nextDue.fx) : `${fmtAmount(nextDue.amount)} zł`}
                </FitText>
              </View>
            </>
          )}
        </Tile>
      </Row>
  );

  const recentRow = () => (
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
                  {pendingFx.length === 1 ? `${formatFx(pendingFxOf(pendingFx[0])!)} → PLN?` : `${pendingFx.length} bez kwoty PLN`}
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
              <AmountCol text={`${money(p.amount)}${p.currency && p.currency !== 'PLN' ? ` ${p.currency}` : ''}`}
                flow={p.direction === 'in' ? 'in' : 'out'} />
              <TouchableOpacity style={s.txTextCol} activeOpacity={0.6} onPress={() => { haptic.tap(); router.push('/bank-review' as any); }}>
                <Text style={T.row} numberOfLines={1}>{p.store || (p.direction === 'in' ? 'Przychód' : 'Płatność')}</Text>
                {/* Wpływ: „wypłata?” w podpisie (2026-12-25) — obok ✕ ✓ zabierała miejsce nazwie. */}
                <View style={s.txSubRow}>
                  {p.direction === 'in' && !twins.get(p.id) && (
                    <TouchableOpacity style={[s.payChip, p.isPaycheck && s.payChipOn]} hitSlop={4} onPress={() => { haptic.tap(); setPayFor(p); }}>
                      <Text style={[s.payChipTxt, p.isPaycheck && { color: C.bg }]} numberOfLines={1}>
                        {p.isPaycheck ? (workEmployers.find((e) => e.id === p.paycheckEmployerId)?.name ?? 'wypłata') : 'wypłata?'}
                      </Text>
                    </TouchableOpacity>
                  )}
                  <Text style={[T.rowSub, { color: C.warnTxt, flexShrink: 1 }]} numberOfLines={2}>
                    {twins.get(p.id) ? `to samo co „${twinName(twins.get(p.id)!)}”?` : p.flagReason ? p.flagReason : (p.direction === 'in' ? [p.dateISO ? txWhen(p.dateISO) : ''] : [p.fvOverride === 'transfer' ? 'Własny' : 'do zatwierdzenia', p.dateISO ? txWhen(p.dateISO) : '', p.tags.join(', ')]).filter(Boolean).join(' · ')}
                  </Text>
                </View>
              </TouchableOpacity>
              <TouchableOpacity style={s.pendNo} hitSlop={4} onPress={() => { haptic.tap(); rejectPendingBankTx(p); }} accessibilityLabel={`Odrzuć ${p.store}`}>
                <X size={15} color={C.mut} />
              </TouchableOpacity>
              {/* Coś nietypowego (kwota, przelew na własne konto) = najpierw przegląd, nie zatwierdzenie z rozpędu. */}
              {p.flagReason || twins.get(p.id) ? (
                <TouchableOpacity style={s.pendNo} hitSlop={4} onPress={() => { haptic.tap(); router.push('/bank-review' as any); }} accessibilityLabel={`Sprawdź ${p.store}`}>
                  <ChevronRight size={16} color={C.hi} />
                </TouchableOpacity>
              ) : <TouchableOpacity style={[s.pendYes, acceptingId === p.id && { opacity: 0.5 }]} hitSlop={4} disabled={!!acceptingId} onPress={() => acceptPending(p)} accessibilityLabel={`Zatwierdź ${p.store}`}>
                <Check size={15} color={C.bg} />
              </TouchableOpacity>}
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
            dropTight
            minRowH={50}
            maxRowH={56}
            gap={6}
            emptyText="Dodaj pierwszą transakcję"
            onEmptyPress={() => { setEditingExpense(null); setAddOpen(true); }}
            renderItem={(e) => (
              // Wiersz jak w liście Transakcji (2026-11-17, user: "coś mi nie gra z Finansami"):
              // bez białej pigułki i surowej daty ISO — pasek kubła, nazwa, co w środku, kwota.
              <Item onPress={() => setEditingExpense(e)} accent={txColor(e)} wide>
                <TxAmount e={e} />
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
            <GlassAddButton spot="fin-add" onPress={() => { haptic.tap(); setEditingExpense(null); setAddOpen(true); }} accessibilityLabel="Nowy wydatek lub przychód" />
          </View>
        </Tile>
      </Row>
  );
  const rows: Record<string, () => ReactNode> = { balance: balanceRow, spend: spendRow, work: workRow, recent: recentRow };
  // Bez ani jednego wydatku pasek z samymi zerami tylko zajmuje miejsce.
  const shown = shownIn('fin', layout).filter((id) => id !== 'spend' || expenses.length > 0);

  return (
    <Screen
      title="Finanse"
      right={(
        <Text style={T.small} numberOfLines={1}>
          {(isEn ? now.toLocaleDateString('en-US', { month: 'long' }) : wydatkiData.month).toUpperCase()} {now.getFullYear()}
        </Text>
      )}
    >
      {shown.map((id) => <Fragment key={id}>{rows[id]()}</Fragment>)}

      <PayEmployerSheet sender={payFor?.store ?? null} current={payFor?.isPaycheck ? payFor.paycheckEmployerId ?? null : null}
        onPick={(id) => payFor && updatePending(payFor.id, id ? { isPaycheck: true, paycheckEmployerId: id } : { isPaycheck: false, paycheckEmployerId: undefined })}
        onClose={() => setPayFor(null)} />


      <LazyMount visible={addOpen || !!editingExpense}>
        <AddExpenseModal
          visible={addOpen || !!editingExpense}
          onClose={() => { setAddOpen(false); setEditingExpense(null); }}
          editingExpense={editingExpense}
          initialPasteText={pendingShareText}
          initialPhoto={pendingShareImage}
          onInitialPasteTextConsumed={() => useShareReceiptStore.getState().clear()}
        />
      </LazyMount>
      <LazyMount visible={budgetOpen}>
        <BudgetSheet visible={budgetOpen} onClose={() => setBudgetOpen(false)} />
      </LazyMount>
      <LazyMount visible={productsOpen}>
        <ProductsModal visible={productsOpen} warranty={warrantyId} onClose={() => { setProductsOpen(false); setWarrantyId(undefined); }} />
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

      {plan && <PaydaySheet visible={paydayOpen} onClose={() => setPaydayOpen(false)} view={plan} onBalance={() => { haptic.tap(); openEditBalance(); }} />}

      <NumPadSheet visible={editingBalance} onClose={() => setEditingBalance(false)} title="Ustaw aktualne saldo" hint="Ile naprawdę masz teraz na koncie. Kolejne wydatki i przychody appka doliczy sama."
        label="Saldo" unit="zł" decimals={2} maxInt={7} initial={Math.abs(balance)}
        check={(v) => { const d = v == null ? 0 : round2((minus ? -v : v) - balance); return { text: v == null ? null : d === 0 ? 'tak jak w appce' : `${d > 0 ? '+' : '−'}${money(Math.abs(d))} zł względem appki` }; }}
        onSave={saveBalance}>
        <TouchableOpacity style={[s.minusChip, minus && s.minusOn]} onPress={() => { haptic.select(); setMinus((m) => !m); }} activeOpacity={0.8}
          accessibilityRole="switch" accessibilityState={{ checked: minus }}>
          <Text style={[s.minusTxt, minus && { color: C.bg }]}>Konto na minusie</Text>
        </TouchableOpacity>
      </NumPadSheet>
    </Screen>
  );
}

// Wypełnienie pigułki budżetu = % limitu, stonowane (user: "czerwony za bardzo się rzuca").

const makeS = themedStyles((c) => StyleSheet.create({
  capRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  seeAllRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  fxBadge: { flexShrink: 1, marginHorizontal: 8, borderWidth: 1, borderColor: C.warn, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  fxBadgeText: { fontSize: 11, fontFamily: 'Inter_700Bold', color: C.warnInk },

  // Ten sam przełącznik co „ciekawostka / notatka” w Daily.
  modeSwitch: { flexDirection: 'row', alignSelf: 'flex-start', gap: 2, padding: 2, borderRadius: R.chip, backgroundColor: C.in2, marginBottom: 6 },
  modeBtn: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: R.chip },
  modeBtnOn: { backgroundColor: C.tile },
  modeTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: C.mut },
  modeTxtOn: { color: C.hi },
  paydaySub: { flexShrink: 1, fontSize: 12, fontFamily: 'Inter_700Bold', color: C.mut },
  balanceCur: { fontSize: 13, fontFamily: 'Inter_700Bold', color: C.mut },
  balanceSumRow: { flexDirection: 'row', alignSelf: 'flex-start', gap: spacing[4], marginTop: spacing[2] },
  balanceIn: { fontSize: 12, fontFamily: 'Inter_700Bold', color: C.ok },
  balanceOut: { fontSize: 12, fontFamily: 'Inter_700Bold', color: C.warnInk },
  balanceZero: { color: C.mut },

  sideCol: { gap: S.gap },
  sideBtn: { flex: 1, width: 48, padding: 4 },
  balanceTile: { flex: 1, width: undefined, minWidth: 0 },

  workEmpty: { marginTop: spacing[3] },
  corners: { flexDirection: 'row', gap: 10 },
  cornerR: { alignItems: 'flex-end' },
  cornerNum: { fontSize: 20, lineHeight: 25, fontFamily: 'Inter_900Black', color: C.hi, letterSpacing: -0.6, fontVariant: ['tabular-nums'] },
  cornerNumSm: { fontSize: 15, lineHeight: 25, fontFamily: 'Inter_900Black', color: C.txt, letterSpacing: -0.3, fontVariant: ['tabular-nums'] },
  cornerUnit: { fontSize: 12, fontFamily: 'Inter_700Bold', color: C.mut, letterSpacing: 0 },
  cornerLine: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 6, marginBottom: 5 },
  workBottom: { marginTop: 'auto', paddingTop: spacing[3] },
  workSub: { fontSize: 11, fontFamily: 'Inter_600SemiBold', color: C.mut, marginTop: 2 },
  workTrack: { height: 4, borderRadius: 2, backgroundColor: C.in2, overflow: 'hidden' },
  workFill: { height: 4, borderRadius: 2, backgroundColor: C.hi },
  dueAmt: { fontSize: 12, fontFamily: 'Inter_900Black', color: FLOW_COLOR.out, marginTop: 2, fontVariant: ['tabular-nums'] },
  workHoursText: { fontSize: 12, fontFamily: 'Inter_700Bold', color: C.txt, fontVariant: ['tabular-nums'] },

  txTextCol: { flex: 1, minWidth: 0 },
  txSubRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  payerPill: { paddingHorizontal: 7, paddingVertical: 1, borderRadius: 999, backgroundColor: FLOW_COLOR.other + '26', maxWidth: 110 },
  payerPillText: { fontSize: 12, fontFamily: 'Inter_700Bold', color: FLOW_COLOR.other },
  txPin: { width: 5, height: 5, borderRadius: 3, backgroundColor: C.hi },
  pendRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 50, paddingLeft: 16, paddingRight: 12, marginBottom: 6, borderRadius: 12, borderWidth: 1, borderColor: C.warn, borderStyle: 'dashed' },
  pendNo: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: C.in2 },
  pendYes: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: C.ok },
  payChip: { maxWidth: 90, borderWidth: 1, borderColor: C.ok, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 3 },
  payChipOn: { backgroundColor: C.ok },
  payChipTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: C.ok },
  pendMore: { alignSelf: 'flex-end', marginBottom: 6 },
  accessRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 50, paddingHorizontal: 12, marginBottom: 6, borderRadius: 12, borderWidth: 1, borderColor: C.warn, borderStyle: 'dashed' },

  txFoot: { flexDirection: 'row', alignItems: 'center', marginTop: 6, flexShrink: 0, zIndex: 1 },
  txFootBtn: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 48, paddingHorizontal: 4 },
  txFootTxt: { fontSize: 14, fontFamily: 'Inter_800ExtraBold', color: C.mut },

  minusChip: { alignSelf: 'flex-start', marginTop: spacing[3], paddingHorizontal: spacing[3], paddingVertical: 7, borderRadius: radius.full, backgroundColor: c.ui.in },
  minusOn: { backgroundColor: c.text.bright },
  minusTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  wxHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  wxTotal: { fontSize: 13, fontFamily: 'Inter_900Black', color: C.hi, fontVariant: ['tabular-nums'] },
  // Same ikony na małych przyciskach (2026-12-30, user: „miały być same ikony”). Podpisy nie mieściły się i ucinały ikonę;
  // co robią, mówi podpowiedź „Skróty” z przewodnika i etykieta dla czytnika ekranu.
  wxIcon: { width: 32, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: C.in },
  grpRow: { flexDirection: 'row', gap: 6, marginTop: 8 },
  grp: { flex: 1, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 10, backgroundColor: C.in },
  grpTop: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  grpDot: { width: 7, height: 7, borderRadius: 4 },
  grpName: { fontSize: 12, fontFamily: 'Inter_700Bold', color: C.mut },
  grpVal: { fontSize: 14, fontFamily: 'Inter_900Black', color: C.txt, marginTop: 2, fontVariant: ['tabular-nums'] },
  grpPct: { fontSize: 12, fontFamily: 'Inter_700Bold', color: C.mut, marginTop: 1, fontVariant: ['tabular-nums'] },
  budDot: { position: 'absolute', top: 0, right: 0, width: 6, height: 6, borderRadius: 3, backgroundColor: C.warn },
}));

export { ErrorBoundary } from '@/components/ScreenError';
