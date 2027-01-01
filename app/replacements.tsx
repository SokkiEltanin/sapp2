import { goBack, clearParams } from '@/services/nav';
import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { ChevronDown, ChevronUp, Plus, Check, ShoppingBag, X, Car, RefreshCw } from 'lucide-react-native';
import ScreenHeader from '@/components/design/ScreenHeader';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import ReplaceSheet, { ReplaceIcon } from '@/components/replacements/ReplaceSheet';
import { spot } from '@/services/spots';
import LazyMount from '@/components/design/LazyMount';
import { useReplacementsStore } from '@/store/replacementsStore';
import { useExpensesStore } from '@/store/expensesStore';
import { useVehiclesStore } from '@/store/vehiclesStore';
import type { ReplaceItem } from '@/types/replacements';
import { REPLACE_PRESETS, presetByKey, allReplaceRows, shortEvery, pendingBuy, yearlyCost } from '@/utils/replacements';
import { toDisplayDate } from '@/utils/dateInput';
import { DEADLINE_SOON_DAYS, renewMaintenance, odometerOf } from '@/utils/vehicleDeadlines';
import { todayISO } from '@/utils/date';
import { offerUndo } from '@/services/undo';
import FitText from '@/ui/FitText';
import EmptyState from '@/components/design/EmptyState';
import DeadlineSheet from '@/components/vehicles/DeadlineSheet';
import type { MaintKind, Vehicle } from '@/types/vehicles';
import { haptic } from '@/utils/haptics';
import { tr } from '@/i18n';
import { zl, money } from '@/utils/money';

// Ekran "Wymiany" (2026-11-13, user: "wszystko z wymianami, filtrów w dzbanku,
// do powietrza itp itd i szczoteczek końcówek"). Zasada 10 — dane na wierzchu:
//   1. Trzy liczby: po terminie / w 7 dni / koszt roczny (z cen na paragonach).
//   2. "Kupione — wymienione?" — zakup pasujący do słów rzeczy po ostatniej
//      wymianie (utils/replacements.ts's pendingBuy): 1 stuknięcie = wymiana z
//      datą zakupu, "nie to" = już nie pytaj o ten paragon.
//   3. Lista od najpilniejszej: pasek zużycia, termin, ✓ = wymienione dziś.
//      Razem z serwisem pojazdów (olej, klocki…; dane w Pojazdach — tap tam,
//      ✓ dopisuje wykonanie do historii pojazdu).
//   4. Szablony do szybkiego dodania — domyślnie zwinięte (user: "zajmują dużo miejsca").
// Konfiguracja (co ile, przypomnienie, słowa, historia) → ReplaceSheet.

// "DD.MM", a z innego roku "DD.MM.RR" (olej sprzed roku nie może udawać tegorocznego).
const shortDate = (iso: string, today: string) =>
  (iso.slice(0, 4) === today.slice(0, 4) ? toDisplayDate(iso).slice(0, 5) : `${toDisplayDate(iso).slice(0, 6)}${iso.slice(2, 4)}`);

export default function ReplacementsScreen() {
  const s = makeS();
  const insets = useSafeAreaInsets();
  const items = useReplacementsStore((st) => st.items);
  const replaced = useReplacementsStore((st) => st.replaced);
  const dismissBuy = useReplacementsStore((st) => st.dismissBuy);
  const expenses = useExpensesStore((st) => st.expenses);
  const vehicles = useVehiclesStore((st) => st.vehicles);
  const addMaintenance = useVehiclesStore((st) => st.addMaintenance);
  const [presetsOpen, setPresetsOpen] = useState<boolean | null>(null); // null = zwinięte, a przy pustej liście rozwinięte
  const [deadline, setDeadline] = useState<{ vehicle: Vehicle; kind: MaintKind } | null>(null);

  const [sheet, setSheet] = useState<{ editing?: ReplaceItem | null; preset?: string | null } | null>(null);
  // Wynik z „Szukaj” (`?id=`) otwiera od razu tę pozycję, nie samą listę (2026-12-26).
  const { id: idParam } = useLocalSearchParams<{ id?: string }>();
  useEffect(() => {
    if (!idParam) return;
    const x = useReplacementsStore.getState().items.find((i) => i.id === idParam);
    if (x) setSheet({ editing: x });
    clearParams('id');
  }, [idParam]); // eslint-disable-line react-hooks/exhaustive-deps
  const today = todayISO();
  const now = useMemo(() => new Date(), [today]);

  const rows = useMemo(() => allReplaceRows(items, vehicles, now), [items, vehicles, now]);
  const buys = useMemo(() => items.map((it) => ({ it, buy: pendingBuy(it, expenses) })).filter((x) => x.buy), [items, expenses]);
  const costs = useMemo(() => new Map(items.map((it) => [it.id, yearlyCost(it, expenses)])), [items, expenses]);
  const overdue = rows.filter((r) => r.due.daysLeft < 0).length;
  // „Niedługo” (2026-12-26): auto ma próg 30 dni jak kontrolki w Pojazdach, rzeczy domowe tydzień.
  const isSoon = (r: (typeof rows)[number]) => r.due.daysLeft >= 0 && r.due.daysLeft <= (r.kind === 'car' ? DEADLINE_SOON_DAYS : 7);
  const soon = rows.filter((r) => r.due.daysLeft >= 0 && r.due.daysLeft <= DEADLINE_SOON_DAYS).length;
  const knownCosts = [...costs.values()].filter((v): v is number => v != null);
  const yearTotal = knownCosts.reduce((a, b) => a + b, 0);
  const later = rows.length - overdue - soon;
  const presetsShown = presetsOpen ?? rows.length === 0;
  const missingPresets = REPLACE_PRESETS.filter((p) => !items.some((it) => it.preset === p.key));

  const open = (v: { editing?: ReplaceItem | null; preset?: string | null }) => { haptic.tap(); setSheet(v); };
  // Jedno stuknięcie zapisuje, więc zawsze „Cofnij” (2026-12-26, przegląd UX).
  const done = (it: ReplaceItem, date: string) => {
    if (date.slice(0, 10) === it.lastDate) return;
    haptic.success(); replaced(it.id, date);
    offerUndo(`Wymienione: ${it.name}`, () => {
      const st = useReplacementsStore.getState();
      if (st.items.some((x) => x.id === it.id)) useReplacementsStore.setState({ items: st.items.map((x) => (x.id === it.id ? { ...it, updatedAt: new Date().toISOString() } : x)) });
    });
  };

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <ScreenHeader title="Wymiany" onBack={goBack} />

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        {rows.length === 0 ? (
          <EmptyState compact icon={RefreshCw} title="Nic do wymiany" text="Filtry, końcówki szczoteczki, olej w aucie — dodaj, co wymieniasz, a appka przypomni i pokaże koszt na rok."
            action={{ label: 'Dodaj wymianę', onPress: () => open({}) }} />
        ) : (
          <View style={s.stats} ref={spot('rep-stats')} collapsable={false}>
            <View style={s.stat}>
              <Text style={[s.statNum, overdue > 0 && { color: colors.accent.redTxt }]}>{overdue}</Text>
              <Text style={s.statKey}>po terminie</Text>
            </View>
            <View style={s.stat}>
              <Text style={[s.statNum, rows.some(isSoon) && { color: colors.accent.orange }]}>{soon}</Text>
              <Text style={s.statKey}>w 30 dni</Text>
            </View>
            <View style={s.stat}>
              {/* Koszt na rok dopiero, gdy jakiś znamy (z paragonów); inaczej kreska nic nie mówiła (2026-12-29). */}
              {knownCosts.length ? <FitText style={s.statNum} minimumFontScale={0.6}>{money(yearTotal)}<Text style={s.statUnit}> zł</Text></FitText> : <Text style={s.statNum}>{later}</Text>}
              <Text style={s.statKey}>{knownCosts.length ? 'na rok' : 'później'}</Text>
            </View>
          </View>
        )}

        {buys.map(({ it, buy }) => (
          <View key={it.id} style={s.buy}>
            <ShoppingBag size={16} color={colors.accent.blue} />
            <View style={{ flex: 1 }}>
              <Text style={s.buyTitle} numberOfLines={1}>{it.name} — wymienione?</Text>
              <Text style={s.buySub} numberOfLines={1}>kupione {shortDate(buy!.date, today)}: {buy!.text}{buy!.price ? ` · ${zl(buy!.price)}` : ''}</Text>
            </View>
            <TouchableOpacity style={s.buyYes} onPress={() => done(it, buy!.date)} activeOpacity={0.8}>
              <Text style={s.buyYesLabel}>Tak</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => { haptic.tap(); dismissBuy(it.id, buy!.expenseId); }} hitSlop={8} accessibilityLabel="To nie to">
              <X size={15} color={colors.text.muted} />
            </TouchableOpacity>
          </View>
        ))}

        {rows.map((r, i) => {
          const { due } = r;
          const color = due.daysLeft < 0 ? colors.accent.redTxt : isSoon(r) ? colors.accent.orange : colors.text.secondary;
          const isCar = r.kind === 'car';
          const lastDate = isCar ? r.car.lastDate : r.item.lastDate;
          const isDeadline = r.kind === 'car' && !r.car.part && (r.car.kind === 'oc' || r.car.kind === 'przeglad'); // tu data i koszt z formularza
          const doneToday = lastDate === today;
          const cost = isCar ? null : costs.get(r.item.id);
          const name = isCar ? r.car.label : r.item.name;
          const every = isCar ? shortEvery(r.car.every, 'm') : shortEvery(r.item.every, r.item.unit);
          const onPress = () => {
            haptic.tap();
            if (r.kind === 'car') router.push({ pathname: '/vehicles', params: { id: r.car.vehicleId } } as any);
            else open({ editing: r.item });
          };
          const onDone = () => {
            if (doneToday) return;
            if (r.kind === 'home') { done(r.item, today); return; }
            const carV = vehicles.find((x) => x.id === r.car.vehicleId);
            // OC i przegląd potrzebują daty i kosztu — otwieramy „Nowa polisa / Nowy przegląd” zamiast zapisu w ciemno
            if (carV && !r.car.part && (r.car.kind === 'oc' || r.car.kind === 'przeglad')) { haptic.tap(); setDeadline({ vehicle: carV, kind: r.car.kind }); return; }
            haptic.success();
            {
              // Odnowienie jak w Pojazdach (2026-11-29): OC = nowa polisa od dnia po końcu starej, przegląd na
              // ten sam okres, olej z przebiegiem z licznika (utils/vehicleDeadlines.ts renewMaintenance).
              const v = useVehiclesStore.getState().vehicles.find((x) => x.id === r.car.vehicleId);
              const prev = v?.maintenance.find((m) => m.id === r.car.entryId);
              // część (filtr kabinowy itd.): nowy wpis z tą częścią, nie odnowienie całego wpisu oleju
              const added = v && r.car.part ? addMaintenance(v.id, { label: `Wymiana: ${r.car.part}`, date: today, parts: [r.car.part], ...(odometerOf(v) != null ? { odometerKm: odometerOf(v) as number } : {}) })
                : v && prev ? addMaintenance(v.id, renewMaintenance(prev, today, odometerOf(v))) : null;
              if (v && added) offerUndo(`Wymienione: ${r.car.label}`, () => useVehiclesStore.getState().deleteMaintenance(v.id, added.id));
            }
          };
          return (
            <TouchableOpacity key={r.key} ref={i ? undefined : spot('rep-row')} style={s.row} onPress={() => { haptic.tap(); onPress?.(); }} activeOpacity={0.8}>
              <View style={s.rowTop}>
                <View style={s.icon}>
                  {r.kind === 'car'
                    ? <Car size={16} color={r.car.vehicleColor || colors.text.secondary} />
                    : <ReplaceIcon name={presetByKey(r.item.preset)?.icon} size={16} color={colors.text.secondary} />}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.name} numberOfLines={2}>{name}</Text>
                  <Text style={[s.due, { color }]} numberOfLines={2}>{doneToday ? 'wymienione dziś' : due.label}</Text>
                </View>
                <TouchableOpacity
                  style={[s.check, doneToday && s.checkOn]}
                  onPress={onDone}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={`${tr(isDeadline ? 'Odnów' : 'Wymienione dziś')}: ${name}`}
                >
                  {!isDeadline && <Check size={14} color={doneToday ? colors.bg.primary : colors.text.primary} />}
                  <Text style={[s.checkTxt, doneToday && { color: colors.bg.primary }]}>{isDeadline ? 'Odnów' : 'Zrobione'}</Text>
                </TouchableOpacity>
              </View>
              <View style={s.track}>
                <View style={[s.fill, { width: `${Math.min(100, due.used * 100)}%`, backgroundColor: color }]} />
              </View>
              <Text style={s.sub} numberOfLines={2}>{[isCar ? r.car.vehicleName : '', `ostatnio ${shortDate(lastDate, today)}`, `co ${every}`, cost ? `~${zl(cost)}/rok` : ''].map((x) => tr(x)).filter(Boolean).join(' · ')}</Text>
            </TouchableOpacity>
          );
        })}

        {missingPresets.length > 0 && (
          <>
            <TouchableOpacity style={s.presetsHead} onPress={() => { haptic.tap(); setPresetsOpen(!presetsShown); }} activeOpacity={0.7}>
              <Text style={s.section}>Szablony ({missingPresets.length})</Text>
              {presetsShown ? <ChevronUp size={14} color={colors.text.muted} /> : <ChevronDown size={14} color={colors.text.muted} />}
            </TouchableOpacity>
            {presetsShown && <View style={s.quick}>
              {missingPresets.map((p) => (
                <TouchableOpacity key={p.key} style={s.quickItem} onPress={() => open({ preset: p.key })} activeOpacity={0.8}>
                  <ReplaceIcon name={p.icon} size={15} color={colors.text.secondary} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.quickLabel} numberOfLines={2}>{p.name}</Text>
                    <Text style={s.quickEvery} numberOfLines={1}>{`co ${shortEvery(p.every, p.unit)}`}</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>}
          </>
        )}
        <View style={{ height: 40 }} />
      </ScrollView>
      {/* Dodawanie pod kciukiem, jak akcje w Pojazdach (2026-12-29); wcześniej „+” w rogu u góry. */}
      {rows.length > 0 && (
        <View style={[s.footer, { paddingBottom: Math.max(insets.bottom, spacing[3]) }]}>
          <TouchableOpacity ref={spot('rep-add')} style={s.add} onPress={() => open({})} activeOpacity={0.8} accessibilityRole="button">
            <Plus size={16} color={colors.bg.primary} />
            <Text style={s.addTxt}>Dodaj wymianę</Text>
          </TouchableOpacity>
        </View>
      )}
      <DeadlineSheet vehicle={deadline?.vehicle ?? null} kind={deadline?.kind ?? null} startNew onClose={() => setDeadline(null)} />

      <LazyMount visible={!!sheet}>
        <ReplaceSheet visible={!!sheet} onClose={() => setSheet(null)} editing={sheet?.editing} presetKey={sheet?.preset} />
      </LazyMount>
    </SafeAreaView>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.bg.primary },
  scroll: { padding: spacing[4], paddingTop: spacing[2], gap: spacing[2] },

  stats: { flexDirection: 'row', gap: spacing[2] },
  stat: { flex: 1, backgroundColor: c.bg.card, borderRadius: radius.lg, paddingVertical: spacing[3], paddingHorizontal: spacing[3] },
  statNum: { fontSize: 20, fontFamily: 'Inter_900Black', color: c.text.primary, letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  statUnit: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted },
  statKey: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.4, marginTop: 1 },

  buy: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], backgroundColor: c.bg.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.accent.blue + '44', padding: spacing[3] },
  buyTitle: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  buySub: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: 1 },
  buyYes: { paddingHorizontal: spacing[3], paddingVertical: 7, borderRadius: radius.md, backgroundColor: c.text.bright },
  buyYesLabel: { fontSize: 12, fontFamily: 'Inter_900Black', color: c.bg.primary },

  row: { backgroundColor: c.bg.card, borderRadius: radius.lg, padding: spacing[3], gap: spacing[2] },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  icon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: c.ui.in },
  name: { flexShrink: 1, fontSize: 14, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  sub: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  due: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', marginTop: 1 },
  footer: { paddingHorizontal: spacing[4], paddingTop: spacing[2], backgroundColor: c.bg.primary },
  add: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 46, borderRadius: radius.md, backgroundColor: c.text.bright },
  addTxt: { fontSize: 14, fontFamily: 'Inter_800ExtraBold', color: c.bg.primary },
  check: { minHeight: 36, flexDirection: 'row', gap: 5, paddingHorizontal: spacing[3], borderRadius: 18, backgroundColor: c.ui.in, alignItems: 'center', justifyContent: 'center' },
  checkTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.primary },
  checkOn: { backgroundColor: c.accent.green },
  track: { height: 4, borderRadius: 2, backgroundColor: c.ui.in, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2 },

  section: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.6 },
  presetsHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing[3], paddingVertical: spacing[1] },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  quickItem: { flexBasis: '47%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing[3], paddingVertical: 10, borderRadius: radius.md, backgroundColor: c.bg.card },
  quickLabel: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  quickEvery: { fontSize: 11, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
}));

export { ErrorBoundary } from '@/components/ScreenError';
