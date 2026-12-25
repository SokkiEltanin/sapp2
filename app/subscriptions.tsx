import { goBack } from '@/services/nav';
import EmptyState from '@/components/design/EmptyState';
import { sortSubscriptions, monthlyCost, SUB_SORTS, type SubSort } from '@/utils/subscriptionSort';
import { removeWithUndo } from '@/services/undo';
import { useEffect, useMemo, useRef, useState } from 'react';
import MoreToggle from '@/components/design/MoreToggle';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { openPicker } from '@/services/picker';
import { Repeat, ChevronLeft, Plus, Trash2, Bell, BellOff, Check, Edit2, CalendarDays, X } from 'lucide-react-native';
import * as LucideIcons from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { useSubscriptionsStore } from '@/store/subscriptionsStore';
import { useExpensesStore } from '@/store/expensesStore';
import type { Expense } from '@/types/finances';
import { CYCLE_LABEL, CYCLE_SHORT, type BillingCycle, type Subscription } from '@/types/subscriptions';
import { billTagFor, advanceNextBillingDate, rollOverdueSubscription, isDurationExpired, subscriptionEndDate, detectRecurringBills, nextBillingDate, upcomingPayments, paidBy, BILL_TYPES, SUB_SERVICES, type BillCandidate } from '@/utils/recurringBills';
import { todayISO, ymd } from '@/utils/date';
import { parseNumberInput } from '@/utils/numberInput';
import { haptic } from '@/utils/haptics';
import { pendingFxOf, formatFx } from '@/utils/fx';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { toDisplayDate, parseDisplayDate, maskDateDigits } from '@/utils/dateInput';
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

const CYCLES: BillingCycle[] = ['weekly', 'monthly', 'quarterly', 'yearly'];
const DURATION_OPTS = [0, 1, 2, 3, 6, 12];
const REMINDER_OPTS = [0, 1, 3, 7];

function daysUntil(isoDate: string, now = new Date()): number {
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  return Math.round((new Date(`${isoDate}T00:00:00`).getTime() - today.getTime()) / 86400000);
}
function urgencyColor(days: number): string {
  if (days <= 3) return colors.accent.red;
  if (days <= 7) return colors.accent.orange;
  return colors.accent.green;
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
    name: sub.name, amount: pendingFxOf(sub) ? '' : String(sub.amount), billingCycle: sub.billingCycle,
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
  const detected = useMemo(() => detectRecurringBills(expenses, subscriptions, dismissedBills), [expenses, subscriptions, dismissedBills]);
  const dismissedNames = useMemo(
    () => dismissedBills.map((tag) => ({ tag, name: [...BILL_TYPES, ...SUB_SERVICES].find((t) => t.tag === tag)?.name ?? tag })),
    [dismissedBills],
  );
  const scrollRef = useRef<ScrollView>(null);
  // "Do końca miesiąca" (2026-11-12, zasada 10 — liczba zamiast samej listy):
  // ręczne + przewidywane z historii, z terminem w TYM miesiącu.
  const leftThisMonth = useMemo(() => {
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const list = upcomingPayments(expenses, subscriptions, now, dismissedBills).filter((p) => p.dueDate.startsWith(ym) && p.daysUntil >= 0);
    return { sum: list.reduce((a, p) => a + p.amount, 0), count: list.length };
  }, [expenses, subscriptions, dismissedBills]);
  // Opłacone w tym cyklu (2026-12-09, user: „nie pokazuje, co jest już opłacone, tylko termin”) — to samo
  // dopasowanie co najbliższe płatności (`paidBy`), z wydatkiem, który opłacił, do pokazania w wierszu.
  const paidMap = useMemo(() => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const m = new Map<string, Expense>();
    for (const sub of subscriptions) {
      if (!sub.active) continue;
      const e = paidBy(expenses, sub.nextBillingDate, today, { name: sub.name, tags: sub.tags, amount: sub.amount });
      if (e) m.set(sub.id, e);
    }
    return m;
  }, [subscriptions, expenses]);
  const nameRef = useRef<TextInput>(null);
  const amountRef = useRef<TextInput>(null);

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
      if (roll) updateSubscription(sub.id, { nextBillingDate: roll.nextBillingDate, missedCycles: roll.missedCycles });
    }
  }, [subscriptions]);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Subscription | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const setF = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));

  const [moreOpen, setMoreOpen] = useState(false);
  // Czas trwania, tagi i notatka pod „Więcej opcji” — rozwinięte same, gdy coś w nich jest.
  const showMore = moreOpen || form.durationMode !== 'forever' || !!form.tags.trim() || !!form.note.trim();
  const openAdd = () => { haptic.tap(); setEditing(null); setForm(emptyForm()); setMoreOpen(false); setFormOpen(true); };
  const openEdit = (sub: Subscription) => { haptic.tap(); setEditing(sub); setForm(subToForm(sub)); setMoreOpen(false); setFormOpen(true); };
  // Prefill z wykrytego rachunku — tag BILL_TYPES w tagach sprawia, że po zapisie
  // `detectRecurringBills` uznaje go za pokryty i znika z "Wykrytych".
  const openFromBill = (b: BillCandidate) => {
    haptic.tap();
    setEditing(null);
    setForm({ ...emptyForm(), name: b.name, amount: String(b.lastAmount), nextBillingDate: toDisplayDate(nextBillingDate(b.dayOfMonth)), tags: b.tag });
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
  // Podgląd końca dla "Ile miesięcy" — start = istniejący startDate (edycja) albo dziś.
  const monthsEndPreview = form.durationMode === 'months' && durMonths > 0
    ? subscriptionEndDate({ durationMonths: durMonths, startDate: editing?.startDate ?? todayISO() })
    : null;

  const save = () => {
    const amt = formAmount;
    const dateIso = parseDisplayDate(form.nextBillingDate);
    if (!canSave || !dateIso) return;
    const tags = parseTags(form.tags);
    const duration = form.durationMode === 'months'
      ? { durationMonths: durMonths, startDate: editing?.startDate ?? todayISO(), endDate: undefined }
      : form.durationMode === 'date'
        ? { durationMonths: 0, startDate: undefined, endDate: endIso ?? undefined }
        : { durationMonths: 0, startDate: undefined, endDate: undefined };
    if (editing) {
      updateSubscription(editing.id, {
        name: form.name.trim(), amount: amt, billingCycle: form.billingCycle, nextBillingDate: dateIso,
        ...duration, reminderDaysBefore: form.reminderDaysBefore,
        // Zmiana końca na przyszły → opłata wraca do aktywnych.
        ...(editing.active === false && !isDurationExpired({ ...editing, ...duration }) ? { active: true } : {}),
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

  const monthlyTotal = useMemo(() => active.reduce((sum, sub) => sum + monthlyCost(sub), 0) + detected.reduce((sum, b) => sum + b.lastAmount, 0), [active, detected]);

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <View style={s.header}>
        <TouchableOpacity onPress={goBack} accessibilityLabel="Wstecz" style={s.backBtn} hitSlop={8}>
          <ChevronLeft size={22} color={colors.text.primary} />
        </TouchableOpacity>
        <Text style={s.title}>Stałe opłaty</Text>
        <TouchableOpacity onPress={openAdd} style={s.backBtn} hitSlop={8}>
          <Plus size={20} color={colors.text.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView ref={scrollRef} contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {(subscriptions.length > 0 || detected.length > 0) && (
          <View style={s.summaryCard}>
            <View style={s.summaryItem}>
              <Text style={s.summaryVal}>{zl(monthlyTotal)}</Text>
              <Text style={s.summaryLabel}>miesięcznie</Text>
              <Text style={s.summarySub}>≈ {zl(monthlyTotal * 12)} rocznie</Text>
              {pendingFxCount > 0 && <Text style={s.fxSummary}>+ {pendingFxCount} w obcej walucie</Text>}
            </View>
            <View style={s.summaryDivider} />
            <View style={s.summaryItem}>
              <Text style={s.summaryVal}>{zl(leftThisMonth.sum)}</Text>
              <Text style={s.summaryLabel}>do końca mies.</Text>
              <Text style={s.summarySub}>{leftThisMonth.count} płatn. · {active.length} aktywnych</Text>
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
              <Text style={s.sectionTitle}>AKTYWNE</Text>
              <View style={s.sortChips}>
                {SUB_SORTS.map(([k, label]) => (
                  <TouchableOpacity key={k} style={[s.sortChip, sortMode === k && s.sortChipOn]} onPress={() => { haptic.tap(); setSortMode(k); }}>
                    <Text style={[s.sortLabel, sortMode === k && s.sortLabelOn]}>{label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            {active.map((sub) => (
              <SubRow key={sub.id} sub={sub} s={s} paid={paidMap.get(sub.id) ?? null} onEdit={openEdit} onDelete={deleteSubscription} onToggle={(id) => updateSubscription(id, { active: false })} />
            ))}
          </View>
        )}

        {detected.length > 0 && (
          <View style={[s.section, s.sectionSpaced]}>
            <Text style={s.sectionTitle}>WYKRYTE Z HISTORII</Text>
            <Text style={s.sectionHint}>Rachunki i subskrypcje powtarzające się w wydatkach. Dodaj (przypomnienie) albo odrzuć ×.</Text>
            {detected.map((b) => (
              <DetectedRow key={b.tag} bill={b} s={s} onAdd={openFromBill} onDismiss={(tag) => { haptic.tap(); dismissBill(tag); }} />
            ))}
          </View>
        )}

        {dismissedNames.length > 0 && (
          <Text style={s.dismissedLine}>
            Odrzucone: {dismissedNames.map((d, i) => (
              <Text key={d.tag}>
                {i > 0 ? ', ' : ''}
                <Text style={s.dismissedLink} onPress={() => { haptic.tap(); restoreBill(d.tag); }}>{d.name} ↺</Text>
              </Text>
            ))}
          </Text>
        )}

        {inactive.length > 0 && (
          <View style={s.section}>
            <Text style={s.sectionTitle}>NIEAKTYWNE</Text>
            {inactive.map((sub) => (
              <SubRow key={sub.id} sub={sub} s={s} onEdit={openEdit} onDelete={deleteSubscription} onToggle={(id) => updateSubscription(id, { active: true })} />
            ))}
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
      <AppBottomSheet visible={formOpen} onClose={() => setFormOpen(false)} initialFocusRef={editingFx ? amountRef : nameRef}
        header={<Text style={s.sheetTitle}>{editing ? 'Edytuj opłatę' : 'Nowa stała opłata'}</Text>}
        footer={(
            <View style={s.rowBetween}>
              <TouchableOpacity style={s.cancelBtn} onPress={() => { haptic.tap(); setFormOpen(false); }} activeOpacity={0.8}>
                <Text style={s.cancelBtnLabel}>Odrzuć</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.addBtn, { flex: 1 }, !canSave && s.btnDisabled]} onPress={() => { haptic.tap(); save(); }} disabled={!canSave} activeOpacity={0.8}>
                <Check size={16} color={colors.bg.primary} />
                <Text style={s.addBtnLabel}>{editing ? 'Zapisz zmiany' : 'Dodaj'}</Text>
              </TouchableOpacity>
            </View>
        )}>
            <Text style={s.label}>Nazwa</Text>
            <TextInput ref={nameRef} value={form.name} onChangeText={(v) => setF('name', v)} style={s.input} placeholder="Netflix, Spotify, siłownia..." placeholderTextColor={colors.text.muted} />

            <Text style={[s.label, s.labelSpaced]}>Kwota (zł)</Text>
            {editingFx && (
              <Text style={s.fxBanner}>
                Płatność w obcej walucie: {formatFx(editingFx)}. Wpisz ile to w PLN (z wyciągu) — kurs się zmienia, więc w razie czego popraw przy kolejnej płatności.
              </Text>
            )}
            <TextInput ref={amountRef} value={form.amount} onChangeText={(v) => setF('amount', v)} style={s.input} placeholder="49,99" placeholderTextColor={colors.text.muted} keyboardType="decimal-pad" />

            <Text style={[s.label, s.labelSpaced]}>Cykl</Text>
            <View style={s.pillRow}>
              {CYCLES.map((c) => (
                <TouchableOpacity key={c} style={[s.pill, form.billingCycle === c && s.pillOn]} onPress={() => { haptic.select(); setF('billingCycle', c); }} activeOpacity={0.8}>
                  <Text style={[s.pillLabel, form.billingCycle === c && s.pillLabelOn]}>{CYCLE_LABEL[c]}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={[s.label, s.labelSpaced]}>Następna płatność</Text>
            {/* Natywny kalendarz (2026-11-11) zamiast ręcznego wpisywania
                "DD.MM.RRRR" — ten sam picker co w wydatkach/zadaniach. */}
            <View style={s.dateRow}>
              <TextInput value={form.nextBillingDate} onChangeText={(v) => setF('nextBillingDate', maskDateDigits(v))} style={[s.input, s.dateInput]}
                placeholder="DD.MM.RRRR" placeholderTextColor={colors.text.muted} keyboardType="number-pad" maxLength={10} />
              <TouchableOpacity style={s.calBtn} onPress={openDatePicker} activeOpacity={0.7} accessibilityLabel="Wybierz z kalendarza">
                <CalendarDays size={16} color={colors.text.secondary} />
              </TouchableOpacity>
            </View>

            <Text style={[s.label, s.labelSpaced]}>Przypomnienie</Text>
            <View style={s.pillRow}>
              {REMINDER_OPTS.map((r) => (
                <TouchableOpacity key={r} style={[s.pill, form.reminderDaysBefore === r && s.pillOn]} onPress={() => { haptic.select(); setF('reminderDaysBefore', r); }} activeOpacity={0.8}>
                  <Text style={[s.pillLabel, form.reminderDaysBefore === r && s.pillLabelOn]}>{r === 0 ? 'Brak' : r === 1 ? 'Dzień przed' : `${r} dni przed`}</Text>
                </TouchableOpacity>
              ))}
            </View>
            {form.reminderDaysBefore > 0 && (
              <Text style={s.reminderHint}>Powiadomienie o 9:00 rano. Jeśli nie przychodzi, wyłącz optymalizację baterii dla appki (Ustawienia → Alerty).</Text>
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
                <View style={s.dateRow}>
                  <TextInput value={form.endDate} onChangeText={(v) => setF('endDate', maskDateDigits(v))} style={[s.input, s.dateInput]}
                    placeholder="DD.MM.RRRR" placeholderTextColor={colors.text.muted} keyboardType="number-pad" maxLength={10} />
                  <TouchableOpacity style={s.calBtn} onPress={openEndDatePicker} activeOpacity={0.7} accessibilityLabel="Wybierz koniec z kalendarza">
                    <CalendarDays size={16} color={colors.text.secondary} />
                  </TouchableOpacity>
                </View>
                {form.endDate.length === 10 && !endIso && <Text style={s.errHint}>Niepoprawna data</Text>}
                {endIso && <Text style={s.reminderHint}>Płatności po {toDisplayDate(endIso)} nie będą liczone ani przypominane.</Text>}
              </>
            )}

            <Text style={[s.label, s.labelSpaced]}>Tagi (opcjonalnie)</Text>
            <TextInput value={form.tags} onChangeText={(v) => setF('tags', v)} style={s.input} placeholder="np. prąd, dom" placeholderTextColor={colors.text.muted} autoCapitalize="none" />

            <Text style={[s.label, s.labelSpaced]}>Notatka (opcjonalnie)</Text>
            <TextInput value={form.note} onChangeText={(v) => setF('note', v)} style={[s.input, { height: 56, textAlignVertical: 'top' }]} placeholder="np. plan Family" placeholderTextColor={colors.text.muted} multiline />
            </>)}

      </AppBottomSheet>
    </SafeAreaView>
  );
}

function DetectedRow({ bill, s, onAdd, onDismiss }: {
  bill: BillCandidate; s: ReturnType<typeof makeS>;
  onAdd: (b: BillCandidate) => void; onDismiss: (tag: string) => void;
}) {
  const Icon = (LucideIcons as any)[bill.icon] ?? Bell;
  const due = nextBillingDate(bill.dayOfMonth);
  const days = daysUntil(due);
  return (
    <View style={[s.item, s.itemDetected]}>
      <View style={[s.itemIcon, { backgroundColor: colors.bg.elevated }]}>
        <Icon size={16} color={colors.text.secondary} />
      </View>
      <TouchableOpacity style={s.itemBody} onPress={() => { haptic.tap(); onAdd(bill); }} activeOpacity={0.7}>
        <Text style={s.itemName} numberOfLines={1}>{bill.name}</Text>
        <Text style={s.itemSub} numberOfLines={1}>ostatnio {zl(bill.lastAmount)} · {toDisplayDate(bill.lastDate).slice(0, 5)}{bill.months > 1 ? ` · ${bill.months} mies.` : ''}</Text>
        <Text style={s.itemSub} numberOfLines={1}>następna ≈ {toDisplayDate(due).slice(0, 5)} · {nextLabel(days)}</Text>
      </TouchableOpacity>
      <View style={s.detectedActions}>
        <TouchableOpacity onPress={() => { haptic.tap(); onAdd(bill); }} style={s.detectedAdd} activeOpacity={0.8}>
          <Plus size={13} color={colors.bg.primary} />
          <Text style={s.detectedAddLabel}>Dodaj</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => { haptic.tap(); onDismiss(bill.tag); }} style={s.iconBtn} hitSlop={6}>
          <X size={14} color={colors.text.muted} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

function SubRow({ sub, s, paid, onEdit, onDelete, onToggle }: {
  sub: Subscription; s: ReturnType<typeof makeS>; paid?: Expense | null;
  onEdit: (sub: Subscription) => void; onDelete: (id: string) => void; onToggle: (id: string) => void;
}) {
  const bill = billTagFor({ note: sub.note, tags: sub.tags, storeName: sub.name });
  const Icon = bill ? (LucideIcons as any)[bill.icon] : null;
  const days = daysUntil(sub.nextBillingDate);
  const color = paid ? colors.accent.green : urgencyColor(days);
  const nextDue = paid ? advanceNextBillingDate(sub.nextBillingDate, sub.billingCycle) : sub.nextBillingDate;
  const fx = pendingFxOf(sub);
  const end = subscriptionEndDate(sub);

  return (
    <View style={[s.item, !sub.active && s.itemInactive, fx && s.itemFx]}>
      <View style={[s.itemIcon, { backgroundColor: color + '18' }]}>
        {Icon ? <Icon size={16} color={sub.active ? color : colors.text.muted} /> : <Bell size={14} color={sub.active ? color : colors.text.muted} />}
      </View>
      <TouchableOpacity style={s.itemBody} onPress={() => { haptic.tap(); onEdit(sub); }} activeOpacity={0.7}>
        <Text style={[s.itemName, !sub.active && { color: colors.text.muted }]} numberOfLines={1}>{sub.name}</Text>
        <Text style={s.itemSub} numberOfLines={1}>
          {fx ? (
            <Text style={s.fxText}>{formatFx(fx)}{CYCLE_SHORT[sub.billingCycle]} · wpisz PLN</Text>
          ) : `${zl(sub.amount)}${CYCLE_SHORT[sub.billingCycle]}`} · {paid ? `następna ${toDisplayDate(nextDue)}` : end ? toDisplayDate(sub.nextBillingDate).slice(0, 5) : toDisplayDate(sub.nextBillingDate)}
          {end ? ` · do ${toDisplayDate(end).slice(0, 5)}.${end.slice(2, 4)}` : ''}
        </Text>
        {paid && (
          // Stuknięcie = ten wydatek w Finansach do edycji (2026-12-09, user: „złapało jako prąd coś, co nie jest
          // prądem — przenieś mnie do tej płatności”).
          <TouchableOpacity hitSlop={6} activeOpacity={0.6} accessibilityLabel="Otwórz płatność"
            onPress={() => { haptic.tap(); router.navigate({ pathname: '/finances', params: { expense: paid.id } } as any); }}>
            <Text style={[s.itemSub, { color: colors.accent.green, textDecorationLine: 'underline' }]} numberOfLines={1}>
              ✓ opłacone {toDisplayDate(paid.date.slice(0, 10)).slice(0, 5)} · {paid.storeName || paid.note || 'wydatek'} · {zl(paid.amount)} ›
            </Text>
          </TouchableOpacity>
        )}
      </TouchableOpacity>
      <View style={s.itemActions}>
        <View style={[s.daysBadge, { backgroundColor: sub.active ? color + '20' : 'transparent' }]}>
          <Text style={[s.daysBadgeLabel, { color: sub.active ? color : colors.text.muted }]}>{!sub.active ? 'off' : paid ? '✓ opłacone' : nextLabel(days)}</Text>
        </View>
        <View style={s.actionBtns}>
          <TouchableOpacity onPress={() => { haptic.tap(); onToggle(sub.id); }} style={s.iconBtn} hitSlop={6}>
            {sub.active ? <BellOff size={14} color={colors.text.muted} /> : <Check size={14} color={colors.accent.green} />}
          </TouchableOpacity>
          <TouchableOpacity onPress={() => { haptic.tap(); onEdit(sub); }} style={s.iconBtn} hitSlop={6}>
            <Edit2 size={13} color={colors.text.muted} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => { haptic.medium(); onDelete(sub.id); }} style={s.iconBtn} hitSlop={6}>
            <Trash2 size={14} color={colors.accent.red} />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.bg.primary },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing[3], paddingVertical: spacing[2] },
  backBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center', fontSize: 17, fontFamily: 'Inter_900Black', color: c.text.primary },

  scroll: { padding: spacing[4], paddingTop: spacing[2] },

  summaryCard: { flexDirection: 'row', backgroundColor: c.bg.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border.default, padding: spacing[4], marginBottom: spacing[3] },
  summaryItem: { flex: 1, alignItems: 'center', gap: 4 },
  summaryDivider: { width: 1, backgroundColor: c.border.default },
  summaryVal: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary },
  summarySub: { fontSize: 10, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: 2 },
  summaryLabel: { fontSize: 10.5, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.4 },

  card: { backgroundColor: c.bg.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border.default, padding: spacing[4], marginBottom: spacing[3] },
  label: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  labelSpaced: { marginTop: spacing[3] },
  input: {
    marginTop: spacing[2], borderWidth: 1, borderColor: c.border.default, borderRadius: radius.md,
    paddingHorizontal: spacing[3], paddingVertical: spacing[2], fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], marginTop: spacing[2] },
  dateInput: { flex: 1, marginTop: 0 },
  calBtn: { width: 42, height: 40, borderRadius: radius.md, borderWidth: 1, borderColor: c.border.default, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg.elevated },
  unitLabel: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.muted, paddingHorizontal: spacing[2] },
  pillSm: { minWidth: 40, alignItems: 'center', paddingHorizontal: spacing[2], paddingVertical: 6, borderRadius: radius.full, borderWidth: 1, borderColor: c.border.default, backgroundColor: c.bg.elevated },
  errHint: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.accent.red, marginTop: spacing[1] },
  btnDisabled: { opacity: 0.4 },
  reminderHint: { fontSize: 11, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: spacing[2], lineHeight: 15 },

  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2], marginTop: spacing[2] },
  pill: { paddingHorizontal: spacing[3], paddingVertical: 8, borderRadius: radius.full, borderWidth: 1, borderColor: c.border.default, backgroundColor: c.bg.elevated },
  pillOn: { backgroundColor: c.text.bright, borderColor: c.text.bright },
  pillLabel: { fontSize: 11.5, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  pillLabelOn: { color: c.bg.primary },

  cancelBtn: { paddingHorizontal: spacing[4], paddingVertical: spacing[3], borderRadius: radius.md, borderWidth: 1, borderColor: c.border.default },
  cancelBtnLabel: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.muted },
  addBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: c.text.bright, borderRadius: radius.md, paddingHorizontal: spacing[4], paddingVertical: spacing[3] },
  addBtnLabel: { fontSize: 13, fontFamily: 'Inter_900Black', color: c.bg.primary },


  section: { gap: spacing[2], marginTop: spacing[1] },
  sheetTitle: { fontSize: 17, fontFamily: 'Inter_900Black', color: c.text.primary, marginBottom: spacing[2] },
  sectionSpaced: { marginTop: spacing[4] },
  sectionHint: { fontSize: 11, fontFamily: 'Inter_500Medium', color: c.text.muted, lineHeight: 15, marginBottom: spacing[1] },
  itemDetected: { borderStyle: 'dashed' },
  detectedActions: { flexDirection: 'row', alignItems: 'center', gap: spacing[1] },
  detectedAdd: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: c.text.bright, borderRadius: radius.sm, paddingHorizontal: spacing[2], height: 28 },
  detectedAddLabel: { fontSize: 11, fontFamily: 'Inter_900Black', color: c.bg.primary },
  dismissedLine: { fontSize: 11, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: spacing[3] },
  dismissedLink: { fontFamily: 'Inter_700Bold', color: c.text.secondary },
  sectionTitle: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: spacing[1] },

  item: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], backgroundColor: c.bg.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border.default, padding: spacing[3] },
  itemInactive: { opacity: 0.5 },
  itemFx: { borderColor: c.accent.red },
  fxText: { color: c.accent.red, fontFamily: 'Inter_700Bold' },
  fxBanner: { fontSize: 11.5, fontFamily: 'Inter_700Bold', color: c.accent.red, marginTop: spacing[2], lineHeight: 16 },
  fxSummary: { fontSize: 10, fontFamily: 'Inter_700Bold', color: c.accent.red, marginTop: 2 },
  itemIcon: { width: 36, height: 36, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  itemBody: { flex: 1, gap: 2 },
  itemName: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  itemSub: { fontSize: 11, fontFamily: 'Inter_500Medium', color: c.text.muted },
  itemActions: { alignItems: 'flex-end', gap: spacing[2] },
  daysBadge: { paddingHorizontal: spacing[2], paddingVertical: 2, borderRadius: radius.sm },
  daysBadgeLabel: { fontSize: 10, fontFamily: 'Inter_900Black' },
  actionBtns: { flexDirection: 'row', gap: spacing[1] },
  iconBtn: { width: 28, height: 28, borderRadius: radius.sm, backgroundColor: c.bg.elevated, alignItems: 'center', justifyContent: 'center' },
  sortRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing[2], flexWrap: 'wrap' },
  sortChips: { flexDirection: 'row', gap: 4 },
  sortChip: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  sortChipOn: { backgroundColor: c.text.bright },
  sortLabel: { fontSize: 11, fontFamily: 'Inter_800ExtraBold', color: c.text.muted },
  sortLabelOn: { color: c.bg.primary },
}));
