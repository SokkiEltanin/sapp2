import { THRESHOLDS } from '@/utils/thresholds';
import { plural } from '@/utils/plural';
import { goBack, clearParams, openTab } from '@/services/nav';
import EmptyState from '@/components/design/EmptyState';
import { sortSubscriptions, monthlyCost, SUB_SORTS, type SubSort } from '@/utils/subscriptionSort';
import { removeWithUndo } from '@/services/undo';
import { useEffect, useMemo, useRef, useState } from 'react';
import MoreToggle from '@/components/design/MoreToggle';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Platform } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { openPicker } from '@/services/picker';
import { Repeat, Plus, Trash2, BellOff, Check, CalendarDays, X, RotateCcw, ChartColumn } from 'lucide-react-native';
import ScreenHeader, { HeaderButton } from '@/components/design/ScreenHeader';
import LazyMount from '@/components/design/LazyMount';
import BillYearSheet from '@/components/finances/BillYear';
import { colors } from '@/theme/colors';
import { spot } from '@/services/spots';
import { tr } from '@/i18n';
import FitText from '@/ui/FitText';
import { spacing, radius, themedStyles } from '@/theme';
import { useSubscriptionsStore } from '@/store/subscriptionsStore';
import { useExpensesStore } from '@/store/expensesStore';
import type { Expense } from '@/types/finances';
import { CYCLE_LABEL, type BillingCycle, type Subscription } from '@/types/subscriptions';
import { useToday } from '@/hooks/useMinuteClock';
import { rollOverdueSubscription, isDurationExpired, subscriptionEndDate, detectRecurringBills, billNextDue, upcomingPayments, leftToPay, splitSubs, nextUnpaidDue, billingDayOf, BILL_TYPES, SUB_SERVICES, type BillCandidate } from '@/utils/recurringBills';
import { todayISO, ymd } from '@/utils/date';
import { parseNumberInput } from '@/utils/numberInput';
import AmountCol from '@/components/finances/AmountCol';
import NumPad from '@/components/design/NumPad';
import PadField from '@/components/design/PadField';
import { useSheetPad } from '@/components/design/useSheetPad';
import { padText } from '@/utils/padEntry';
import { haptic } from '@/utils/haptics';
import { pendingFxOf, formatFx } from '@/utils/fx';
import FormFooter from '@/components/design/FormFooter';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { toDisplayDate, parseDisplayDate } from '@/utils/dateInput';
import { zl, money } from '@/utils/money';

// Ekran "Stałe opłaty" / Subskrypcje (2026-11-09, user: "czy w sapp mozemy
// eksportować szablony te do łapania powiadomien i stałych? Zeby przeniesc je do
// sapp2? I wtedy w kafelku tam w stałych opłatach zaznaczyć kiedy co musimy
// opłacić") — satelicki ekran (ten sam wzorzec co app/work.tsx/app/vehicles.tsx:
// SafeAreaView+ręczny header, jeden scroll). Port logiki cyklu rozliczeniowego z
// sapp (`utils/recurringBills.ts`'s nowa część — `advanceNextBillingDate`/
// `rollOverdueSubscription`/`isDurationExpired`), formularz UPROSZCZONY vs sapp:
// bez pola kategorii (sapp2 nie ma kategorii — patrz src/types/subscriptions.ts
// po pełny opis co ucięte i czemu, w tym ŚWIADOMIE pominięty bank-auto-matching).
//
// "Stałe opłaty" feeduje DWA miejsca: Finanse's "Najbliższa opłata" StatTile
// (app/(tabs)/finances.tsx) i Dashboard's "Najbliższe eventy" listę jako
// `kind:'bill'` wpisy (app/(tabs)/index.tsx) — ten typ już istniał w
// `DashData.upcoming` (projekt wcześniej przewidział rachunki tam), tylko nic go
// dotąd nie zasilało.

const CYCLES: BillingCycle[] = ['weekly', 'monthly', 'bimonthly', 'quarterly', 'halfyearly', 'yearly'];
const cycleOfMonths = (n: number): BillingCycle => (n >= 9 ? 'yearly' : n >= 5 ? 'halfyearly' : n >= 3 ? 'quarterly' : n === 2 ? 'bimonthly' : 'monthly');
const DURATION_OPTS = [0, 1, 2, 3, 6, 12];
const REMINDER_OPTS = [0, 1, 3, 7];

function daysUntil(isoDate: string, now = new Date()): number {
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  return Math.round((new Date(`${isoDate}T00:00:00`).getTime() - today.getTime()) / 86400000);
}
function urgencyColor(days: number): string {
  if (days <= 0) return colors.accent.redTxt;
  if (days <= 7) return colors.accent.orange;
  return colors.text.secondary;
}
function nextLabel(days: number): string {
  if (days < 0) return 'zaległa';
  if (days === 0) return 'dziś';
  if (days === 1) return 'jutro';
  return `za ${days} dni`;
}
interface FormState {
  name: string;
  amount: string;
  billingCycle: BillingCycle;
  nextBillingDate: string; // display DD.MM.RRRR
  // Czas trwania (2026-11-13, user: "z kalendarza lub wpisania"):
  // 'forever' | 'months' (wpisana liczba miesięcy) | 'date' (data końca).
  durationMode: 'forever' | 'months' | 'date';
  durationMonths: string;
  endDate: string; // display DD.MM.RRRR
  reminderDaysBefore: number;
  tags: string;
  note: string;
}
function emptyForm(): FormState {
  const d = new Date(); d.setDate(d.getDate() + 30);
  return {
    name: '', amount: '', billingCycle: 'monthly',
    nextBillingDate: toDisplayDate(ymd(d)),
    durationMode: 'forever', durationMonths: '', endDate: '', reminderDaysBefore: 3, tags: '', note: '',
  };
}
function subToForm(sub: Subscription): FormState {
  return {
    // Obca waluta bez kwoty PLN → puste pole (placeholder zaprasza do wpisania),
    // nie "0" wyglądające na już wypełnione.
    name: sub.name, amount: pendingFxOf(sub) ? '' : padText(sub.amount, 2), billingCycle: sub.billingCycle,
    nextBillingDate: toDisplayDate(sub.nextBillingDate),
    durationMode: sub.endDate ? 'date' : (sub.durationMonths ? 'months' : 'forever'),
    durationMonths: sub.durationMonths ? String(sub.durationMonths) : '',
    endDate: sub.endDate ? toDisplayDate(sub.endDate) : '',
    reminderDaysBefore: sub.reminderDaysBefore,
    tags: (sub.tags ?? []).join(', '), note: sub.note ?? '',
  };
}
const parseTags = (s: string): string[] => s.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean);

export default function SubscriptionsScreen() {
  const s = makeS();
  const insets = useSafeAreaInsets();
  const subscriptions = useSubscriptionsStore((st) => st.subscriptions);
  const addSubscription = useSubscriptionsStore((st) => st.addSubscription);
  const updateSubscription = useSubscriptionsStore((st) => st.updateSubscription);
  const deleteSubscription = (id: string) => {
    const sub = useSubscriptionsStore.getState().subscriptions.find((x) => x.id === id);
    if (sub) removeWithUndo(useSubscriptionsStore, 'subscriptions', sub, `Usunięto: ${sub.name}`);
  };
  const dismissedBills = useSubscriptionsStore((st) => st.dismissedBills);
  const dismissBill = useSubscriptionsStore((st) => st.dismissBill);
  const restoreBill = useSubscriptionsStore((st) => st.restoreBill);
  const expenses = useExpensesStore((st) => st.expenses);

  // "Wykryte z historii" (2026-11-11, user: "w stałych opłatach na kafelku...
  // jak klikam nic mi się nie pokazuje a tam pisze 28 dni do internet nie wiem
  // skąd") — Finanse/Dashboard od 2026-11-09 doliczają PRZEWIDYWANE rachunki
  // (`detectRecurringBills`: ten sam rachunek w ≥2 miesiącach), ale ten ekran
  // pokazywał tylko ręcznie dodane → klik w kafel prowadził w pustkę. Teraz
  // widać skąd się wzięły, można je zamienić w prawdziwą opłatę (przypomnienia,
  // własna data/kwota) albo odrzucić.
  const today = useToday(); // ekran otwarty przez północ: terminy i „do końca mies.” na nowy dzień (2026-12-29)
  const detected = useMemo(() => detectRecurringBills(expenses, subscriptions, dismissedBills), [expenses, subscriptions, dismissedBills, today]); // eslint-disable-line react-hooks/exhaustive-deps
  // Termin ten sam, co na Dashboardzie: w dniu płatności „dziś”, nie za miesiąc.
  const billDue = useMemo(() => new Map(upcomingPayments(expenses, subscriptions, new Date(), dismissedBills).map((p) => [p.id, p.dueDate])), [expenses, subscriptions, dismissedBills, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const dismissedNames = useMemo(
    () => dismissedBills.map((tag) => ({ tag, name: [...BILL_TYPES, ...SUB_SERVICES].find((t) => t.tag === tag)?.name ?? tag })),
    [dismissedBills],
  );
  const scrollRef = useRef<ScrollView>(null);
  // "Do końca miesiąca" (2026-11-12, zasada 10 — liczba zamiast samej listy):
  // ręczne + przewidywane z historii, z terminem w TYM miesiącu.
  const leftThisMonth = useMemo(() => leftToPay(expenses, subscriptions, new Date(), dismissedBills), [expenses, subscriptions, dismissedBills, today]); // eslint-disable-line react-hooks/exhaustive-deps
  // Opłacone w tym cyklu (2026-12-09, user: „nie pokazuje, co jest już opłacone, tylko termin”) — to samo
  // dopasowanie co najbliższe płatności (`paidBy`), z wydatkiem, który opłacił, do pokazania w wierszu.
  const paidMap = useMemo(() => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const m = new Map<string, { e: Expense; due: string }>();
    for (const sub of subscriptions) {
      if (!sub.active) continue;
      const { paid, due } = nextUnpaidDue(expenses, sub, today, subscriptions);
      if (paid) m.set(sub.id, { e: paid, due });
    }
    return m;
  }, [subscriptions, expenses, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const nameRef = useRef<TextInput>(null);

  // Auto-wyłącz subskrypcje z wygasłym czasem trwania, cicho przesuń zaległe
  // `nextBillingDate` w przyszłość — port 1:1 sapp's efektu w
  // app/expenses/subscriptions.tsx, raz na wejście na ekran.
  const checkedRef = useRef(false);
  useEffect(() => {
    if (checkedRef.current || subscriptions.length === 0) return;
    checkedRef.current = true;
    const today = todayISO();
    for (const sub of subscriptions) {
      if (sub.active && isDurationExpired(sub)) { updateSubscription(sub.id, { active: false }); continue; }
      if (!sub.active) continue;
      const roll = rollOverdueSubscription(sub, today);
      if (roll) updateSubscription(sub.id, { nextBillingDate: roll.nextBillingDate, missedCycles: roll.missedCycles, ...(roll.billingDay ? { billingDay: roll.billingDay } : {}) });
    }
  }, [subscriptions]);

  const [formOpen, setFormOpen] = useState(false);
  // Wykres rok do roku: '' = od pierwszej z listy, id = ta opłata (z edycji: dopiero po zamknięciu formularza).
  const [yearOf, setYearOf] = useState<string | null>(null);
  const thenYear = useRef<string | null>(null);
  const [editing, setEditing] = useState<Subscription | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const setF = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));

  // Kwota pierwsza i od razu z klawiaturą (2026-12-25), potem nazwa. Poprawianie zapisanej opłaty bez klawiatury.
  const pad = useSheetPad({ visible: formOpen, start: !editing || !!pendingFxOf(editing), setText: (fn) => setForm((f) => ({ ...f, amount: fn(f.amount) })) });
  const [moreOpen, setMoreOpen] = useState(false);
  // Czas trwania, tagi i notatka pod „Więcej opcji” — rozwinięte same, gdy coś w nich jest.
  const showMore = moreOpen || form.durationMode !== 'forever' || !!form.tags.trim() || !!form.note.trim();
  const openAdd = () => { haptic.tap(); setEditing(null); setForm(emptyForm()); setMoreOpen(false); setFormOpen(true); };
  const openEdit = (sub: Subscription) => { haptic.tap(); setEditing(sub); setForm(subToForm(sub)); setMoreOpen(false); setFormOpen(true); };
  // Wynik z „Szukaj” (`?id=`) otwiera od razu tę pozycję, nie samą listę (2026-12-26).
  const { id: idParam, year: yearParam } = useLocalSearchParams<{ id?: string; year?: string }>();
  useEffect(() => { if (yearParam) { setYearOf(''); clearParams('year'); } }, [yearParam]);
  useEffect(() => {
    if (!idParam) return;
    const x = useSubscriptionsStore.getState().subscriptions.find((i) => i.id === idParam);
    if (x) openEdit(x);
    clearParams('id');
  }, [idParam]); // eslint-disable-line react-hooks/exhaustive-deps
  // Prefill z wykrytego rachunku — tag BILL_TYPES w tagach sprawia, że po zapisie
  // `detectRecurringBills` uznaje go za pokryty i znika z "Wykrytych".
  const openFromBill = (b: BillCandidate) => {
    haptic.tap();
    setEditing(null);
    // Ten sam termin, co na liście obok (w dniu płatności: dziś, a nie za miesiąc).
    const due = billDue.get(`bill_${b.tag}`) ?? billNextDue(b);
    setForm({ ...emptyForm(), name: b.name, amount: padText(b.lastAmount, 2), nextBillingDate: toDisplayDate(due), tags: b.tag, ...(b.everyMonths ? { billingCycle: cycleOfMonths(b.everyMonths) } : {}) });
    setFormOpen(true);
  };

  const openEndDatePicker = () => {
    haptic.tap();
    const iso = parseDisplayDate(form.endDate) ?? parseDisplayDate(form.nextBillingDate) ?? todayISO();
    openPicker({
      value: new Date(`${iso}T12:00:00`),
      mode: 'date',
      onChange: (event, selected) => {
        if (event.type === 'set' && selected) setF('endDate', toDisplayDate(ymd(selected)));
      },
    });
  };
  const openDatePicker = () => {
    haptic.tap();
    const iso = parseDisplayDate(form.nextBillingDate) ?? todayISO();
    openPicker({
      value: new Date(`${iso}T12:00:00`),
      mode: 'date',
      onChange: (event, selected) => {
        if (event.type === 'set' && selected) setF('nextBillingDate', toDisplayDate(ymd(selected)));
      },
    });
  };

  const editingFx = editing ? pendingFxOf(editing) : undefined;
  const pendingFxCount = useMemo(() => subscriptions.filter((x) => x.active && pendingFxOf(x)).length, [subscriptions]);
  const formAmount = parseNumberInput(form.amount) ?? 0;
  const durMonths = parseInt(form.durationMonths, 10);
  const endIso = form.durationMode === 'date' ? parseDisplayDate(form.endDate) : null;
  const durationValid = form.durationMode === 'forever'
    || (form.durationMode === 'months' && durMonths > 0 && durMonths <= 120)
    || (form.durationMode === 'date' && !!endIso);
  const canSave = !!form.name.trim() && !isNaN(formAmount) && formAmount > 0 && !!parseDisplayDate(form.nextBillingDate) && durationValid;
  // Szary przycisk mówi, czego brakuje (2026-12-27), jak w serwisie auta.
  const miss = canSave ? null : !(formAmount > 0) ? 'Wpisz kwotę' : !form.name.trim() ? 'Wpisz nazwę' : !parseDisplayDate(form.nextBillingDate) ? 'Popraw datę' : form.durationMode === 'date' ? 'Wybierz dzień końca' : 'Wpisz, ile miesięcy';
  // Podgląd końca dla "Ile miesięcy" — start = istniejący startDate (edycja) albo dziś.
  const monthsEndPreview = form.durationMode === 'months' && durMonths > 0
    ? subscriptionEndDate({ durationMonths: durMonths, startDate: editing?.startDate ?? todayISO() })
    : null;

  const saved = useRef(false);
  useEffect(() => { if (formOpen) saved.current = false; }, [formOpen]);
  const save = () => {
    const amt = formAmount;
    const dateIso = parseDisplayDate(form.nextBillingDate);
    if (!canSave || !dateIso || saved.current) return; // drugi szybki tap dodawał drugą opłatę
    saved.current = true;
    const tags = parseTags(form.tags);
    const duration = form.durationMode === 'months'
      ? { durationMonths: durMonths, startDate: editing?.startDate ?? todayISO(), endDate: undefined }
      : form.durationMode === 'date'
        ? { durationMonths: 0, startDate: undefined, endDate: endIso ?? undefined }
        : { durationMonths: 0, startDate: undefined, endDate: undefined };
    if (editing) {
      // Nowa kwota nie pasuje już do starej płatności — zapłacony termin zapisz jako zamknięty, zanim się zmieni.
      const paidDue = amt !== editing.amount && dateIso === editing.nextBillingDate ? nextUnpaidDue(expenses, editing, new Date(`${todayISO()}T00:00:00`), subscriptions).due : dateIso;
      updateSubscription(editing.id, {
        name: form.name.trim(), amount: amt, billingCycle: form.billingCycle, nextBillingDate: paidDue,
        ...(paidDue !== dateIso && billingDayOf(editing) > 28 ? { billingDay: billingDayOf(editing) } : {}),
        ...duration, reminderDaysBefore: form.reminderDaysBefore,
        // Zakończona i dostała nowy koniec → wraca do aktywnych. Wstrzymana zostaje wstrzymana (2027-01-02): włącza ją osobny przycisk.
        ...(editing.active === false && isDurationExpired(editing) && !isDurationExpired({ ...editing, ...duration }) ? { active: true } : {}),
        tags, note: form.note.trim() || undefined,
        // Zapis = wpisana realna kwota PLN, więc oczekiwanie na przeliczenie
        // waluty znika (ta sama konwencja co AddExpenseModal).
        originalAmount: undefined, originalCurrency: undefined,
      });
    } else {
      addSubscription({
        name: form.name.trim(), amount: amt, billingCycle: form.billingCycle, nextBillingDate: dateIso,
        ...duration, reminderDaysBefore: form.reminderDaysBefore,
        tags, note: form.note.trim() || undefined, active: true,
      });
    }
    haptic.success();
    setFormOpen(false);
  };

  // Sortowanie (2026-11-14): termin / koszt miesięczny / nazwa.
  const [sortMode, setSortMode] = useState<SubSort>('date');
  const active = useMemo(() => sortSubscriptions(subscriptions.filter((s) => s.active), sortMode), [subscriptions, sortMode]);
  const inactive = useMemo(() => subscriptions.filter((s) => !s.active), [subscriptions]);

  // Przy sortowaniu po terminie lista od razu mówi, co jeszcze zapłacić (utils/recurringBills.ts splitSubs, 2026-12-29).
  const groups = useMemo(() => (sortMode === 'date' ? splitSubs(active, (x) => paidMap.has(x.id), today) : [{ key: 'all', title: null, items: active }]), [active, sortMode, paidMap, today]);

  const monthlyTotal = useMemo(() => active.filter((x) => !(subscriptionEndDate(x) && x.nextBillingDate > subscriptionEndDate(x)!)).reduce((sum, sub) => sum + monthlyCost(sub), 0) + detected.reduce((sum, b) => sum + b.lastAmount / (b.everyMonths ?? 1), 0), [active, detected]);

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <ScreenHeader title="Stałe opłaty" onBack={goBack}>
        {(subscriptions.length > 0 || detected.length > 0) && (
          <View ref={spot('subs-year')} collapsable={false}><HeaderButton onPress={() => { haptic.tap(); setYearOf(''); }} label="Opłaty rok do roku"><ChartColumn size={20} color={colors.text.primary} /></HeaderButton></View>
        )}
      </ScreenHeader>

      <ScrollView ref={scrollRef} contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {(subscriptions.length > 0 || detected.length > 0) && (
          // Najpierw odpowiedź na „ile jeszcze zapłacę” (2026-12-29), obok koszt na miesiąc i rok.
          <View style={s.summaryCard} ref={spot('subs-sum')} collapsable={false}>
            <View style={s.summaryItem}>
              <FitText style={s.summaryBig} minimumFontScale={0.6}>{zl(leftThisMonth.sum)}</FitText>
              <Text style={s.summarySub}>{leftThisMonth.count
                ? `${leftThisMonth.count} ${plural(leftThisMonth.count, 'płatność', 'płatności', 'płatności')} do końca miesiąca` : 'nic więcej w tym miesiącu'}</Text>
            </View>
            <View style={[s.summaryItem, s.summaryRight]}>
              <FitText style={s.summaryVal} minimumFontScale={0.6}>{zl(monthlyTotal)}</FitText>
              <Text style={s.summarySub}>miesięcznie</Text>
              <Text style={[s.summarySub, s.alignR]}>≈ {zl(monthlyTotal * 12)} rocznie</Text>
              {pendingFxCount > 0 && <Text style={s.fxSummary}>+ {pendingFxCount} w obcej walucie</Text>}
            </View>
          </View>
        )}

        {subscriptions.length === 0 && detected.length === 0 && (
          <EmptyState compact icon={Repeat} title="Brak stałych opłat" text="Czynsz, abonament, siłownia — dodaj je raz, a appka przypomni przed terminem i pokaże, ile zostało do zapłaty w tym miesiącu."
            action={{ label: 'Dodaj opłatę', onPress: openAdd }} />
        )}

        {active.length > 0 && (
          <View style={s.section}>
            <View style={s.sortRow}>
              <Text style={s.sectionTitle}>Twoje opłaty</Text>
              <View style={s.sortChips}>
                {SUB_SORTS.map(([k, label]) => (
                  <TouchableOpacity key={k} style={[s.sortChip, sortMode === k && s.sortChipOn]} onPress={() => { haptic.tap(); setSortMode(k); }}>
                    <Text style={[s.sortLabel, sortMode === k && s.sortLabelOn]}>{label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            {groups.map((g, gi) => (
              <View key={g.key} style={s.group} ref={gi ? undefined : spot('subs-list')} collapsable={false}>
                {!!g.title && <Text style={s.groupTitle} accessibilityRole="header">{g.title}</Text>}
                {g.items.map((sub) => <SubRow key={sub.id} sub={sub} s={s} noBadge={g.key === 'paid'} paid={paidMap.get(sub.id) ?? null} onEdit={openEdit} />)}
              </View>
            ))}
          </View>
        )}

        {detected.length > 0 && (
          <View style={[s.section, s.sectionSpaced]}>
            <Text style={s.sectionTitle}>Wykryte z wydatków</Text>
            <Text style={s.sectionHint}>Te wydatki się powtarzają. Dodaj, a appka przypomni przed terminem.</Text>
            {detected.map((b) => (
              <DetectedRow key={b.tag} bill={b} due={billDue.get(`bill_${b.tag}`) ?? billNextDue(b)} s={s} onAdd={openFromBill} onDismiss={(tag) => { haptic.tap(); dismissBill(tag); }} />
            ))}
          </View>
        )}

        {dismissedNames.length > 0 && (
          <View style={s.dismissed}>
            <Text style={s.sectionHint}>Odrzucone, stuknij, żeby przywrócić:</Text>
            <View style={s.pillRow}>
              {dismissedNames.map((d) => (
                <TouchableOpacity key={d.tag} style={s.dismissedChip} onPress={() => { haptic.tap(); restoreBill(d.tag); }} activeOpacity={0.7} accessibilityLabel={`${tr('Przywróć')}: ${d.name}`}>
                  <RotateCcw size={13} color={colors.text.secondary} />
                  <Text style={s.dismissedTxt} numberOfLines={1}>{d.name}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

        {inactive.length > 0 && (
          <View style={[s.section, s.sectionSpaced]}>
            <Text style={s.sectionTitle}>Wstrzymane</Text>
            {inactive.map((sub) => (
              <SubRow key={sub.id} sub={sub} s={s} noBadge onEdit={openEdit} />
            ))}
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
      {(subscriptions.length > 0 || detected.length > 0) && (
        <View style={[s.footer, { paddingBottom: Math.max(insets.bottom, spacing[3]) }]}>
          <TouchableOpacity ref={spot('subs-add')} style={s.add} onPress={openAdd} activeOpacity={0.8} accessibilityRole="button">
            <Plus size={16} color={colors.bg.primary} />
            <Text style={s.addTxt}>Dodaj opłatę</Text>
          </TouchableOpacity>
        </View>
      )}
      <AppBottomSheet visible={formOpen} onClose={() => setFormOpen(false)} maxHeightRatio={0.92} guard={form}
        onClosed={() => { if (thenYear.current) { setYearOf(thenYear.current); thenYear.current = null; } }}
        header={<Text style={s.sheetTitle}>{editing ? 'Edytuj opłatę' : 'Nowa stała opłata'}</Text>}
        footer={(
            <FormFooter onCancel={() => setFormOpen(false)} onSave={() => { haptic.tap(); save(); }} ok={canSave} miss={miss}
              above={pad.on && <NumPad onHide={pad.hide} onKey={pad.press} onClear={pad.clear} paste={pad.paste} onEnter={() => (Platform.OS === 'web' && canSave ? save() : nameRef.current?.focus())} />} />
        )}>
            {editingFx && (
              <Text style={s.fxBanner}>
                Płatność w obcej walucie: {formatFx(editingFx)}. Wpisz ile to w PLN (z wyciągu) — kurs się zmienia, więc w razie czego popraw przy kolejnej płatności.
              </Text>
            )}
            <PadField label="Kwota" unit="zł" text={form.amount} placeholder="0,00" on={pad.on} selected={pad.fresh} onPress={pad.open}
              note={formAmount > 0 && form.billingCycle !== 'monthly' ? `${zl(monthlyCost({ amount: formAmount, billingCycle: form.billingCycle }))} miesięcznie` : null} />
            <Text style={[s.label, s.labelSpaced]}>Nazwa</Text>
            <TextInput ref={nameRef} value={form.name} onChangeText={(v) => setF('name', v)} style={s.input} placeholder="Netflix, Spotify, siłownia..." placeholderTextColor={colors.text.muted} />

            <Text style={[s.label, s.labelSpaced]}>Cykl</Text>
            <View style={s.pillRow}>
              {CYCLES.map((c) => (
                <TouchableOpacity key={c} style={[s.pill, form.billingCycle === c && s.pillOn]} onPress={() => { haptic.select(); setF('billingCycle', c); }} activeOpacity={0.8}>
                  <Text style={[s.pillLabel, form.billingCycle === c && s.pillLabelOn]}>{CYCLE_LABEL[c]}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={[s.label, s.labelSpaced]}>Następna płatność</Text>
            {/* Sam kalendarz (2026-12-25) — wpisywanie DD.MM.RRRR obok niego tylko zabierało miejsce. */}
            <TouchableOpacity style={s.dateBtn} onPress={openDatePicker} activeOpacity={0.8} accessibilityLabel={`Następna płatność: ${form.nextBillingDate} — zmień`}>
              <CalendarDays size={16} color={colors.text.secondary} />
              <Text style={s.dateBtnTxt}>{form.nextBillingDate}</Text>
            </TouchableOpacity>

            <Text style={[s.label, s.labelSpaced]}>Przypomnienie</Text>
            <View style={s.pillRow}>
              {REMINDER_OPTS.map((r) => (
                <TouchableOpacity key={r} style={[s.pill, form.reminderDaysBefore === r && s.pillOn]} onPress={() => { haptic.select(); setF('reminderDaysBefore', r); }} activeOpacity={0.8}>
                  <Text style={[s.pillLabel, form.reminderDaysBefore === r && s.pillLabelOn]}>{r === 0 ? 'Brak' : r === 1 ? 'Dzień przed' : `${r} dni przed`}</Text>
                </TouchableOpacity>
              ))}
            </View>
            {form.reminderDaysBefore > 0 && (
              <Text style={s.reminderHint}>Powiadomienie o {THRESHOLDS.reminderHour}:00. Godzina: Ustawienia → Powiadomienia → Progi i przypomnienia.</Text>
            )}

            <MoreToggle open={showMore} onToggle={() => setMoreOpen((o) => !o)} hint="czas trwania, tagi, notatka" />
            {showMore && (<>
            <Text style={[s.label, s.labelSpaced]}>Czas trwania</Text>
            <View style={s.pillRow}>
              {([['forever', 'Zawsze'], ['months', 'Ile miesięcy'], ['date', 'Do daty']] as const).map(([k, l]) => (
                <TouchableOpacity key={k} style={[s.pill, form.durationMode === k && s.pillOn]} onPress={() => { haptic.select(); setF('durationMode', k); }} activeOpacity={0.8}>
                  <Text style={[s.pillLabel, form.durationMode === k && s.pillLabelOn]}>{l}</Text>
                </TouchableOpacity>
              ))}
            </View>
            {form.durationMode === 'months' && (
              <>
                <View style={s.dateRow}>
                  <TextInput value={form.durationMonths} onChangeText={(v) => setF('durationMonths', v.replace(/\D/g, '').slice(0, 3))} style={[s.input, s.dateInput]}
                    placeholder="np. 12" placeholderTextColor={colors.text.muted} keyboardType="number-pad" />
                  <Text style={s.unitLabel}>mies.</Text>
                </View>
                <View style={s.pillRow}>
                  {DURATION_OPTS.filter((d) => d > 0).map((d) => (
                    <TouchableOpacity key={d} style={[s.pillSm, durMonths === d && s.pillOn]} onPress={() => { haptic.select(); setF('durationMonths', String(d)); }} activeOpacity={0.8}>
                      <Text style={[s.pillLabel, durMonths === d && s.pillLabelOn]}>{d}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                {monthsEndPreview && <Text style={s.reminderHint}>Ostatni dzień: {toDisplayDate(monthsEndPreview)}</Text>}
              </>
            )}
            {form.durationMode === 'date' && (
              <>
                <TouchableOpacity style={s.dateBtn} onPress={openEndDatePicker} activeOpacity={0.8} accessibilityLabel="Wybierz koniec z kalendarza">
                  <CalendarDays size={16} color={colors.text.secondary} />
                  <Text style={s.dateBtnTxt}>{form.endDate || 'wybierz dzień'}</Text>
                </TouchableOpacity>
                {endIso && <Text style={s.reminderHint}>Płatności po {toDisplayDate(endIso)} nie będą liczone ani przypominane.</Text>}
              </>
            )}

            <Text style={[s.label, s.labelSpaced]}>Tagi (opcjonalnie)</Text>
            <TextInput value={form.tags} onChangeText={(v) => setF('tags', v)} style={s.input} placeholder="np. prąd, dom" placeholderTextColor={colors.text.muted} autoCapitalize="none" />

            <Text style={[s.label, s.labelSpaced]}>Notatka (opcjonalnie)</Text>
            <TextInput value={form.note} onChangeText={(v) => setF('note', v)} style={[s.input, { height: 56, textAlignVertical: 'top' }]} placeholder="np. plan Family" placeholderTextColor={colors.text.muted} multiline />
            </>)}

            {editing && (
              <TouchableOpacity style={[s.manageBtn, s.yearBtn]} onPress={() => { haptic.tap(); thenYear.current = editing.id; setFormOpen(false); }} activeOpacity={0.8}>
                <ChartColumn size={15} color={colors.text.secondary} />
                <Text style={s.manageTxt}>Rok do roku</Text>
              </TouchableOpacity>
            )}
            {editing && (
              <View style={s.manageRow}>
                <TouchableOpacity style={s.manageBtn} onPress={() => { haptic.tap(); updateSubscription(editing.id, { active: !editing.active }); setFormOpen(false); }} activeOpacity={0.8}>
                  {editing.active ? <BellOff size={15} color={colors.text.secondary} /> : <Check size={15} color={colors.accent.green} />}
                  <Text style={s.manageTxt}>{editing.active ? 'Wstrzymaj' : 'Włącz znowu'}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.manageBtn} onPress={() => { haptic.medium(); deleteSubscription(editing.id); setFormOpen(false); }} activeOpacity={0.8}>
                  <Trash2 size={15} color={colors.accent.redTxt} />
                  <Text style={[s.manageTxt, { color: colors.accent.redTxt }]}>Usuń</Text>
                </TouchableOpacity>
              </View>
            )}

      </AppBottomSheet>
      <LazyMount visible={yearOf != null}>
        <BillYearSheet open={yearOf} onClose={() => setYearOf(null)} expenses={expenses} subs={subscriptions} />
      </LazyMount>
    </SafeAreaView>
  );
}

function DetectedRow({ bill, due, s, onAdd, onDismiss }: {
  bill: BillCandidate; due: string; s: ReturnType<typeof makeS>;
  onAdd: (b: BillCandidate) => void; onDismiss: (tag: string) => void;
}) {
  const days = daysUntil(due);
  return (
    <View style={s.item}>
      <AmountCol text={money(bill.lastAmount)} />
      <TouchableOpacity style={s.itemBody} onPress={() => { haptic.tap(); onAdd(bill); }} activeOpacity={0.7}>
        <Text style={s.itemName} numberOfLines={2}>{bill.name}</Text>
        <Text style={s.itemSub} numberOfLines={2}>{nextLabel(days)} · {toDisplayDate(due).slice(0, 5)}</Text>
      </TouchableOpacity>
      <View style={s.detectedActions}>
        <TouchableOpacity onPress={() => { haptic.tap(); onAdd(bill); }} style={s.detectedAdd} activeOpacity={0.8} hitSlop={5} accessibilityLabel={`${tr('Dodaj')}: ${bill.name}`}>
          <Plus size={17} color={colors.bg.primary} />
        </TouchableOpacity>
        <TouchableOpacity onPress={() => { haptic.tap(); onDismiss(bill.tag); }} style={s.iconBtn} hitSlop={6} accessibilityLabel="Zamknij">
          <X size={14} color={colors.text.muted} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

// Wiersz jak transakcja (2026-12-25): kwota po lewej, nazwa i termin, z prawej ile dni. Wstrzymanie i usuwanie
// są w edycji (stuknij wiersz); trzy małe ikonki w każdym wierszu stały kosz obok ołówka.
function SubRow({ sub, s, paid, noBadge, onEdit }: { noBadge?: boolean; sub: Subscription; s: ReturnType<typeof makeS>; paid?: { e: Expense; due: string } | null; onEdit: (sub: Subscription) => void }) {
  const nextDue = paid?.due ?? sub.nextBillingDate;
  const days = daysUntil(sub.nextBillingDate);
  const color = paid ? colors.accent.green : urgencyColor(days);
  const fx = pendingFxOf(sub);
  const end = subscriptionEndDate(sub);
  const cycle = sub.billingCycle === 'monthly' ? '' : CYCLE_LABEL[sub.billingCycle].toLowerCase();
  return (
    <TouchableOpacity style={[s.item, fx && s.itemFx]} onPress={() => onEdit(sub)} activeOpacity={0.7} accessibilityLabel={`Edytuj: ${sub.name}`}>
      <AmountCol text={fx ? formatFx(fx) : money(sub.amount)} flow={fx ? 'fx' : undefined} style={!fx && !sub.active && { color: colors.text.muted }} />
      <View style={s.itemBody}>
        <Text style={[s.itemName, !sub.active && { color: colors.text.secondary }]} numberOfLines={2}>{sub.name}</Text>
        <Text style={s.itemSub} numberOfLines={1}>
          {[fx && 'wpisz PLN', `${paid ? 'następna ' : ''}${toDisplayDate(nextDue).slice(0, 5)}`, cycle, end && `do ${toDisplayDate(end).slice(0, 5)}.${end.slice(2, 4)}`].filter(Boolean).join(' · ')}
        </Text>
        {paid && (
          // Stuknięcie = ten wydatek w Finansach do edycji (2026-12-09, user: „złapało jako prąd coś, co nie jest
          // prądem — przenieś mnie do tej płatności”).
          <TouchableOpacity hitSlop={6} activeOpacity={0.6} accessibilityLabel="Otwórz płatność"
            onPress={() => { haptic.tap(); openTab('/finances', { expense: paid.e.id }); }}>
            <Text style={[s.itemSub, { color: colors.accent.green, textDecorationLine: 'underline' }]} numberOfLines={1}>
              {toDisplayDate(paid.e.date.slice(0, 10)).slice(0, 5)} · {paid.e.storeName || paid.e.note || 'wydatek'} · {zl(paid.e.amount)} ›
            </Text>
          </TouchableOpacity>
        )}
      </View>
      {!noBadge && <View style={[s.daysBadge, { backgroundColor: sub.active && (paid || days <= 7) ? color + '20' : 'transparent' }]}>
        <Text style={[s.daysBadgeLabel, { color: sub.active ? color : colors.text.muted }]}>{!sub.active ? 'wstrzymana' : paid ? 'opłacone' : nextLabel(days)}</Text>
      </View>}
    </TouchableOpacity>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  dateBtn: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], marginTop: spacing[2], paddingHorizontal: spacing[3], paddingVertical: 11, borderRadius: radius.md, backgroundColor: c.ui.in },
  dateBtnTxt: { fontSize: 14, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, fontVariant: ['tabular-nums'] },
  yearBtn: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', minHeight: 42, marginTop: spacing[4] },
  manageRow: { flexDirection: 'row', gap: spacing[2], marginTop: spacing[2] },
  manageBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11, borderRadius: radius.md, backgroundColor: c.ui.in },
  manageTxt: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary },
  safe: { flex: 1, backgroundColor: c.bg.primary },

  scroll: { padding: spacing[4], paddingTop: spacing[2] },

  summaryCard: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing[3], backgroundColor: c.bg.card, borderRadius: radius.lg, padding: spacing[4], marginBottom: spacing[3] },
  summaryItem: { flex: 1, minWidth: 0, gap: 1 },
  alignR: { textAlign: 'right' },
  summaryRight: { alignItems: 'flex-end' },
  summaryBig: { fontSize: 24, fontFamily: 'Inter_900Black', color: c.text.primary, letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  summaryVal: { fontSize: 18, lineHeight: 29, fontFamily: 'Inter_900Black', color: c.text.primary, fontVariant: ['tabular-nums'] },
  summarySub: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted },

  label: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  labelSpaced: { marginTop: spacing[3] },
  input: {
    marginTop: spacing[2], backgroundColor: c.ui.in, borderRadius: radius.md, minHeight: 44,
    paddingHorizontal: spacing[3], paddingVertical: spacing[2], fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary,
  },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], marginTop: spacing[2] },
  dateInput: { flex: 1, minWidth: 0, marginTop: 0 },
  unitLabel: { flexShrink: 0, fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.muted, paddingHorizontal: spacing[2] },
  pillSm: { minWidth: 44, minHeight: 38, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: c.ui.in },
  reminderHint: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: spacing[2], lineHeight: 15 },

  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2], marginTop: spacing[2] },
  pill: { paddingHorizontal: spacing[3], minHeight: 38, justifyContent: 'center', borderRadius: radius.full, backgroundColor: c.ui.in },
  pillOn: { backgroundColor: c.text.bright },
  pillLabel: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  pillLabelOn: { color: c.bg.primary },



  section: { gap: spacing[2], marginTop: spacing[1] },
  sheetTitle: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary, marginBottom: spacing[2] },
  sectionSpaced: { marginTop: spacing[4] },
  sectionHint: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, lineHeight: 15, marginBottom: spacing[1] },
  detectedActions: { flexDirection: 'row', alignItems: 'center', gap: spacing[1] },
  detectedAdd: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', backgroundColor: c.text.bright, borderRadius: radius.sm },
  sectionTitle: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  group: { gap: spacing[2] },
  groupTitle: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.secondary, marginTop: spacing[1] },
  dismissed: { marginTop: spacing[4] },
  dismissedChip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 38, maxWidth: '100%', paddingHorizontal: spacing[3], borderRadius: radius.full, backgroundColor: c.bg.card },
  dismissedTxt: { flexShrink: 1, fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  footer: { paddingHorizontal: spacing[4], paddingTop: spacing[2], backgroundColor: c.bg.primary },
  add: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 46, borderRadius: radius.md, backgroundColor: c.text.bright },
  addTxt: { fontSize: 14, fontFamily: 'Inter_800ExtraBold', color: c.bg.primary },

  item: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], backgroundColor: c.bg.card, borderRadius: radius.lg, padding: spacing[3] },
  itemFx: { borderWidth: 1, borderColor: c.accent.red },
  fxBanner: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.accent.redTxt, marginTop: spacing[2], lineHeight: 16 },
  fxSummary: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.accent.redTxt, marginTop: 2 },
  itemBody: { flex: 1, gap: 2 },
  itemName: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  itemSub: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted },
  daysBadge: { paddingHorizontal: spacing[2], paddingVertical: 2, borderRadius: radius.sm },
  daysBadgeLabel: { fontSize: 11, fontFamily: 'Inter_900Black' },
  iconBtn: { width: 38, height: 38, borderRadius: radius.sm, backgroundColor: c.ui.in, alignItems: 'center', justifyContent: 'center' },
  sortRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing[2], flexWrap: 'wrap' },
  sortChips: { flexDirection: 'row', gap: 4 },
  sortChip: { minHeight: 32, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 999 },
  sortChipOn: { backgroundColor: c.text.bright },
  sortLabel: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.muted },
  sortLabelOn: { color: c.bg.primary },
}));

export { ErrorBoundary } from '@/components/ScreenError';
