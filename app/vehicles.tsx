import FitText from '@/ui/FitText';
import EmptyState from '@/components/design/EmptyState';
import { goBack } from '@/services/nav';
import { removeWithUndo } from '@/services/undo';
import { useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Banknote, Car as CarIcon, Plus, Fuel, Gauge, Wrench, Trash2, Star, Pencil, AlertCircle, Link2, X, ShieldCheck, ClipboardCheck, Droplet } from 'lucide-react-native';
import AttachExpenseSheet from '@/components/vehicles/AttachExpenseSheet';
import VehicleExpenseSheet from '@/components/vehicles/VehicleExpenseSheet';
import AddExpenseModal from '@/components/finances/AddExpenseModal';
import LazyMount from '@/components/design/LazyMount';
import type { Expense } from '@/types/finances';
import { offerUndo } from '@/services/undo';
import ScreenHeader, { HeaderButton } from '@/components/design/ScreenHeader';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import DraftInput, { flushDrafts } from '@/components/design/DraftInput';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import FuelSheet, { type FuelPrefill } from '@/components/vehicles/FuelSheet';
import DeadlineSheet from '@/components/vehicles/DeadlineSheet';
import WorkSheet from '@/components/vehicles/WorkSheet';
import VehicleInfoSheet from '@/components/vehicles/VehicleInfoSheet';
import { DatePill, InputPill } from '@/components/vehicles/Pills';
import { serviceBook, filterBook, bookGap, type BookFilter } from '@/utils/serviceBook';
import { usePeopleStore } from '@/store/peopleStore';
import { payerLabel, isOthersMoney } from '@/utils/payer';
import { dashOf, vehicleLamps, careStats, urgentDeadline, type VehicleLamp } from '@/utils/vehicleDeadlines';
import { vehicleDeadlines, deadlineText, maintKindOf, MAINT_KIND_SHORT, partStatuses, partText, type VehicleDeadline, type DeadlineTone } from '@/utils/vehicleDeadlines';
import PartSheet from '@/components/vehicles/PartSheet';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { useExpensesStore } from '@/store/expensesStore';
import {
  vehicleMatchReason, detachPatch,
  mainCarId, summarizeVehicle, vehicleYearSummary, vehicleStats, unlinkedFuelExpenses, COST_MIN_KM,
} from '@/utils/vehicleMatch';
import { FUEL_TYPE_LABEL, VEHICLE_KIND_LABEL, vehicleHasFuel, vehicleUsesFuel, vehicleHasOdometer, maintKindsFor, DEFAULT_CAR_PAINT, bodyOf, type VehicleKind, type FuelType, type Vehicle, type MaintKind, type VehicleMaintenance, type FuelLog } from '@/types/vehicles';
import CarSpin from '@/components/vehicles/CarSpin';
import { LampGlyph, LAMP_COLOR, WorkDueSheet, LampListSheet } from '@/components/vehicles/LampSheets';
import CarLookEditor from '@/components/vehicles/CarLookEditor';
import AmountCol from '@/components/finances/AmountCol';
import NumPadSheet from '@/components/design/NumPadSheet';
import { dashAt, lastDash, odometerJump, odometerProblem } from '@/utils/padEntry';
import { lastSwap, toDash, toTotal } from '@/utils/odoSwap';
import OdoSwapSheet from '@/components/vehicles/OdoSwapSheet';
import SoldSheet from '@/components/vehicles/SoldSheet';
import { haptic } from '@/utils/haptics';
import { todayISO } from '@/utils/date';
import { zl, money } from '@/utils/money';

// Ekran "Pojazdy" (2026-11-09 port z sapp; przebudowa 2026-11-12 wg CLAUDE.md
// zasady 10 "ekran = dane, nie konfiguracja" — user: "zobacz ile miejsca zajmuje
// sam wybór koloru... a mało danych, np. z przebiegu ile km robię przy jakim
// spalaniu względem wydatków"). Układ:
//   1. Karta główna: nazwa + rodzaj/paliwo, siatka liczb (przebieg, km/mies.,
//      spalanie, zł/l, koszt 100 km, ten miesiąc + 12 mies.).
//   2. "Do uzupełnienia" — tankowania złapane jako wydatek (np. z banku) bez
//      litrów/przebiegu → tap otwiera FuelSheet podpięty do tego wydatku.
//   3. Akcje: Zatankuj / Licznik / Serwis — każda otwiera sheet.
//   4. Oś czasu (serwis + tankowania po latach, odstępy km/dni, filtr — 2026-12-02), wydatki pojazdu, tankowania.
// Nazwa/kolor/rodzaj/tag/paliwo/główny/usuń → sheet "Edytuj" (ołówek).
// 2026-11-29 (user: "dodać do kiedy jest przegląd, OC z przypomnieniami, wymiany oleju; jak ten kafel na
// środku — auto, a dookoła najważniejsze info"): samochód ma w karcie głównej obracane auto z 4 liczbami
// w rogach, pod spodem karta Terminy (przegląd / OC / olej — components/vehicles/DeadlineSheet.tsx,
// logika utils/vehicleDeadlines.ts, przypomnienia przez Wymiany: utils/replacements.ts carMaintItems).

const KIND_OPTIONS: VehicleKind[] = ['car', 'motorcycle', 'scooter', 'bike', 'other'];
const FUEL_OPTIONS: FuelType[] = ['benzyna', 'diesel', 'lpg', 'elektryczny'];
const SWATCHES = [colors.accent.blue, colors.accent.orange, colors.accent.green, colors.accent.red, colors.accent.purple, colors.text.bright];
const SWATCH_NAMES = ['niebieski', 'pomarańczowy', 'zielony', 'czerwony', 'fioletowy', 'neutralny'];

function slugify(name: string): string {
  return name.toLowerCase()
    .replace(/ą/g, 'a').replace(/ć/g, 'c').replace(/ę/g, 'e').replace(/ł/g, 'l')
    .replace(/ń/g, 'n').replace(/ó/g, 'o').replace(/ś/g, 's').replace(/ż/g, 'z').replace(/ź/g, 'z')
    .replace(/[^a-z0-9]+/g, '').slice(0, 20);
}
const pl = (n: number, d = 0) => n.toLocaleString('pl-PL', { minimumFractionDigits: d, maximumFractionDigits: d });
const ddmm = (iso: string) => { const [, m, d] = iso.slice(0, 10).split('-'); return `${d}.${m}`; };

export default function VehiclesScreen() {
  const s = makeS();
  const insets = useSafeAreaInsets();
  const vehicles = useVehiclesStore((st) => st.vehicles);
  const addVehicle = useVehiclesStore((st) => st.addVehicle);
  const updateVehicle = useVehiclesStore((st) => st.updateVehicle);
  const deleteVehicle = useVehiclesStore((st) => st.deleteVehicle);
  const setMainCar = useVehiclesStore((st) => st.setMainCar);
  const updateExpense = useExpensesStore((st) => st.updateExpense);
  const addOdometerReading = useVehiclesStore((st) => st.addOdometerReading);
  const expenses = useExpensesStore((st) => st.expenses);

  // ?id= — wejście z Wymian (stuknięcie w serwis konkretnego pojazdu).
  const { id: paramId } = useLocalSearchParams<{ id?: string }>();
  const mainId = useMemo(() => mainCarId(vehicles), [vehicles]);
  // Kolejność (2026-11-29, user: "auto pierwsze domyślnie, inne pojazdy dalej"): główne auto, inne samochody,
  // potem reszta — i to auto jest otwarte na starcie.
  const ordered = useMemo(() => {
    const rank = (v: Vehicle) => (v.soldOn ? 3 : v.id === mainId ? 0 : v.kind === 'car' ? 1 : 2);
    return [...vehicles].sort((a, b) => rank(a) - rank(b));
  }, [vehicles, mainId]);
  const [viewingId, setViewingId] = useState<string | null>((paramId && vehicles.some((v) => v.id === paramId) ? paramId : null) ?? ordered[0]?.id ?? null);
  const viewing = vehicles.find((v) => v.id === viewingId) ?? null;

  const [editOpen, setEditOpen] = useState(false);
  const [fuelFor, setFuelFor] = useState<{ vehicle: Vehicle; prefill?: FuelPrefill; entry?: FuelLog } | null>(null);
  const [odoOpen, setOdoOpen] = useState(false);
  const [swapOpen, setSwapOpen] = useState<'new' | 'edit' | null>(null); // wymiana licznika (2026-12-28)
  const [soldOpen, setSoldOpen] = useState(false);
  const [maintOpen, setMaintOpen] = useState(false);               // "Praca przy aucie" (WorkSheet)
  const [workEdit, setWorkEdit] = useState<VehicleMaintenance | null>(null);
  const [bookFilter, setBookFilter] = useState<BookFilter>('all'); // oś czasu: wszystko / serwis / paliwo (2026-12-02)
  const [bookAll, setBookAll] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [partFor, setPartFor] = useState<{ name: string | null } | null>(null); // okno części (null name = nowa)                // "Skąd te liczby" (stuknięcie liczby w karcie)
  const [attachOpen, setAttachOpen] = useState(false);
  const [allExp, setAllExp] = useState(false);
  const [expSheet, setExpSheet] = useState<Expense | null>(null);   // stuknięta płatność pojazdu
  const [deadlineFor, setDeadlineFor] = useState<{ kind: MaintKind; entry?: VehicleMaintenance; startNew?: boolean } | null>(null);
  const [editExp, setEditExp] = useState<Expense | null>(null);     // pełna edycja wydatku

  // Nowy pojazd (2026-12-20, audyt UX): fokus na nazwie z zaznaczonym „Nowy pojazd” — pisanie od razu zastępuje.
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const nameRef = useRef<TextInput>(null);
  const handleAddVehicle = () => {
    haptic.tap();
    const v = addVehicle({ name: 'Nowy pojazd', kind: 'car', tag: '', color: SWATCHES[0] });
    setViewingId(v.id);
    setJustAdded(v.id);
    setEditOpen(true); // nowy pojazd = od razu konfiguracja (jedyny moment, kiedy jest potrzebna)
  };

  // Pusty „Nowy pojazd” (stuknięte + i zamknięte) znika sam, jak szkic pracy (2026-12-26, przegląd UX).
  const closeEdit = () => {
    flushDrafts();
    setEditOpen(false);
    const v = justAdded ? useVehiclesStore.getState().vehicles.find((x) => x.id === justAdded) : null;
    if (v && v.name.trim() === 'Nowy pojazd' && !v.tag && !v.ownedSince && !v.ownedKm && !v.fuelTypes?.length && !v.fuelLog.length && !v.maintenance.length && !v.odometerLog.length) {
      useVehiclesStore.getState().deleteVehicle(v.id);
      setViewingId(vehicles.find((x) => x.id !== v.id)?.id ?? null);
    }
    setJustAdded(null);
  };

  const summary = useMemo(() => (viewing ? summarizeVehicle(viewing, expenses, mainId) : null), [viewing, expenses, mainId]);
  const year = useMemo(() => (viewing ? vehicleYearSummary(viewing, expenses, mainId) : null), [viewing, expenses, mainId]);
  const stats = useMemo(() => (viewing ? vehicleStats(viewing, expenses, mainId) : null), [viewing, expenses, mainId]);
  const toFill = useMemo(() => (viewing && vehicleUsesFuel(viewing) ? unlinkedFuelExpenses(viewing, expenses, mainId) : []), [viewing, expenses, mainId]);
  // Rodzaj (2026-12-13, user: „jak ktoś ma tylko rower, nie pokazywać przebiegu… ile na części, kiedy łańcuch”):
  // tankowanie bez hulajnogi, licznik bez roweru/innego; rower dostaje kafelki łańcuch + części.
  const hasFuel = viewing ? vehicleUsesFuel(viewing) : false;
  const showMileage = viewing ? vehicleHasOdometer(viewing) : true;
  const care = useMemo(() => (viewing && !showMileage ? careStats(viewing, new Date(), (id) => expenses.find((e) => e.id === id)?.payer) : null), [viewing, showMileage, expenses]);

  // Kafelki liczb — puste "—" z podpowiedzią, czego brakuje, zamiast znikać.
  const tiles = useMemo(() => {
    if (!viewing || !stats || !summary) return [];
    const t: { k: string; v: string; u: string; sub?: string }[] = [];
    if (showMileage) {
      t.push({ k: 'odo', v: stats.odometer != null ? pl(dashOf(viewing) ?? 0) : '—', u: 'km przebiegu', sub: stats.kmThisMonth != null ? `+${pl(stats.kmThisMonth)} km w tym mies.` : undefined });
      t.push({ k: 'kmm', v: stats.kmPerMonth != null ? pl(stats.kmPerMonth) : '—', u: 'km / miesiąc', sub: stats.kmPerMonth == null ? 'potrzeba 2 odczytów' : 'średnio' });
    }
    if (hasFuel) {
      t.push({ k: 'cons', v: stats.consumption != null ? pl(stats.consumption, 1) : '—', u: 'l / 100 km', sub: stats.consumption != null && stats.mainFuel ? FUEL_TYPE_LABEL[stats.mainFuel as FuelType] : 'potrzeba 2 do pełna' });
      t.push({ k: 'ppl', v: stats.avgPricePerLiter != null ? money(stats.avgPricePerLiter) : '—', u: 'zł / litr', sub: stats.lastFillDaysAgo != null ? `tankowano ${stats.lastFillDaysAgo === 0 ? 'dziś' : `${stats.lastFillDaysAgo} dni temu`}` : undefined });
    }
    if (showMileage) {
      t.push({ k: 'c100', v: stats.costPer100km != null ? money(stats.costPer100km) : '—', u: 'zł / 100 km', sub: stats.cost ? `wszystko · ${pl(stats.cost.kmDelta)} km` : `wszystko · potrzeba ${pl(COST_MIN_KM)} km` });
    }
    if (care) {
      t.push({ k: 'chain', v: care.chainDays != null ? pl(care.chainDays) : '—', u: care.chainDays === 1 ? 'dzień od łańcucha' : 'dni od łańcucha', sub: care.chainLast ? `${care.chainLast.label.toLowerCase()} · ${ddmm(care.chainLast.date)}` : 'wpisz w Serwis' });
      t.push({ k: 'parts', v: money(care.yearCost), u: `zł na części ${new Date().getFullYear()}`, sub: care.count ? `${care.count} ${care.count === 1 ? 'wpis' : care.count < 5 ? 'wpisy' : 'wpisów'} · razem ${zl(care.totalCost)}` : 'serwis, części, akcesoria' });
    }
    t.push({ k: 'month', v: money(summary.thisMonth), u: 'zł w tym mies.', sub: year && year.total > 0 ? `12 mies.: ${zl(year.total)}${year.deltaPct != null ? ` (${year.deltaPct > 0 ? '+' : ''}${year.deltaPct}%)` : ''}` : undefined });
    return t;
  }, [viewing, stats, summary, year, showMileage, hasFuel, care]);

  // Terminy: przegląd, OC, olej — tylko te, które pasują do rodzaju (maintKindsFor; rower/hulajnoga żadnych).
  const deadlines = useMemo(() => (viewing ? vehicleDeadlines(viewing) : []), [viewing]);
  const dash = useMemo(() => (viewing ? dashOf(viewing) : null), [viewing]); // to, co widać w aucie
  const isCar = viewing?.kind === 'car';
  // Kontrolki przy aucie (2026-12-13): wszystko, co wymaga uwagi — terminy, prace z interwałem, części.
  const lamps = useMemo(() => (viewing ? vehicleLamps(viewing) : []), [viewing]);
  const viewUrgent = useMemo(() => (viewing ? urgentDeadline(viewing)?.tone === 'late' : false), [viewing]);
  const [lampList, setLampList] = useState(false);
  const [workLamp, setWorkLamp] = useState<VehicleLamp | null>(null);
  const openLamp = (l: VehicleLamp) => {
    haptic.tap();
    setLampList(false);
    if (l.target.type === 'deadline') setDeadlineFor({ kind: l.target.kind });
    else if (l.target.type === 'part') setPartFor({ name: l.target.name });
    else setWorkLamp(l);
  };
  const parts = useMemo(() => (viewing ? partStatuses(viewing) : []), [viewing]);
  // Rogi auta: przebieg, spalanie, ten miesiąc, paliwo na 100 km; reszta liczb w linijce pod autem.
  const corners = useMemo(() => {
    if (!isCar || !stats || !summary) return null;
    return {
      tl: { v: stats.odometer != null ? pl(stats.odometer) : '—', u: 'km', l: stats.kmThisMonth != null ? `przebieg · +${pl(stats.kmThisMonth)} w mies.` : 'przebieg' },
      tr: { v: stats.consumption != null ? pl(stats.consumption, 1) : '—', u: 'l/100', l: stats.consumption != null ? `spalanie${stats.mainFuel ? ` · ${FUEL_TYPE_LABEL[stats.mainFuel as FuelType]}` : ''}` : 'spalanie' },
      // 2026-12-03: róg = PALIWO na 100 km (spalanie × cena litra) — to, o co się pyta przy
      // "ile mnie kosztuje 100 km". Wszystkie koszty (z naprawami) są w kafelku niżej.
      bl: { v: stats.fuelPer100km != null ? money(stats.fuelPer100km) : '—', u: 'zł', l: stats.fuelPer100km != null ? 'paliwo na 100 km' : 'paliwo / 100 km · 2 tankowania' },
      br: { v: money(summary.thisMonth), u: 'zł', l: year && year.total > 0 ? `ten mies. · rok ${zl(year.total)}` : 'w tym miesiącu' },
    };
  }, [isCar, stats, summary, year]);
  const heroLine = useMemo(() => {
    if (!stats) return '';
    return [
      stats.avgPricePerLiter != null ? `${money(stats.avgPricePerLiter)} zł/l` : null,
      stats.kmPerMonth != null ? `${pl(stats.kmPerMonth)} km/mies.` : null,
      stats.lastFillDaysAgo != null ? `tankowano ${stats.lastFillDaysAgo === 0 ? 'dziś' : stats.lastFillDaysAgo === 1 ? 'wczoraj' : `${stats.lastFillDaysAgo} dni temu`}` : null,
    ].filter(Boolean).join(' · ');
  }, [stats]);

  const lampRow = (
    <View style={s.lamps}>
      {(lamps.length > 4 ? lamps.slice(0, 3) : lamps).map((l) => {
        const col = l.tone === 'missing' ? null : LAMP_COLOR[l.tone];
        return (
          <TouchableOpacity key={l.key} style={[s.lamp, col ? { backgroundColor: col, borderColor: col } : null]} hitSlop={6}
            onPress={() => openLamp(l)} accessibilityLabel={`${l.label}: ${l.text}`}>
            <LampGlyph lamp={l} size={13} color={col ? '#FFFFFF' : colors.text.muted} />
          </TouchableOpacity>
        );
      })}
      {lamps.length > 4 && (
        <TouchableOpacity style={s.lamp} hitSlop={6} onPress={() => { haptic.tap(); setLampList(true); }} accessibilityLabel={`Wszystkie kontrolki: ${lamps.length}`}>
          <Text style={s.lampMore}>+{lamps.length - 3}</Text>
        </TouchableOpacity>
      )}
    </View>
  );

  const openFuel = (prefill?: FuelPrefill) => { if (!viewing) return; haptic.tap(); setFuelFor({ vehicle: viewing, prefill }); };

  const openFill = (id: string) => { const entry = viewing?.fuelLog.find((f) => f.id === id); if (!viewing || !entry) return; haptic.tap(); setFuelFor({ vehicle: viewing, entry }); };

  // ── Licznik ──
  const submitOdo = (dash: number) => {
    if (!viewing || !(dash > 0)) return;
    const km = toTotal(viewing, todayISO(), dash);
    haptic.success();
    const id = viewing.id;
    addOdometerReading(id, { date: todayISO(), km });
    setOdoOpen(false);
    const added = useVehiclesStore.getState().vehicles.find((x) => x.id === id)?.odometerLog[0];
    if (added) offerUndo(`Licznik: ${pl(dash)} km`, () => useVehiclesStore.getState().deleteOdometerReading(id, added.id));
  };

  // ── Książka serwisowa (2026-11-29) ──
  const people = usePeopleStore((st) => st.people);
  const book = useMemo(() => {
    if (!viewing) return [];
    const byId = new Map(expenses.map((e) => [e.id, e.payer]));
    return filterBook(serviceBook(viewing, { withFuel: bookFilter !== 'service', payerOf: (id) => byId.get(id) }), bookFilter);
  }, [viewing, bookFilter, expenses]);
  // spalanie przy tankowaniu na osi czasu
  const consById = useMemo(() => new Map((stats?.fills ?? []).filter((f) => f.consumption != null).map((f) => [f.id, f.consumption as number])), [stats]);
  const bookFlat = useMemo(() => book.flatMap((y) => y.items), [book]);
  const bookCount = bookFlat.length;
  const openEntry = (m: VehicleMaintenance) => {
    haptic.tap();
    const k = maintKindOf(m);
    if (k && viewing && maintKindsFor(viewing).includes(k)) setDeadlineFor({ kind: k, entry: m });
    else { setWorkEdit(m); setMaintOpen(true); }
  };

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <ScreenHeader title="Pojazdy" onBack={goBack}>
        {viewing && (
          <HeaderButton onPress={() => { haptic.tap(); setEditOpen(true); }} label="Edytuj pojazd">
            <Pencil size={18} color={colors.text.primary} />
          </HeaderButton>
        )}
        <HeaderButton onPress={handleAddVehicle} label="Dodaj pojazd">
          <Plus size={20} color={colors.text.primary} />
        </HeaderButton>
      </ScreenHeader>

      {vehicles.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chipRow} style={s.chipScroll}>
          {ordered.map((v) => (
            <TouchableOpacity
              key={v.id}
              style={[s.vehChip, v.id === viewingId && s.vehChipOn]}
              onPress={() => { haptic.tap(); setViewingId(v.id); }}
              activeOpacity={0.8}
            >
              <View style={[s.vehDot, { backgroundColor: v.color }]} />
              <Text style={[s.vehChipLabel, v.id === viewingId && s.vehChipLabelOn]} numberOfLines={1}>{v.soldOn ? `${v.name} · sprzedany` : v.name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      {!viewing ? (
        <EmptyState icon={CarIcon} title="Brak pojazdów" text="Dodaj auto albo motocykl — appka policzy spalanie, koszty i przypomni o OC, przeglądzie i oleju."
          action={{ label: 'Dodaj pojazd', onPress: handleAddVehicle }} />
      ) : (
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {/* 1. Karta główna (2026-12-13, szkic usera): spalanie i koszt na 100 km, licznik w kratkach, kontrolki
              terminów przy aucie, ten miesiąc i cena litra. Nazwa jest w chipach nad kartą, edycja w nagłówku. */}
          <View style={[s.card, s.clip, corners && s.heroCard]}>
            {corners && stats && summary ? (
              <>
                <View style={s.hTop}>
                  <TouchableOpacity style={s.hCol} activeOpacity={0.6} onPress={() => { haptic.tap(); setInfoOpen(true); }} accessibilityLabel="Spalanie i koszt na 100 km — skąd te liczby">
                    <Text style={[s.hBig, stats.consumption == null && s.hNone]} numberOfLines={1}>
                      {stats.consumption != null ? pl(stats.consumption, 1) : '—'}<Text style={s.hUnit}> {stats.consumption != null && stats.consumption < 5 && stats.consumption >= 2 ? 'litry' : 'litra'}</Text>
                    </Text>
                    <Text style={[s.hBig, stats.fuelPer100km == null && s.hNone]} numberOfLines={1}>
                      {stats.fuelPer100km != null ? money(stats.fuelPer100km) : '—'}<Text style={s.hUnit}> zł</Text>
                    </Text>
                    <Text style={s.hLab} numberOfLines={1}>{stats.consumption != null ? <>na <Text style={s.hLabB}>100</Text> km</> : 'po 2 tankowaniach'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={s.hRight} activeOpacity={0.7} onPress={() => { haptic.tap(); if (viewing.soldOn) setInfoOpen(true); else setOdoOpen(true); }} accessibilityLabel={`Licznik: ${stats.odometer != null ? pl(stats.odometer) : 'brak'} km — stuknij, żeby wpisać`}>
                    <OdoDigits km={dash} />
                    {!!viewing.odoSwaps?.length && stats.odometer != null && <Text style={[s.hLab, s.tRight]} numberOfLines={1}>razem <Text style={s.hLabB}>{pl(stats.odometer)}</Text> km</Text>}
                    <Text style={[s.hLab, s.tRight]} numberOfLines={1}>
                      {MONTH_NOM[new Date().getMonth()]} · <Text style={s.hLabB}>{stats.kmThisMonth != null ? pl(stats.kmThisMonth) : '—'}</Text> km
                    </Text>
                  </TouchableOpacity>
                </View>
                <View style={s.hStage}>
                  <View style={s.hCar}>
                    <CarSpin paint={viewing.paint ?? DEFAULT_CAR_PAINT} gloss={viewing.gloss ?? 0} look={{ ...viewing, body: bodyOf(viewing) ?? undefined, urgent: viewUrgent }} />
                  </View>
                  {/* Kontrolki (2026-12-13): świeci to, co wymaga uwagi (czerwony po terminie, pomarańczowy niedługo,
                      szary = brak wpisu przeglądu/OC/oleju). Stuknięcie = panel z tym, co zrobić. Max 4, reszta pod „+N”. */}
                  {lampRow}
                </View>
                <View style={s.hBottom}>
                  <TouchableOpacity style={s.hCol} activeOpacity={0.6} onPress={() => { haptic.tap(); setInfoOpen(true); }} accessibilityLabel="Wydatki w tym miesiącu — skąd te liczby">
                    <FitText style={s.hBig} minimumFontScale={0.6}>{money(summary.thisMonth)}<Text style={s.hUnit}> zł</Text></FitText>
                    <Text style={s.hLab} numberOfLines={2}>w {MONTH_LOC[new Date().getMonth()]} <Text style={s.hLabB}>{new Date().getFullYear()}</Text>{year && year.total > 0 ? <>{'\n'}{`${zl(year.total)} w rok`}</> : null}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[s.hCol, s.hRight]} activeOpacity={0.6} onPress={() => { haptic.tap(); setInfoOpen(true); }} accessibilityLabel="Cena litra — skąd te liczby">
                    <Text style={[s.hBig, s.tRight, stats.avgPricePerLiter == null && s.hNone]} numberOfLines={1}>{stats.avgPricePerLiter != null ? money(stats.avgPricePerLiter) : '—'}<Text style={s.hUnit}> zł</Text></Text>
                    <Text style={[s.hLab, s.tRight]} numberOfLines={2}>
                      za litr{stats.lastFillDaysAgo != null ? <>{'\n'}tankowane <Text style={s.hLabB}>{stats.lastFillDaysAgo === 0 ? 'dziś' : stats.lastFillDaysAgo === 1 ? 'wczoraj' : `${stats.lastFillDaysAgo} dni temu`}</Text></> : ''}
                    </Text>
                  </TouchableOpacity>
                </View>
              </>
            ) : (
            <>
            {/* Jednoślady (2026-12-13): model 3D nad liczbami, jak auto (bez liczb w rogach — inne statystyki). */}
            {bodyOf(viewing) ? (
              <View style={s.bikeStage}>
                <CarSpin paint={viewing.paint ?? DEFAULT_CAR_PAINT} gloss={viewing.gloss ?? 0} look={{ ...viewing, body: bodyOf(viewing) ?? undefined, urgent: viewUrgent }} />
                {lamps.length > 0 && lampRow}
              </View>
            ) : lamps.length > 0 ? <View style={{ height: 30 * Math.min(lamps.length, 4) + 8 }}>{lampRow}</View> : null}
            <View style={s.grid}>
              {tiles.map((t) => (
                <TouchableOpacity key={t.k} style={s.gridCell} activeOpacity={0.6} onPress={() => { haptic.tap(); setInfoOpen(true); }}>
                  <FitText style={[s.gridNum, t.v === '—' && { color: colors.text.muted }]} numberOfLines={1} minimumFontScale={0.7}>{t.v}</FitText>
                  <Text style={s.gridUnit} numberOfLines={1}>{t.u}</Text>
                  {t.sub ? <Text style={s.gridSub} numberOfLines={1}>{t.sub}</Text> : null}
                </TouchableOpacity>
              ))}
            </View>
            </>
            )}
          </View>

          {/* Terminy: przegląd, OC, olej — stuknij, żeby wpisać/odnowić. */}
          {deadlines.length > 0 && !corners && (
            <View style={s.card}>
              <Text style={s.label}>Terminy</Text>
              <View style={s.dlRow}>
                {deadlines.map((d) => <DeadlineCell key={d.kind} d={d} offset={(stats?.odometer ?? 0) - (dash ?? 0)} onPress={() => { haptic.tap(); setDeadlineFor({ kind: d.kind }); }} />)}
              </View>
            </View>
          )}

          {/* 2. Do uzupełnienia */}
          {toFill.length > 0 && (
            <View style={[s.card, s.cardWarn]}>
              <View style={s.iconLabel}>
                <AlertCircle size={14} color={colors.accent.orange} />
                <Text style={[s.label, { color: colors.accent.orange }]}>Tankowania do uzupełnienia</Text>
              </View>
              {toFill.slice(0, 4).map((e) => (
                <TouchableOpacity
                  key={e.id}
                  style={s.logRow}
                  onPress={() => openFuel({ expenseId: e.id, amount: e.amount, date: e.date, label: `${e.storeName || e.note || 'Wydatek'} · ${zl(e.amount)} · ${ddmm(e.date)}` })}
                  activeOpacity={0.7}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={s.logMain} numberOfLines={1}>{e.storeName || e.note || 'Wydatek'} · {zl(e.amount)}</Text>
                    <Text style={s.logSub}>{ddmm(e.date)} · brak litrów i przebiegu</Text>
                  </View>
                  <Text style={s.fillLink}>Uzupełnij</Text>
                  <TouchableOpacity onPress={() => { haptic.tap(); updateExpense(e.id, { notFuel: true }); offerUndo(`Nie paliwo: ${e.storeName || e.note || zl(e.amount)}`, () => updateExpense(e.id, { notFuel: false })); }} hitSlop={8} style={s.notFuelBtn} accessibilityLabel="To nie paliwo">
                    <Text style={s.notFuelLabel}>nie paliwo</Text>
                  </TouchableOpacity>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* Książka serwisowa (2026-11-29, user: "wszystko co robię przy aucie — księga elektroniczna z kafelkami
              po kolei datami wymian i prac"): oś czasu po latach, suma serwisu w roku, stuknięcie = poprawka. */}
          <View style={s.card}>
            <View style={s.expHead}>
              <Text style={s.label}>Oś czasu</Text>
              <View style={s.bookActs}>
                <TouchableOpacity style={s.attachBtn} onPress={() => { haptic.tap(); setWorkEdit(null); setMaintOpen(true); }} accessibilityLabel="Dodaj serwis">
                  <Plus size={13} color={colors.text.primary} />
                  <Text style={s.attachLabel}>Dodaj serwis</Text>
                </TouchableOpacity>
              </View>
            </View>
            {viewing.fuelLog.length > 0 && (
              <View style={s.tlFilters}>
                {([['all', 'Wszystko'], ['service', 'Serwis'], ['fuel', 'Paliwo']] as const).map(([k, l]) => (
                  <TouchableOpacity key={k} style={[s.tlFilter, bookFilter === k && s.tlFilterOn]} onPress={() => { haptic.tap(); setBookFilter(k); setBookAll(false); }} accessibilityLabel={`Oś czasu: ${l}`}>
                    <Text style={[s.tlFilterTxt, bookFilter === k && s.tlFilterTxtOn]}>{l}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            {bookCount === 0 ? (
              <Text style={[s.logSub, { marginTop: spacing[2] }]}>{`Pusto. Wpisz przegląd, OC i olej ${corners ? '(kontrolki przy aucie)' : 'w Terminach'}, resztę przyciskiem „Dodaj serwis”. Tankowania pojawią się same.`}</Text>
            ) : (() => {
              let left = bookAll ? Infinity : 10;
              return book.map((y) => {
                if (left <= 0) return null;
                const items = y.items.slice(0, left);
                left -= items.length;
                return (
                  <View key={y.year}>
                    <View style={s.yearRow}>
                      <Text style={s.yearTxt}>{y.year}</Text>
                      <Text style={s.yearSum}>
                        {y.service > 0 ? `serwis ${zl(y.service)}` : ''}{y.service > 0 && y.fuel > 0 ? ' · ' : ''}{y.fuel > 0 ? `paliwo ${zl(y.fuel)}` : ''}
                      </Text>
                    </View>
                    {items.map((it, i) => {
                      const Icon = it.type === 'fuel' ? Fuel : it.type === 'swap' ? Gauge : it.type === 'sold' ? Banknote : it.kind ? DL_ICON[it.kind] : Wrench;
                      // następny (starszy) wpis — w tym roku albo pierwszy z kolejnego
                      const older = bookFlat[bookFlat.indexOf(it) + 1];
                      const gap = older ? bookGap(it, older) : null;
                      const cons = it.type === 'fuel' ? consById.get(it.id) : undefined;
                      const isLastShown = i === items.length - 1 && left <= 0;
                      return (
                        <View key={it.id}>
                          <TouchableOpacity style={s.tlRow} activeOpacity={0.7}
                            disabled={it.type === 'swap' && it.id !== lastSwap(viewing)?.id}
                            onPress={() => { if (it.type === 'swap') { haptic.tap(); setSwapOpen('edit'); } else if (it.type === 'sold') { haptic.tap(); setSoldOpen(true); } else if (it.entry) openEntry(it.entry); else openFill(it.id); }} accessibilityLabel={`${it.title} ${ddmm(it.date)}`}>
                            <View style={s.tlDate}>
                              <Text style={s.tlDay}>{it.date.slice(8, 10)}.{it.date.slice(5, 7)}</Text>
                            </View>
                            <View style={s.tlRail}>
                              <View style={[s.tlLine, i === 0 && { top: 14 }, !older && { bottom: '100%' }]} />
                              <View style={[s.tlNode, it.type === 'fuel' && s.tlNodeFuel, it.beforeOwned && { opacity: 0.5 }]}>
                                <Icon size={12} color={it.type === 'fuel' ? colors.text.muted : colors.text.primary} />
                              </View>
                            </View>
                            <View style={s.tlBody}>
                              <View style={s.bookTop}>
                                <Text style={[s.logMain, { flex: 1 }, it.type === 'fuel' && { color: colors.text.secondary }]} numberOfLines={1}>{it.title}</Text>
                                {it.cost ? <Text style={s.bookCost}>{zl(it.cost)}</Text> : null}
                              </View>
                              {it.type !== 'sold' && <Text style={s.logSub} numberOfLines={2}>
                                {[it.dashKm != null ? `${pl(it.dashKm)} km` : null, ...it.lines, cons != null ? `${pl(cons, 1)} l/100` : null].filter(Boolean).join(' · ')}
                              </Text>}
                              {it.beforeOwned && <Text style={s.bookBefore}>przed zakupem · poprzedni właściciel (poza sumami)</Text>}
                              {it.payer && it.payer !== 'me' && <Text style={s.bookPayer} numberOfLines={2}>zapłacił: {payerLabel(it.payer, people)}{isOthersMoney({ payer: it.payer }) ? ' (poza Twoimi wydatkami)' : ''}</Text>}
                            </View>
                          </TouchableOpacity>
                          {gap && gap.days > 0 && !isLastShown && (
                            <View style={s.tlGap}>
                              <View style={s.tlDate} />
                              <View style={s.tlRail}><View style={s.tlLine} /></View>
                              <Text style={s.tlGapTxt}>{gap.km != null && gap.km > 0 ? `${pl(gap.km)} km · ` : ''}{gap.days > 90 ? `${Math.round(gap.days / 30.44)} mies.` : `${gap.days} ${gap.days === 1 ? 'dzień' : 'dni'}`}</Text>
                            </View>
                          )}
                        </View>
                      );
                    })}
                  </View>
                );
              });
            })()}
            {bookCount > 10 && (
              <TouchableOpacity onPress={() => { haptic.tap(); setBookAll((v) => !v); }} style={{ paddingTop: spacing[2] }}>
                <Text style={s.moreLink}>{bookAll ? 'Pokaż mniej' : `Pokaż wszystko (${bookCount})`}</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Części (2026-11-29): przypomnienia dla części wymienianych przy okazji (filtr kabinowy, świece…). */}
          {(
            <View style={s.card}>
              <View style={s.expHead}>
                <Text style={s.label}>Części</Text>
                <TouchableOpacity style={s.attachBtn} onPress={() => { haptic.tap(); setPartFor({ name: null }); }} accessibilityLabel="Dodaj część">
                  <Plus size={13} color={colors.text.primary} />
                  <Text style={s.attachLabel}>Część</Text>
                </TouchableOpacity>
              </View>
              {parts.length === 0 ? (
                <Text style={[s.logSub, { marginTop: spacing[2] }]}>{hasFuel ? 'Części wymienione przy oleju albo pracy (filtry, świece, klocki) pojawią się tu — ustawisz, co ile przypominać.' : 'Części wymienione przy pracy (łańcuch, klocki, opony) pojawią się tu — ustawisz, co ile przypominać.'}</Text>
              ) : parts.map((p) => (
                <TouchableOpacity key={p.name} style={s.logRow} activeOpacity={0.7} onPress={() => { haptic.tap(); setPartFor({ name: p.name }); }} accessibilityLabel={`Część: ${p.name}`}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.logMain}>{p.name}</Text>
                    <Text style={s.logSub} numberOfLines={1}>
                      ostatnio {ddmm(p.last.date)}.{p.last.date.slice(2, 4)}
                      {p.interval ? ` · co ${[p.interval.km ? `${pl(p.interval.km)} km` : null, p.interval.months ? `${p.interval.months} mies.` : null].filter(Boolean).join(' / ')}` : ''}
                    </Text>
                  </View>
                  <Text style={[s.partDue, { color: p.interval ? toneColor(p.tone) : colors.text.muted }]}>{p.interval ? partText(p) : 'ustaw'}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* Wydatki pojazdu (2026-11-15, user: "zobaczyć co podlicza aktualnie / edycji
              tego") — co się liczy do kosztów i dlaczego; odepnij / podepnij ręcznie.
              Stuknięcie płatności (2026-11-17) → VehicleExpenseSheet: edycja, "nie do
              tego pojazdu", przeniesienie do kategorii (Transport, Prezenty…) lub auta. */}
          {summary && (
            <View style={s.card}>
              <View style={s.expHead}>
                <Text style={s.label}>Wydatki pojazdu · {summary.count}</Text>
                <TouchableOpacity onPress={() => { haptic.tap(); setAttachOpen(true); }} style={s.attachBtn} accessibilityLabel="Podepnij płatność">
                  <Link2 size={13} color={colors.text.primary} />
                  <Text style={s.attachLabel}>Podepnij płatność</Text>
                </TouchableOpacity>
              </View>
              {summary.expenses.length === 0 ? (
                <Text style={s.logSub}>Nic się jeszcze nie liczy. Podepnij płatność albo dodaj tag pojazdu do wydatku.</Text>
              ) : (allExp ? summary.expenses : summary.expenses.slice(0, 6)).map((e) => {
                const why = vehicleMatchReason(e, viewing, mainId);
                // Wydatek z tankowania / terminu (sam ustawia pojazd) — nie "podpięte ręcznie".
                const from = viewing.fuelLog.some((f) => f.expenseId === e.id) ? 'tankowanie'
                  : viewing.maintenance.some((m) => m.expenseId === e.id) ? 'serwis' : null;
                return (
                  <TouchableOpacity key={e.id} style={s.logRow} activeOpacity={0.7} onPress={() => { haptic.tap(); setExpSheet(e); }} accessibilityLabel={`Płatność: ${e.storeName || e.note || 'Wydatek'}`}>
                    <AmountCol small text={zl(summary.share[e.id] ?? e.amount)} />
                    <View style={{ flex: 1 }}>
                      <Text style={s.logMain} numberOfLines={1}>{e.storeName || e.note || 'Wydatek'}</Text>
                      <Text style={s.logSub}>{(summary.share[e.id] ?? e.amount) < e.amount - 0.005 ? `z ${zl(e.amount)} · ` : ''}{ddmm(e.date)}.{e.date.slice(2, 4)} · {from ?? (why === 'manual' ? 'podpięte ręcznie' : why === 'tag' ? `tag #${viewing.tag}` : why === 'parts' ? 'Części i motoryzacja' : 'paliwo (automatycznie)')}</Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => {
                        haptic.tap();
                        const before = { vehicleId: e.vehicleId ?? null, vehicleOff: e.vehicleOff ?? [] };
                        updateExpense(e.id, detachPatch(e, viewing.id));
                        offerUndo(`Odpięto: ${e.storeName || e.note || zl(e.amount)}`, () => updateExpense(e.id, before));
                      }}
                      hitSlop={8} style={s.detachBtn} accessibilityLabel="Odepnij od pojazdu">
                      <X size={14} color={colors.text.muted} />
                    </TouchableOpacity>
                  </TouchableOpacity>
                );
              })}
              {summary.expenses.length > 6 && (
                <TouchableOpacity onPress={() => { haptic.tap(); setAllExp((v) => !v); }} style={{ paddingTop: spacing[2] }}>
                  <Text style={s.moreLink}>{allExp ? 'Pokaż mniej' : `Pokaż wszystkie (${summary.expenses.length})`}</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          <View style={{ height: 16 }} />
        </ScrollView>
      )}

      {/* Akcje przypięte na dole (2026-12-13, szkic usera): zawsze pod kciukiem, niezależnie od przewinięcia. */}
      {viewing && !viewing.soldOn && (
        <View style={[s.footer, { paddingBottom: Math.max(insets.bottom, spacing[3]) }]}>
            <View style={s.actions}>
              {hasFuel && (
                <TouchableOpacity style={[s.actBtn, s.actPrimary]} onPress={() => openFuel()} activeOpacity={0.8}>
                  <Fuel size={15} color={colors.bg.primary} />
                  <Text style={[s.actLabel, { color: colors.bg.primary }]}>Zatankuj</Text>
                </TouchableOpacity>
              )}
              {showMileage && (
                <TouchableOpacity style={s.actBtn} onPress={() => { haptic.tap(); setOdoOpen(true); }} activeOpacity={0.8}>
                  <Gauge size={15} color={colors.text.secondary} />
                  <Text style={s.actLabel}>Licznik</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={s.actBtn} onPress={() => { haptic.tap(); setWorkEdit(null); setMaintOpen(true); }} activeOpacity={0.8}>
                <Wrench size={15} color={colors.text.secondary} />
                <Text style={s.actLabel}>Serwis</Text>
              </TouchableOpacity>
            </View>
        </View>
      )}

      {/* ── Sheety ── */}
      <LampListSheet lamps={lamps} open={lampList} onClose={() => setLampList(false)} onPick={openLamp} />
      <WorkDueSheet vehicle={viewing} lamp={workLamp} onClose={() => setWorkLamp(null)}
        onEdit={(m) => { setWorkLamp(null); setWorkEdit(m); setMaintOpen(true); }} />
      <AttachExpenseSheet vehicle={attachOpen ? viewing : null} mainId={mainId} onClose={() => setAttachOpen(false)} />
      {viewing && (
        <VehicleExpenseSheet expense={expSheet} vehicle={viewing} vehicles={vehicles} mainId={mainId}
          onClose={() => setExpSheet(null)}
          onEdit={(e) => { setExpSheet(null); setTimeout(() => setEditExp(e), 280); }} />
      )}
      <LazyMount visible={!!editExp}>
        <AddExpenseModal visible={!!editExp} onClose={() => setEditExp(null)} editingExpense={editExp} />
      </LazyMount>
      <FuelSheet vehicle={fuelFor?.vehicle ?? null} prefill={fuelFor?.prefill} entry={fuelFor?.entry} onClose={() => setFuelFor(null)} />
      <PartSheet vehicle={viewing} part={partFor?.name ?? null} open={!!partFor} onClose={() => setPartFor(null)} />
      <VehicleInfoSheet vehicle={viewing} stats={stats} summary={summary} open={infoOpen} onClose={() => setInfoOpen(false)} />
      <DeadlineSheet vehicle={deadlineFor ? viewing : null} kind={deadlineFor?.kind ?? null} editEntry={deadlineFor?.entry ?? null} startNew={deadlineFor?.startNew} onClose={() => setDeadlineFor(null)} />

      <NumPadSheet visible={odoOpen && !!viewing} onClose={() => setOdoOpen(false)} title="Odczyt licznika" label="Przebieg" unit="km" lastKm={viewing ? lastDash(viewing, todayISO()) : null}
        check={(typed) => {
          const last = viewing ? lastDash(viewing, todayISO()) : null, km = viewing && typed ? toTotal(viewing, todayISO(), typed) : null;
          const bad = viewing && km ? odometerProblem(viewing, todayISO(), km) : null;
          const jump = viewing && km && !bad ? odometerJump(viewing, todayISO(), km) : null;
          if (jump != null) return { text: `+${pl(jump)} km od ostatniego? sprawdź`, warn: true };
          return bad ? { text: `licznik się nie cofa: ${ddmm(bad.than.date)} było ${pl(dashAt(viewing!, bad.than))}`, block: true }
            : { text: last == null ? 'cała liczba z licznika' : typed && typed > last ? `+${pl(typed - last)} km od ostatniego` : `ostatnio ${pl(last)} · wystarczy końcówka` };
        }}
        onSave={submitOdo}>
        <TouchableOpacity style={s.swapLink} onPress={() => { haptic.tap(); setOdoOpen(false); setTimeout(() => setSwapOpen('new'), 280); }} accessibilityRole="button">
          <Text style={s.moreLink}>Licznik wymieniony na inny?</Text>
        </TouchableOpacity>
      </NumPadSheet>
      <OdoSwapSheet vehicle={viewing} open={!!swapOpen && !!viewing} edit={swapOpen === 'edit'} onClose={() => setSwapOpen(null)} />
      <SoldSheet vehicle={viewing} isMain={!!viewing && viewing.id === mainId} open={soldOpen && !!viewing} onClose={() => setSoldOpen(false)} />

      <WorkSheet vehicle={viewing} open={maintOpen} editEntry={workEdit} onClose={() => { setMaintOpen(false); setWorkEdit(null); }}
        onDeadline={(k) => setDeadlineFor({ kind: k, startNew: true })} />

      <AppBottomSheet visible={editOpen && !!viewing} onClose={closeEdit} initialFocusRef={justAdded && viewing?.id === justAdded ? nameRef : undefined}>
        {viewing && (
          <>
            <Text style={s.sheetTitle}>Edytuj pojazd</Text>
            <Text style={s.label}>Nazwa</Text>
            <DraftInput key={viewing.id} ref={nameRef} selectTextOnFocus={viewing.name === 'Nowy pojazd'} value={viewing.name} onCommit={(t) => updateVehicle(viewing.id, { name: t })} style={s.input} placeholder="Nazwa pojazdu" placeholderTextColor={colors.text.muted} />

            {/* Kolor znacznika (chipy, akcenty w listach) — osobno od lakieru auta niżej. */}
            <Text style={[s.label, s.spaced]}>Kolor znacznika</Text>
            <View style={s.swatchRow}>
              {SWATCHES.map((c, i) => (
                <TouchableOpacity key={c} style={[s.swatch, { backgroundColor: c }, viewing.color === c && s.swatchOn]} onPress={() => { haptic.tap(); updateVehicle(viewing.id, { color: c }); }} activeOpacity={0.8}
                  hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }} accessibilityLabel={`Kolor ${SWATCH_NAMES[i]}`} accessibilityState={{ selected: viewing.color === c }} />
              ))}
            </View>

            {/* Lakier auta na Dashboardzie (2026-11-29, user: "wybór koloru w Pojazdach z podglądem") */}
            {bodyOf(viewing) && (
              <>
                {/* Wygląd auta (2026-12-13): jeden uporządkowany blok — components/vehicles/CarLookEditor.tsx. */}
                <View style={s.sectionSep}><Text style={s.sectionSepTxt}>Wygląd</Text></View>
                <CarLookEditor v={viewing} onChange={(patch) => updateVehicle(viewing.id, patch)} />
              </>
            )}

            {/* Dane pojazdu (2026-12-13): oddzielone od wyglądu, żeby formularz nie był jedną długą listą chipów. */}
            {bodyOf(viewing) && <View style={s.sectionSep}><Text style={s.sectionSepTxt}>Dane pojazdu</Text></View>}
            {/* Od kiedy moje (2026-11-29): średnie i koszty od zakupu, historia sprzed — "przed zakupem" */}
            {showMileage && (
              <>
                <Text style={[s.label, s.spaced]}>Moje od</Text>
                <View style={s.ownRow}>
                  {viewing.ownedSince ? (
                    <DatePill label="Data zakupu" pre="od" value={viewing.ownedSince} onChange={(d) => updateVehicle(viewing.id, { ownedSince: d })} flex />
                  ) : (
                    <TouchableOpacity style={s.ownAdd} onPress={() => { haptic.tap(); updateVehicle(viewing.id, { ownedSince: todayISO() }); }} accessibilityLabel="Ustaw datę zakupu">
                      <Plus size={13} color={colors.text.secondary} />
                      <Text style={s.ownAddTxt}>data zakupu</Text>
                    </TouchableOpacity>
                  )}
                  <InputPill pre="przy" suf="km" value={viewing.ownedKm ? String(toDash(viewing, viewing.ownedSince ?? todayISO(), viewing.ownedKm)) : ''} numeric flex label="Przebieg przy zakupie" placeholder="przebieg"
                    onChange={(t) => { const n = Math.round(parseFloat(t.replace(/\s/g, '').replace(',', '.'))); updateVehicle(viewing.id, { ownedKm: n > 0 ? toTotal(viewing, viewing.ownedSince ?? todayISO(), n) : undefined, ...(n > 0 && !viewing.ownedSince ? { ownedSince: todayISO() } : {}) }); }} />
                </View>
                <Text style={s.hint}>Średnie km/mies. i koszty liczę od tej daty. Wpisy serwisu sprzed niej zostają w książce jako historia poprzedniego właściciela.</Text>
                {viewing.ownedSince && (
                  <TouchableOpacity onPress={() => { haptic.tap(); updateVehicle(viewing.id, { ownedSince: undefined, ownedKm: undefined }); }} style={{ marginTop: spacing[1] }}>
                    <Text style={s.moreLink}>Wyczyść datę zakupu</Text>
                  </TouchableOpacity>
                )}
              </>
            )}

            {/* Sprzedaż (2026-12-28) — components/vehicles/SoldSheet.tsx */}
            <Text style={[s.label, s.spaced]}>Sprzedaż</Text>
            <View style={s.ownRow}>
              <TouchableOpacity style={s.ownAdd} accessibilityLabel="Data sprzedaży" onPress={() => { haptic.tap(); closeEdit(); setTimeout(() => setSoldOpen(true), 280); }}>
                {!viewing.soldOn && <Plus size={13} color={colors.text.secondary} />}
                <Text style={s.ownAddTxt}>{viewing.soldOn ? `sprzedany ${ddmm(viewing.soldOn)}.${viewing.soldOn.slice(0, 4)}` : 'data sprzedaży'}</Text>
              </TouchableOpacity>
            </View>
            {viewing.soldOn && (
              <TouchableOpacity onPress={() => { haptic.tap(); updateVehicle(viewing.id, { soldOn: undefined, isMainCar: !!viewing.isMainCar && !mainId }); }} style={{ marginTop: spacing[1] }}>
                <Text style={s.moreLink}>Jednak nie sprzedany</Text>
              </TouchableOpacity>
            )}

            <Text style={[s.label, s.spaced]}>Rodzaj</Text>
            <View style={s.kindRow}>
              {KIND_OPTIONS.map((k) => (
                <TouchableOpacity
                  key={k}
                  style={[s.kindChip, viewing.kind === k && s.kindChipOn]}
                  onPress={() => { haptic.tap(); updateVehicle(viewing.id, { kind: k, ...(vehicleHasFuel(k) ? {} : { fuelTypes: undefined, isMainCar: false }) }); }}
                  activeOpacity={0.8}
                >
                  <Text style={[s.kindChipLabel, viewing.kind === k && s.kindChipLabelOn]}>{VEHICLE_KIND_LABEL[k]}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {hasFuel && (
              <>
                <Text style={[s.label, s.spaced]}>Co pije</Text>
                <View style={s.kindRow}>
                  {FUEL_OPTIONS.map((f) => {
                    const on = (viewing.fuelTypes ?? []).includes(f);
                    return (
                      <TouchableOpacity key={f} style={[s.kindChip, on && s.kindChipOn]} activeOpacity={0.8}
                        onPress={() => { haptic.tap();
                          const cur = new Set(viewing.fuelTypes ?? []);
                          if (cur.has(f)) cur.delete(f); else cur.add(f);
                          updateVehicle(viewing.id, { fuelTypes: [...cur] });
                        }}>
                        <Text style={[s.kindChipLabel, on && s.kindChipLabelOn]}>{FUEL_TYPE_LABEL[f]}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            )}

            <Text style={[s.label, s.spaced]}>Tag wydatków</Text>
            <DraftInput key={`${viewing.id}t`} value={viewing.tag} onCommit={(t) => updateVehicle(viewing.id, { tag: slugify(t) })} style={s.input}
              placeholder={slugify(viewing.name) || 'np. auto'} placeholderTextColor={colors.text.muted} autoCapitalize="none" />
            <Text style={s.hint}>Wydatki z tym tagiem liczą się do tego pojazdu.</Text>

            <View style={[s.rowBetween, s.spaced]}>
              {viewing.kind === 'car' && !viewing.soldOn ? (
                <TouchableOpacity style={[s.pillBtn, viewing.id === mainId && s.pillBtnOn]} onPress={() => { haptic.tap(); setMainCar(viewing.id); }} activeOpacity={0.8} disabled={viewing.id === mainId}>
                  <Star size={13} color={viewing.id === mainId ? colors.bg.primary : colors.text.secondary} />
                  <Text style={[s.pillLabel, viewing.id === mainId && s.pillLabelOn]}>{viewing.id === mainId ? 'Główny (łapie paliwo)' : 'Ustaw jako główny'}</Text>
                </TouchableOpacity>
              ) : <View />}
              <TouchableOpacity
                style={s.deleteBtn}
                onPress={() => {
                  haptic.medium();
                  const next = vehicles.find((v) => v.id !== viewing.id)?.id ?? null;
                  setEditOpen(false);
                  removeWithUndo(useVehiclesStore, 'vehicles', viewing, `Usunięto pojazd: ${viewing.name}`);
                  setViewingId(next);
                }}
                activeOpacity={0.8}
              >
                <Trash2 size={14} color={colors.accent.redTxt} />
                <Text style={s.deleteLabel}>Usuń pojazd</Text>
              </TouchableOpacity>
            </View>
          </>
        )}
      </AppBottomSheet>
    </SafeAreaView>
  );
}

const MONTH_NOM = ['Styczeń', 'Luty', 'Marzec', 'Kwiecień', 'Maj', 'Czerwiec', 'Lipiec', 'Sierpień', 'Wrzesień', 'Październik', 'Listopad', 'Grudzień'];
const MONTH_LOC = ['styczniu', 'lutym', 'marcu', 'kwietniu', 'maju', 'czerwcu', 'lipcu', 'sierpniu', 'wrześniu', 'październiku', 'listopadzie', 'grudniu'];

/** Licznik jak w aucie (2026-12-13): cyfry w kratkach, min. 6. Brak odczytu = puste kratki. */
function OdoDigits({ km }: { km: number | null }) {
  const s = makeS();
  const digits = km != null ? String(Math.round(km)).padStart(6, '0').split('') : Array(6).fill('');
  return (
    <View style={s.odo}>
      {digits.map((d, i) => (
        <View key={i} style={s.odoCell}><Text style={s.odoDig}>{d}</Text></View>
      ))}
    </View>
  );
}

const DL_ICON: Record<MaintKind, typeof ShieldCheck> = { przeglad: ClipboardCheck, oc: ShieldCheck, olej: Droplet };
const toneColor = (t: DeadlineTone) => (t === 'late' ? colors.accent.redTxt : t === 'soon' ? colors.accent.orange : t === 'ok' ? colors.accent.green : colors.text.muted);

/** Jedna karta terminu: ikona + nazwa, ile zostało, data, pasek zużycia okresu. */
function DeadlineCell({ d, offset, onPress }: { d: VehicleDeadline; offset: number; onPress: () => void }) {
  const s = makeS();
  const Icon = DL_ICON[d.kind];
  const col = toneColor(d.tone);
  const due = d.due?.dueDate;
  const sub = !d.entry ? 'stuknij i wpisz'
    : d.kind === 'olej' && d.entry.odometerKm != null && d.entry.intervalKm ? `do ${pl(d.entry.odometerKm + d.entry.intervalKm - offset)} km`
    : due ? `${d.kind === 'olej' ? 'ok.' : 'do'} ${ddmm(due)}.${due.slice(2, 4)}` : '';
  return (
    <TouchableOpacity style={[s.dlCell, d.tone === 'late' && s.dlCellLate]} onPress={() => { haptic.tap(); onPress?.(); }} activeOpacity={0.8} accessibilityLabel={`${MAINT_KIND_SHORT[d.kind]}: ${deadlineText(d)}`}>
      <View style={s.iconLabel}>
        <Icon size={13} color={d.entry ? col : colors.text.muted} />
        <Text style={s.dlName} numberOfLines={1}>{MAINT_KIND_SHORT[d.kind]}</Text>
      </View>
      <FitText style={[s.dlBig, { color: d.entry ? (d.tone === 'ok' ? colors.text.primary : col) : colors.text.muted }]} numberOfLines={1} minimumFontScale={0.6}>
        {d.entry ? deadlineText(d) : 'dodaj'}
      </FitText>
      <Text style={s.dlSub} numberOfLines={1}>{sub}</Text>
      <View style={s.dlBar}>
        {d.due?.used != null && <View style={[s.dlFill, { width: `${Math.round(d.due.used * 100)}%`, backgroundColor: col }]} />}
      </View>
    </TouchableOpacity>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  stage: { height: 210, marginTop: spacing[2], marginHorizontal: -spacing[2] },
  heroCard: { paddingBottom: spacing[4] },
  clip: { overflow: 'hidden' }, // snop świateł (CarSpin) kończy się na krawędzi karty
  hTop: { zIndex: 1, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing[3] },
  hBottom: { zIndex: 1, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: spacing[3] },
  hCol: { flexShrink: 1 },
  hRight: { alignItems: 'flex-end' },
  hBig: { fontSize: 24, lineHeight: 31, fontFamily: 'Inter_900Black', color: c.text.primary, letterSpacing: -0.6, fontVariant: ['tabular-nums'] },
  hUnit: { fontSize: 15, fontFamily: 'Inter_600SemiBold', color: c.text.muted, letterSpacing: 0 },
  hNone: { color: c.text.muted },
  hLab: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: 3 },
  hLabB: { fontFamily: 'Inter_800ExtraBold', color: c.text.secondary },
  hStage: { height: 170, marginHorizontal: -spacing[2], marginVertical: spacing[1] },
  hCar: { ...StyleSheet.absoluteFillObject, right: 28 },
  lamps: { position: 'absolute', right: spacing[2], top: 6, gap: 9, zIndex: 1 },
  lampMore: { fontSize: 12, fontFamily: 'Inter_900Black', color: c.text.secondary },
  lamp: { width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: c.border.default, alignItems: 'center', justifyContent: 'center' },
  odo: { flexDirection: 'row', gap: 3, padding: 4, borderRadius: 10, borderWidth: 1, borderColor: c.text.muted + '66' },
  odoCell: { width: 17, height: 25, borderRadius: 4, backgroundColor: c.ui.in2, alignItems: 'center', justifyContent: 'center' },
  odoDig: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, fontVariant: ['tabular-nums'] },
  footer: { paddingHorizontal: spacing[4], paddingTop: spacing[2], backgroundColor: c.bg.primary },
  bikeStage: { height: 150, marginTop: spacing[2], marginHorizontal: -spacing[2] },
  stageCar: { position: 'absolute', left: 0, right: 0, top: 44, bottom: 40 },
  corner: { position: 'absolute', maxWidth: '46%' },
  cTL: { top: 4, left: spacing[2] },
  cTR: { top: 4, right: spacing[2], alignItems: 'flex-end' },
  cBL: { bottom: 2, left: spacing[2] },
  cBR: { bottom: 2, right: spacing[2], alignItems: 'flex-end' },
  cBig: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary, letterSpacing: -0.4, fontVariant: ['tabular-nums'] },
  cUnit: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, letterSpacing: 0 },
  cLab: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.4, marginTop: 1 },
  tRight: { textAlign: 'right' },
  infoLink: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, textAlign: 'center', marginTop: spacing[1], textDecorationLine: 'underline' },
  heroLine: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.secondary, textAlign: 'center', marginTop: spacing[3] },
  dlRow: { flexDirection: 'row', gap: spacing[2], marginTop: spacing[2] },
  dlCell: { flex: 1, padding: spacing[2], paddingTop: 10, borderRadius: radius.md, backgroundColor: c.ui.in, borderWidth: 1, borderColor: c.border.default, gap: 3 },
  dlCellLate: { borderColor: c.accent.red + '88' },
  dlName: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary, textTransform: 'uppercase', letterSpacing: 0.4 },
  dlBig: { fontSize: 15, fontFamily: 'Inter_900Black', marginTop: 2 },
  dlSub: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  dlBar: { height: 3, borderRadius: 2, backgroundColor: c.border.default, overflow: 'hidden', marginTop: 4 },
  dlFill: { height: 3, borderRadius: 2 },
  swapLink: { alignSelf: 'flex-start', paddingVertical: spacing[2], marginTop: spacing[2] },
  ownRow: { flexDirection: 'row', gap: spacing[2], marginTop: spacing[2] },
  ownAdd: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 40, borderRadius: radius.md, borderWidth: 1, borderStyle: 'dashed', borderColor: c.border.default },
  ownAddTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  partDue: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', marginLeft: spacing[2] },
  bookActs: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  bookChip: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.border.default },
  bookChipOn: { backgroundColor: c.text.bright, borderColor: c.text.bright },
  yearRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: spacing[3], marginBottom: 2 },
  yearTxt: { fontSize: 15, fontFamily: 'Inter_900Black', color: c.text.primary },
  yearSum: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted },
  tlFilters: { flexDirection: 'row', gap: 6, marginTop: spacing[2] },
  tlFilter: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.full, backgroundColor: c.ui.in },
  tlFilterOn: { backgroundColor: c.text.bright },
  tlFilterTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  tlFilterTxtOn: { color: c.bg.primary },
  tlRow: { flexDirection: 'row', alignItems: 'stretch', minHeight: 44 },
  tlDate: { width: 44, paddingTop: 7 },
  tlDay: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, fontVariant: ['tabular-nums'] },
  tlRail: { width: 30, alignItems: 'center' },
  tlLine: { position: 'absolute', top: 0, bottom: 0, width: 2, backgroundColor: c.ui.in2 },
  tlNode: { marginTop: 3, width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: c.ui.in2, borderWidth: 2, borderColor: c.bg.card },
  tlNodeFuel: { width: 20, height: 20, borderRadius: 10, marginTop: 6, backgroundColor: c.ui.in },
  tlBody: { flex: 1, minWidth: 0, paddingVertical: 6, paddingLeft: spacing[2] },
  tlGap: { flexDirection: 'row', alignItems: 'stretch', minHeight: 24 },
  tlGapTxt: { alignSelf: 'center', paddingLeft: spacing[2], fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, fontVariant: ['tabular-nums'] },
  bookItem: { flexDirection: 'row', gap: spacing[3], marginTop: spacing[2], padding: spacing[3], borderRadius: radius.md, backgroundColor: c.ui.in, borderWidth: 1, borderColor: c.border.default },
  bookIcon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg.primary },
  bookTop: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  bookCost: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, fontVariant: ['tabular-nums'] },
  bookBefore: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, marginTop: 3 },
  bookPayer: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.accent.orange, marginTop: 3 },
  bookLines: { fontSize: 12, lineHeight: 15, fontFamily: 'Inter_600SemiBold', color: c.text.secondary, marginTop: 3 },
  expHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing[2] },
  attachBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: spacing[3], height: 30, borderRadius: radius.full, borderWidth: 1, borderColor: c.border.default },
  attachLabel: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  detachBtn: { marginLeft: spacing[2], width: 26, height: 26, alignItems: 'center', justifyContent: 'center' },
  moreLink: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary, textDecorationLine: 'underline' },
  safe: { flex: 1, backgroundColor: c.bg.primary },

  chipScroll: { flexGrow: 0, flexShrink: 0 }, // web: bez flexShrink pasek ściska się przy długiej treści
  chipRow: { paddingHorizontal: spacing[4], gap: spacing[2], paddingBottom: spacing[2] },
  vehChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing[3], paddingVertical: 7, borderRadius: radius.full, borderWidth: 1, borderColor: c.border.default, backgroundColor: c.ui.in },
  vehChipOn: { backgroundColor: c.text.bright, borderColor: c.text.bright },
  vehDot: { width: 8, height: 8, borderRadius: 4 },
  vehChipLabel: { maxWidth: 180, fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  vehChipLabelOn: { color: c.bg.primary },

  addBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: c.text.bright, borderRadius: radius.md, paddingHorizontal: spacing[4], paddingVertical: spacing[3] },
  addBtnLabel: { fontSize: 13, fontFamily: 'Inter_900Black', color: c.bg.primary },

  scroll: { padding: spacing[4], paddingTop: spacing[2] },
  card: { backgroundColor: c.bg.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border.default, padding: spacing[4], marginBottom: spacing[3] },
  cardWarn: { borderColor: c.accent.orange + '55' },

  heroHead: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  heroDot: { width: 10, height: 10, borderRadius: 5 },
  heroName: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary },
  heroSub: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing[4], rowGap: spacing[4] },
  gridCell: { width: '50%', paddingRight: spacing[2] },
  gridNum: { fontSize: 24, fontFamily: 'Inter_900Black', color: c.text.primary, letterSpacing: -0.6, fontVariant: ['tabular-nums'] },
  gridUnit: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.secondary, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 1 },
  gridSub: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: 2 },

  actions: { flexDirection: 'row', gap: spacing[2] },
  actBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: spacing[3], borderRadius: radius.md, borderWidth: 1, borderColor: c.border.default, backgroundColor: c.bg.card },
  actPrimary: { backgroundColor: c.text.bright, borderColor: c.text.bright },
  actLabel: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary },

  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing[2] },
  iconBtn: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, borderWidth: 1, borderColor: c.border.default },
  iconLabel: { flexDirection: 'row', alignItems: 'center', gap: 6 },

  sheetTitle: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary, marginBottom: spacing[3] },
  swatchRow: { flexDirection: 'row', gap: spacing[2], marginTop: spacing[2] },
  sectionSep: { marginTop: spacing[5], paddingTop: spacing[3], borderTopWidth: 1, borderTopColor: c.border.default },
  sectionSepTxt: { fontSize: 13, fontFamily: 'Inter_900Black', color: c.text.primary },
  swatch: { width: 26, height: 26, borderRadius: 13 },
  swatchOn: { borderWidth: 2, borderColor: c.text.primary },

  label: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  spaced: { marginTop: spacing[3] },
  hint: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: spacing[1], lineHeight: 15 },
  btnDisabled: { opacity: 0.4 },
  input: {
    marginTop: spacing[2], borderWidth: 1, borderColor: c.border.default, borderRadius: radius.md,
    paddingHorizontal: spacing[3], paddingVertical: spacing[2], fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary,
  },

  kindRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2], marginTop: spacing[2] },
  kindChip: { paddingHorizontal: spacing[3], paddingVertical: 7, borderRadius: radius.full, borderWidth: 1, borderColor: c.border.default, backgroundColor: c.ui.in },
  kindChipOn: { backgroundColor: c.text.bright, borderColor: c.text.bright },
  kindChipLabel: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  kindChipLabelOn: { color: c.bg.primary },

  pillBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing[3], paddingVertical: 8, borderRadius: radius.md, borderWidth: 1, borderColor: c.border.default, backgroundColor: c.ui.in },
  pillBtnOn: { backgroundColor: c.text.bright, borderColor: c.text.bright },
  pillLabel: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  pillLabelOn: { color: c.bg.primary },
  deleteBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing[3], paddingVertical: 8 },
  deleteLabel: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.accent.redTxt },

  logRow: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: c.border.default, paddingTop: spacing[2], marginTop: spacing[2] },
  logMain: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  logSub: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: 2 },
  fillLink: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.accent.orange },
  notFuelBtn: { marginLeft: spacing[2], paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.sm, borderWidth: 1, borderColor: c.border.default },
  notFuelLabel: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted },
}));
