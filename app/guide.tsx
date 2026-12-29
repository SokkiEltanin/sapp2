import { useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import {
  Activity, Bell, Briefcase, CalendarDays, Car, Check, ChevronRight, CloudUpload, CreditCard, LayoutGrid, PersonStanding, ReceiptText, RefreshCw, Repeat, Smile, StickyNote, Target, type LucideIcon,
  Landmark,
} from 'lucide-react-native';
import ScreenHeader from '@/components/design/ScreenHeader';
import { useTour } from '@/components/TourOverlay';
import { radius, spacing, themedStyles } from '@/theme';
import { colors } from '@/theme/colors';
import { goBack, openTab } from '@/services/nav';
import { getLastBackupAt } from '@/services/cloudBackup';
import { refreshCalendarLink, useCalendarLink } from '@/hooks/useCalendarLink';
import { useBalanceStore } from '@/store/balanceStore';
import { useBankQueue } from '@/store/bankQueueStore';
import { useCalendarStore } from '@/store/calendarStore';
import { useExpensesStore } from '@/store/expensesStore';
import { useHealthStore } from '@/store/healthStore';
import { useHistoryOpen } from '@/store/historyStore';
import { useModulesStore, type ModuleKey } from '@/store/modulesStore';
import { usePopupStore } from '@/store/popupStore';
import type { TourKey } from '@/utils/tours';
import { tabFromPath } from '@/utils/desktopColumns';
import { haptic } from '@/utils/haptics';

const settings = (section: string) => router.push({ pathname: '/settings', params: { section } } as any);
const now = () => `${Date.now()}_`;

const SCREENS: { tab: TourKey; path: string; icon: LucideIcon; name: string; what: string; module?: ModuleKey }[] = [
  { tab: 'index', path: '/', icon: LayoutGrid, name: 'Start', what: 'podgląd całego dnia' },
  { tab: 'daily', path: '/daily', icon: Activity, name: 'Daily', what: 'sen, humor, ciało, notatki' },
  { tab: 'finances', path: '/finances', icon: CreditCard, name: 'Finanse', what: 'wydatki, saldo, praca, opłaty' },
  { tab: 'tasks', path: '/tasks', icon: CalendarDays, name: 'Zadania', what: 'lista zadań i kalendarz' },
  { tab: 'work', path: '/work', icon: Briefcase, name: 'Praca', what: 'godziny, grafik, wypłaty', module: 'work' },
  { tab: 'vehicles', path: '/vehicles', icon: Car, name: 'Pojazdy', what: 'tankowania, serwis, terminy', module: 'vehicles' },
  { tab: 'subscriptions', path: '/subscriptions', icon: Repeat, name: 'Stałe opłaty', what: 'terminy i przypomnienia' },
  { tab: 'replacements', path: '/replacements', icon: RefreshCw, name: 'Wymiany', what: 'filtry i inne rzeczy na zmianę' },
  { tab: 'notes', path: '/notes', icon: StickyNote, name: 'Notatki', what: 'teksty, listy i rysunki' },
  { tab: 'bank', path: '/bank-review', icon: Landmark, name: 'Bank', what: 'płatności do zatwierdzenia' },
];

// „Chcę…” (2026-12-29): od potrzeby do miejsca, bo nazwy ekranów nic jeszcze nowej osobie nie mówią.
const WANTS: { icon: LucideIcon; label: string; go: () => void; module?: ModuleKey; bell?: boolean }[] = [
  { icon: ReceiptText, label: 'Dodać wydatek albo paragon', go: () => openTab('/finances', { add: '1' }) },
  { icon: Target, label: 'Ustawić limit wydatków', go: () => openTab('/finances', { budget: '1' }) },
  { icon: Repeat, label: 'Zapisać stałą opłatę', go: () => router.push('/subscriptions') },
  { icon: Briefcase, label: 'Zobaczyć, ile zarobię', go: () => router.push('/work'), module: 'work' },
  { icon: Car, label: 'Zapisać tankowanie albo serwis', go: () => router.push('/vehicles'), module: 'vehicles' },
  { icon: Smile, label: 'Zapisać humor', go: () => openTab('/daily', { mood: now() }), module: 'mood' },
  { icon: PersonStanding, label: 'Zaznaczyć, że coś boli', go: () => openTab('/daily', { wellbeing: now() }), module: 'mood' },
  { icon: StickyNote, label: 'Napisać notatkę', go: () => router.push('/notes' as any) },
  { icon: Bell, label: 'Cofnąć pomyłkę', go: () => useHistoryOpen.setState({ open: true }), bell: true },
  { icon: LayoutGrid, label: 'Zmienić układ albo ukryć, czego nie używam', go: () => settings('ekrany') },
  { icon: CloudUpload, label: 'Zrobić kopię albo zmienić telefon', go: () => settings('dane') },
];

/** Przewodnik (2026-12-29, user: „starting guide, żeby wiedzieli, co jest”): Ustawienia → Przewodnik, Szukaj, koniec pierwszego startu. */
export default function GuideScreen() {
  const s = makeS();
  const mods = useModulesStore((x) => x.on);
  const bell = usePopupStore((x) => x.history);
  const balance = useBalanceStore((x) => x.offset != null);
  const expense = useExpensesStore((x) => x.expenses.length > 0);
  const task = useCalendarStore((x) => x.tasks.length > 0);
  const calendar = useCalendarLink((x) => x.connected);
  const bank = useBankQueue((x) => x.enabled);
  const watch = useHealthStore((x) => x.connected);
  const [backup, setBackup] = useState(false);
  useEffect(() => { void refreshCalendarLink(); getLastBackupAt().then((v) => setBackup(!!v)).catch(() => {}); }, []);
  const native = Platform.OS !== 'web';

  const steps: { label: string; why: string; ok: boolean; go: () => void }[] = [
    { label: 'Wpisz saldo', why: 'potem liczy się samo', ok: balance, go: () => openTab('/finances') },
    { label: 'Dodaj pierwszy wydatek', why: 'ręcznie albo z paragonu', ok: expense, go: () => openTab('/finances', { add: '1' }) },
    { label: 'Dodaj pierwsze zadanie', why: 'z terminem i przypomnieniem', ok: task, go: () => openTab('/tasks', { add: '1' }) },
    ...(native ? [
      { label: 'Połącz Kalendarz Google', why: 'wydarzenia i zmiany w pracy w appce', ok: !!calendar, go: () => settings('polaczenia') },
      { label: 'Włącz płatności z banku', why: 'wydatki dopisują się z powiadomień', ok: bank, go: () => settings('finanse') },
      ...(mods.watch !== false ? [{ label: 'Połącz zegarek', why: 'kroki i sen', ok: watch, go: () => settings('polaczenia') }] : []),
    ] : []),
    { label: 'Zrób kopię zapasową', why: 'dane wrócą na nowym telefonie', ok: backup, go: () => settings('dane') },
  ];
  const ready = steps.filter((x) => x.ok).length;

  return (
    <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
      <ScreenHeader title="Przewodnik" onBack={goBack} />
      <ScrollView contentContainerStyle={s.body}>
        <View style={s.head}>
          <Text style={s.cap} accessibilityRole="header">Pierwsze kroki</Text>
          <Text style={s.count}>{ready} z {steps.length}</Text>
        </View>
        <View style={s.card}>
          {steps.map((x, i) => (
            <TouchableOpacity key={x.label} style={[s.row, i > 0 && s.line]} disabled={x.ok} onPress={() => { haptic.tap(); x.go(); }} activeOpacity={0.7}
              accessibilityRole="button" accessibilityState={{ checked: x.ok, disabled: x.ok }}>
              <View style={[s.tick, x.ok && s.tickOn]}>{x.ok && <Check size={13} strokeWidth={3} color={colors.bg.primary} />}</View>
              <View style={s.mid}>
                <Text style={[s.name, x.ok && s.off]}>{x.label}</Text>
                {!x.ok && <Text style={s.sub}>{x.why}</Text>}
              </View>
              {!x.ok && <ChevronRight size={16} color={colors.text.muted} />}
            </TouchableOpacity>
          ))}
        </View>

        <Text style={[s.cap, s.gapTop]} accessibilityRole="header">Pokaż mi ekran</Text>
        <View style={s.grid}>
          {SCREENS.filter((x) => !x.module || mods[x.module] !== false).map((x) => (
            <TouchableOpacity key={x.tab} style={s.tile} onPress={() => { haptic.tap(); useTour.setState({ ask: x.tab }); if (tabFromPath(x.path)) openTab(x.path as '/'); else router.push(x.path as any); }} activeOpacity={0.7} accessibilityRole="button">
              <x.icon size={20} color={colors.text.primary} />
              <Text style={s.name}>{x.name}</Text>
              <Text style={s.sub}>{x.what}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={[s.cap, s.gapTop]} accessibilityRole="header">Chcę…</Text>
        <View style={s.card}>
          {WANTS.filter((x) => (!x.module || mods[x.module] !== false) && (!x.bell || bell)).map((x, i) => (
            <TouchableOpacity key={x.label} style={[s.row, i > 0 && s.line]} onPress={() => { haptic.tap(); x.go(); }} activeOpacity={0.7} accessibilityRole="button">
              <x.icon size={18} color={colors.text.secondary} />
              <Text style={[s.name, s.mid]}>{x.label}</Text>
              <ChevronRight size={16} color={colors.text.muted} />
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.bg.primary },
  body: { padding: spacing[4], paddingBottom: spacing[8], gap: spacing[2] },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  gapTop: { marginTop: spacing[4] },
  cap: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  count: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.muted, fontVariant: ['tabular-nums'] },
  card: { backgroundColor: c.bg.card, borderRadius: radius.xl, paddingHorizontal: spacing[4] },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing[3], paddingVertical: spacing[2] },
  line: { borderTopWidth: 1, borderTopColor: c.ui.line },
  tick: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: c.ui.dim, alignItems: 'center', justifyContent: 'center' },
  tickOn: { backgroundColor: c.text.secondary, borderColor: c.text.secondary },
  mid: { flex: 1, minWidth: 0 },
  name: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  off: { color: c.text.muted },
  sub: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  tile: { flexGrow: 1, flexBasis: '46%', backgroundColor: c.bg.card, borderRadius: radius.xl, padding: spacing[4], gap: spacing[1] },
}));
