import LazyMount from '@/components/design/LazyMount';
import AddExpenseModal from '@/components/finances/AddExpenseModal';
import type { Expense } from '@/types/finances';
import { goBack, openTab, openScreen } from '@/services/nav';
import { useDeferredValue, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronLeft, ChevronRight, Search, X, Receipt, StickyNote, CheckSquare, CalendarDays, Repeat, RefreshCw, Car, Sparkles, Settings, PersonStanding, ShieldCheck, Smile } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { useExpensesStore } from '@/store/expensesStore';
import { useNotesStore } from '@/store/notesStore';
import { useCalendarStore } from '@/store/calendarStore';
import { useSubscriptionsStore } from '@/store/subscriptionsStore';
import { useReplacementsStore } from '@/store/replacementsStore';
import { usePopupStore } from '@/store/popupStore';
import { useWarrantyStore } from '@/store/warrantyStore';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { useGoodThingsStore } from '@/store/goodThingsStore';
import { useWellbeingStore } from '@/store/wellbeingStore';
import { useMoodStore } from '@/store/moodStore';
import { useModule, useModulesStore } from '@/store/modulesStore';
import { PLACES, SHORTCUTS, type Place } from '@/components/guide/places';
import { findPlaces } from '@/utils/placeSearch';
import { tr } from '@/i18n';
import { globalSearch, type HitKind, type SearchHit } from '@/utils/globalSearch';
import { openNote } from '@/services/notesNav';
import AmountCol from '@/components/finances/AmountCol';
import { haptic } from '@/utils/haptics';
import { zl } from '@/utils/money';

// Szukaj w całej appce (2026-11-14) — lupa w dolnym pasku. Logika: utils/globalSearch.ts.
const GROUPS: { kind: HitKind; label: string; Icon: typeof Receipt }[] = [
  { kind: 'expense', label: 'Transakcje', Icon: Receipt },
  { kind: 'note', label: 'Notatki', Icon: StickyNote },
  { kind: 'task', label: 'Zadania', Icon: CheckSquare },
  { kind: 'event', label: 'Kalendarz', Icon: CalendarDays },
  { kind: 'subscription', label: 'Stałe opłaty', Icon: Repeat },
  { kind: 'replacement', label: 'Wymiany', Icon: RefreshCw },
  { kind: 'warranty', label: 'Gwarancje', Icon: ShieldCheck },
  { kind: 'vehicle', label: 'Pojazdy', Icon: Car },
  { kind: 'body', label: 'Ciało', Icon: PersonStanding },
  { kind: 'mood', label: 'Humor', Icon: Smile },
  { kind: 'good', label: 'Dobre rzeczy', Icon: Sparkles },
];
const dateLabel = (d?: string) => (d ? `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(2, 4)}` : '');

function openHit(h: SearchHit, edit: (id: string) => void) {
  haptic.tap();
  switch (h.kind) {
    case 'expense': edit(h.id); break; // na miejscu, żeby „wstecz” wróciło do wyników (2027-01-02)
    case 'note': openNote(h.id); break;
    case 'task': openTab('/tasks', { task: h.id }); break;
    case 'event': openTab('/tasks', { day: h.date! }); break; // dzień z wydarzeniami (DayDetailModal)
    case 'subscription': openScreen({ pathname: '/subscriptions', params: { id: h.id } }); break;
    case 'replacement': openScreen({ pathname: '/replacements', params: { id: h.id } }); break;
    case 'warranty': openTab('/finances', { warranty: h.id }); break;
    case 'vehicle': openScreen({ pathname: '/vehicles', params: { id: h.id } }); break;
    case 'body': openTab('/daily', { body: h.date! }); break;   // historia ciała na tym dniu
    case 'mood': openTab('/daily', { moodDay: h.date! }); break; // statystyki z tym dniem
    case 'good': openTab('/daily', { good: h.id }); break;
  }
}

// Ostatnie szukania (2026-12-26) — tylko do zamknięcia appki; zapamiętane, gdy wynik okazał się trafiony.
let recentQ: string[] = [];
const remember = (q: string) => { const t = q.trim(); if (t.length >= 2) recentQ = [t, ...recentQ.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 5); };

export default function SearchScreen() {
  const s = makeS();
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<Expense | null>(null);
  const recent = q ? [] : recentQ;
  const dq = useDeferredValue(q);
  const expenses = useExpensesStore((st) => st.expenses);
  const notes = useNotesStore((st) => st.notes);
  const tasks = useCalendarStore((st) => st.tasks);
  const subscriptions = useSubscriptionsStore((st) => st.subscriptions);
  const replacements = useReplacementsStore((st) => st.items);
  const warrantiesOn = usePopupStore((st) => st.warranties);
  const warranties = useWarrantyStore((st) => st.items);
  const vehicles = useVehiclesStore((st) => st.vehicles);
  const good = useGoodThingsStore((st) => st.items);
  const moodOn = useModule('mood');
  const bodyOn = useModule('body');
  const carOn = useModule('vehicles');
  const pains = useWellbeingStore((st) => st.pains);
  const wellDays = useWellbeingStore((st) => st.days);
  const moods = useMoodStore((st) => st.entries);
  const ownEvents = useCalendarStore((st) => st.events);
  const gcalEvents = useCalendarStore((st) => st.gcalEvents);
  const res = useMemo(
    () => globalSearch({ expenses, notes, tasks, subscriptions, replacements, warranties: warrantiesOn ? warranties : [], vehicles: carOn ? vehicles : [], good, events: [...ownEvents, ...gcalEvents], ...(bodyOn ? { pains, wellDays } : null), ...(moodOn ? { moods } : null) }, dq),
    [dq, expenses, notes, tasks, subscriptions, replacements, warranties, warrantiesOn, vehicles, good, ownEvents, gcalEvents, moodOn, bodyOn, carOn, pains, wellDays, moods],
  );

  const bell = usePopupStore((st) => st.history);
  const mods = useModulesStore((st) => st.on);
  const allowed = (x: Place) => (!x.module || mods[x.module] !== false) && (!x.bell || bell);
  const typed = dq.trim().length >= 2;
  const places = useMemo(() => (typed ? findPlaces(PLACES.filter(allowed), dq, tr) : []), [typed, dq, mods, bell]); // eslint-disable-line react-hooks/exhaustive-deps
  // Jedna grupa na raz (2026-12-29): 30 transakcji spychało zadania i notatki daleko w dół. Domyślnie po 4 z każdej.
  const [only, setOnly] = useState<HitKind | null>(null);
  const groups = GROUPS.filter((g) => res[g.kind].length);
  const active = only && res[only].length ? only : null;
  const shown = active ? groups.filter((g) => g.kind === active) : groups;
  const count = (n: number) => `${n}${n >= 30 ? '+' : ''}`;

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <View style={s.header}>
        <TouchableOpacity onPress={goBack} accessibilityLabel="Wstecz" style={s.headBtn}><ChevronLeft size={22} color={colors.text.primary} /></TouchableOpacity>
        <View style={s.field}>
          <Search size={17} color={colors.text.muted} />
          <TextInput value={q} onChangeText={(t) => { setQ(t); setOnly(null); }} autoFocus placeholder="Szukaj we wszystkim" placeholderTextColor={colors.text.muted}
            // Esc na komputerze: pierwszy czyści, w pustym polu zamyka
            onKeyPress={(e) => { if (e.nativeEvent.key === 'Escape') { if (q) setQ(''); else goBack(); } }}
            style={s.input} autoCorrect={false} returnKeyType="search" />
          {q ? <TouchableOpacity onPress={() => { haptic.tap(); setQ(''); setOnly(null); }} hitSlop={14} accessibilityLabel="Wyczyść"><X size={17} color={colors.text.muted} /></TouchableOpacity> : null}
        </View>
      </View>

      {typed && groups.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.filters} contentContainerStyle={s.filterRow} keyboardShouldPersistTaps="handled">
          {[null, ...groups.map((g) => g.kind)].map((k) => {
            const on = active === k;
            return (
              <TouchableOpacity key={k ?? 'all'} style={[s.chip, on && s.chipOn]} onPress={() => { haptic.select(); setOnly(k); }} activeOpacity={0.8} accessibilityState={{ selected: on }}>
                <Text style={[s.chipTxt, on && s.chipTxtOn]}>{k ? groups.find((g) => g.kind === k)!.label : 'Wszystko'}{k ? <Text style={[s.chipN, on && s.chipTxtOn]}>  {count(res[k].length)}</Text> : null}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      <ScrollView contentContainerStyle={s.list} keyboardShouldPersistTaps="handled">
        {!typed ? (
          <>
            {recent.length > 0 && (
              <View style={s.group}>
                <Text style={s.groupLabel}>Ostatnio szukane</Text>
                <View style={s.chips}>
                  {recent.map((r) => (
                    <TouchableOpacity key={r} style={s.chip} onPress={() => { haptic.tap(); setQ(r); }} activeOpacity={0.7}>
                      <Text style={s.chipTxt} numberOfLines={1}>{r}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}
            <View style={s.group}>
              <Text style={s.groupLabel}>Przejdź do</Text>
              <View style={s.grid}>
                {SHORTCUTS.filter(allowed).map((x) => (
                  <TouchableOpacity key={x.id} style={s.tile} onPress={() => { haptic.tap(); x.go(); }} activeOpacity={0.7} accessibilityRole="button">
                    <x.icon size={18} color={colors.text.secondary} />
                    <Text style={s.tileTxt} numberOfLines={2}>{x.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            <Text style={s.hint}>{bodyOn ? 'Szukasz też po kwocie, produkcie z paragonu albo pytaniem „kiedy bolała głowa”.' : 'Szukasz też po kwocie albo produkcie z paragonu.'}</Text>
          </>
        ) : (<>
        {places.length > 0 && !active && (
          <View style={s.group}>
            <Text style={s.groupLabel}>Ekrany i funkcje</Text>
            <View style={s.card}>
              {places.map((x, i) => (
                <TouchableOpacity key={x.id} style={[s.row, i > 0 && s.line]} onPress={() => { remember(dq); haptic.tap(); x.go(); }} activeOpacity={0.7} accessibilityRole="button">
                  <x.icon size={18} color={colors.text.secondary} />
                  <View style={s.main}>
                    <Text style={s.title} numberOfLines={2}>{x.name}</Text>
                    {x.what ? <Text style={s.sub} numberOfLines={1}>{x.what}</Text> : null}
                  </View>
                  <ChevronRight size={16} color={colors.text.muted} />
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}
        {res.total === 0 && <Text style={s.empty}>{places.length ? `W Twoich wpisach nie ma „${dq.trim()}”.` : `Nic nie znaleziono dla „${dq.trim()}”. Spróbuj krótszego słowa.`}</Text>}
        {shown.map(({ kind, label, Icon }) => {
          const hits = active ? res[kind] : res[kind].slice(0, res[kind].length > FIRST + 1 ? FIRST : FIRST + 1);
          return (
            <View key={kind} style={s.group}>
              <View style={s.groupHead}>
                <Icon size={14} color={colors.text.muted} />
                <Text style={s.groupLabel}>{label}</Text>
              </View>
              <View style={s.card}>
                {hits.map((h, i) => (
                  <TouchableOpacity key={h.id} style={[s.row, i > 0 && s.line]} onPress={() => { remember(dq); openHit(h, (id) => setEdit(useExpensesStore.getState().expenses.find((e) => e.id === id) ?? null)); }} activeOpacity={0.7}>
                    {h.amount != null && <AmountCol text={zl(Math.abs(h.amount))} flow={h.amount > 0 ? 'in' : 'out'} />}
                    <View style={s.main}>
                      <Text style={s.title} numberOfLines={2}>{h.title.replace(/^\[([^\]]+)\]\s*/, '$1 · ')}</Text>
                      {(h.sub || h.date) ? <Text style={s.sub} numberOfLines={1}>{[dateLabel(h.date), h.sub].filter(Boolean).join(' · ')}</Text> : null}
                    </View>
                  </TouchableOpacity>
                ))}
                {hits.length < res[kind].length && (
                  <TouchableOpacity style={[s.more, s.line]} onPress={() => { haptic.tap(); setOnly(kind); }} activeOpacity={0.7}>
                    <Text style={s.moreTxt}>{`Pokaż wszystkie (${count(res[kind].length)})`}</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          );
        })}
        {/* Ustawienia mają własne szukanie (2026-12-20, audyt UX: „bank”, „kopia” tu nic nie dawały) — jeden stuk dalej. */}
        {!active && (
          <TouchableOpacity style={s.setRow} onPress={() => { haptic.tap(); openScreen({ pathname: '/settings', params: { q: dq.trim() } }); }} activeOpacity={0.7}>
            <Settings size={16} color={colors.text.muted} />
            <Text style={s.setTxt} numberOfLines={1}>{`Szukaj „${dq.trim()}” w Ustawieniach`}</Text>
            <ChevronRight size={16} color={colors.text.muted} />
          </TouchableOpacity>
        )}
        </>)}
      </ScrollView>
      <LazyMount visible={!!edit}>
        <AddExpenseModal visible={!!edit} onClose={() => setEdit(null)} editingExpense={edit} />
      </LazyMount>
    </SafeAreaView>
  );
}

const FIRST = 4;

const makeS = themedStyles((c) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.bg.primary },
  header: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 6, paddingRight: spacing[4], paddingVertical: spacing[2] },
  headBtn: { width: 44, height: 46, alignItems: 'center', justifyContent: 'center' },
  field: { flex: 1, minWidth: 0, height: 46, flexDirection: 'row', alignItems: 'center', gap: spacing[2], borderRadius: radius.lg, backgroundColor: c.bg.card, paddingHorizontal: spacing[3] },
  input: { flex: 1, minWidth: 0, height: 46, fontSize: 15, fontFamily: 'Inter_700Bold', color: c.text.primary },
  filters: { flexGrow: 0, flexShrink: 0 },
  filterRow: { gap: 6, paddingHorizontal: spacing[4], paddingVertical: 4 },
  list: { paddingHorizontal: spacing[4], paddingBottom: 60 },
  empty: { fontSize: 14, fontFamily: 'Inter_600SemiBold', color: c.text.secondary, lineHeight: 20, paddingTop: spacing[4] },
  hint: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.muted, lineHeight: 18, marginTop: spacing[4] },
  group: { marginTop: spacing[3] },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  groupLabel: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary },
  card: { marginTop: 6, borderRadius: radius.lg, backgroundColor: c.bg.card, paddingHorizontal: spacing[3] },
  row: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: spacing[3], paddingVertical: 8 },
  line: { borderTopWidth: 1, borderTopColor: c.ui.line },
  more: { height: 46, alignItems: 'center', justifyContent: 'center' },
  moreTxt: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  chip: { height: 38, justifyContent: 'center', maxWidth: '100%', paddingHorizontal: 14, borderRadius: radius.full, backgroundColor: c.bg.card },
  chipOn: { backgroundColor: c.text.bright },
  chipTxt: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  chipTxtOn: { color: c.bg.primary },
  chipN: { color: c.text.muted },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  tile: { flexGrow: 1, flexBasis: '45%', minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: spacing[3], paddingVertical: 8, borderRadius: radius.lg, backgroundColor: c.bg.card },
  tileTxt: { flex: 1, minWidth: 0, fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  main: { flex: 1, minWidth: 0 },
  title: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  sub: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: 1 },
  setRow: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: spacing[2], marginTop: spacing[4], paddingHorizontal: spacing[3], borderRadius: radius.lg, backgroundColor: c.bg.card },
  setTxt: { flex: 1, minWidth: 0, fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.secondary },
}));

export { ErrorBoundary } from '@/components/ScreenError';
