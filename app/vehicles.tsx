import FitText from '@/ui/FitText';
import EmptyState from '@/components/design/EmptyState';
import { spot } from '@/services/spots';
import { goBack, clearParams } from '@/services/nav';
import { removeWithUndo } from '@/services/undo';
import { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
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
import { tr } from '@/i18n';
import VehicleInfoSheet, { type InfoKey } from '@/components/vehicles/VehicleInfoSheet';
import { DatePill, InputPill } from '@/components/vehicles/Pills';
import { serviceBook, filterBook, bookGap, type BookFilter } from '@/utils/serviceBook';
import { stationOf } from '@/utils/fuelStations';
import { usePeopleStore } from '@/store/peopleStore';
import { payerLabel, isOthersMoney } from '@/utils/payer';
import { dashOf, vehicleLamps, careStats, urgentDeadline, type VehicleLamp } from '@/utils/vehicleDeadlines';
import { vehicleDeadlines, deadlineText, maintKindOf, MAINT_KIND_SHORT, partStatuses, partText, type VehicleDeadline, type DeadlineTone } from '@/utils/vehicleDeadlines';
import PartSheet from '@/components/vehicles/PartSheet';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { useExpensesStore } from '@/store/expensesStore';
import {
  vehicleMatchReason, detachPatch,
  mainCarId, summarizeVehicle, vehicleYearSummary, vehicleYearForecast, roughYear, vehicleStats, unlinkedFuelExpenses, COST_MIN_KM,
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

const BOOK_SHORT = 4; // ostatnie wpisy; reszta pod „Cała historia”, żeby Części i Wydatki nie uciekały na sam dół

const isNewName = (n: string) => ['Nowy pojazd', tr('Nowy pojazd')].includes(n.trim());

export default function VehiclesScreen() {
  const s = makeS();
  const insets = useSafeAreaInsets();
  const vehicles = useVehiclesStore((st) => st.vehicles);
  const addVehicle = useVehiclesStore((st) => st.addVehicle);
  const updateVehicle = useVehiclesStore((st) => st.updateVehicle);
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
  // Powiadomienie o innym aucie, gdy Pojazdy są już otwarte (2027-01-02).
  useEffect(() => { if (paramId) { if (vehicles.some((v) => v.id === paramId)) setViewingId(paramId); clearParams('id'); } }, [paramId]); // eslint-disable-line react-hooks/exhaustive-deps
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
  const [infoFocus, setInfoFocus] = useState<InfoKey | null>(null); // stuknięta liczba = od razu jej opis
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
    const v = addVehicle({ name: tr('Nowy pojazd'), kind: 'car', tag: '', color: SWATCHES[0] });
    setViewingId(v.id);
    setJustAdded(v.id);
    setEditOpen(true); // nowy pojazd = od razu konfiguracja (jedyny moment, kiedy jest potrzebna)
  };

  // Pusty „Nowy pojazd” (stuknięte + i zamknięte) znika sam, jak szkic pracy (2026-12-26, przegląd UX).
  const closeEdit = () => {
    flushDrafts();
    setEditOpen(false);
    const v = justAdded ? useVehiclesStore.getState().vehicles.find((x) => x.id === justAdded) : null;
    if (v && isNewName(v.name) && !v.tag && !v.ownedSince && !v.ownedKm && !v.fuelTypes?.length && !v.fuelLog.length && !v.maintenance.length && !v.odometerLog.length) {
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

  const forecast = useMemo(() => (viewing && stats && !viewing.soldOn ? vehicleYearForecast(viewing, stats) : null), [viewing, stats]);
  // Pod ogólnym spalaniem: ostatni policzony miesiąc i 3 miesiące; przy dwóch paliwach także, którego paliwa to liczba.
  const consSub = useMemo(() => {
    if (!stats?.mainFuel) return undefined;
    const m = stats.consumptionMonths.find((x) => x.value != null);
    const fuel = FUEL_TYPE_LABEL[stats.mainFuel as FuelType];
    // Jeden miesiąc danych = ta sama liczba co ogólnie, więc podpis dopiero od dwóch.
    const many = stats.consumptionMonths.filter((x) => x.value != null).length > 1;
    const month = m && many ? `${tr(MONTH_NOM[Number(m.ym.slice(5, 7)) - 1]).toLowerCase()} ${pl(m.value as number, 1)}` : null;
    const twoFuels = stats.fills.some((f) => f.fuelType !== stats.mainFuel);
    const quarter = stats.consumptionQuarter != null && many ? `${tr('3 mies.')} ${pl(stats.consumptionQuarter, 1)}` : null;
    const top = [twoFuels || (!month && !quarter) ? tr(fuel) : null, month].filter(Boolean).join(' · ');
    return [top, quarter].filter(Boolean).join('\n');
  }, [stats]);

  // Kafelki liczb — puste "—" z podpowiedzią, czego brakuje, zamiast znikać.
  const tiles = useMemo(() => {
    if (!viewing || !stats || !summary) return [];
    const t: { k: string; l: string; v: string; u: string; sub?: string }[] = [];
    if (showMileage) {
      t.push({ k: 'odo', l: 'Przebieg', v: stats.odometer != null ? pl(dashOf(viewing) ?? 0) : '—', u: 'km', sub: stats.kmThisMonth != null ? `+${pl(stats.kmThisMonth)} km w tym mies.` : undefined });
      t.push({ k: 'kmm', l: 'Miesięcznie', v: stats.kmPerMonth != null ? pl(stats.kmPerMonth) : '—', u: 'km', sub: stats.kmPerMonth == null ? 'potrzeba 2 odczytów' : 'średnio' });
    }
    if (hasFuel) {
      t.push({ k: 'cons', l: 'Spalanie', v: stats.consumption != null ? pl(stats.consumption, 1) : '—', u: 'l/100 km', sub: stats.consumption != null ? consSub : 'potrzeba 2 do pełna' });
      t.push({ k: 'ppl', l: 'Cena litra', v: stats.lastPricePerLiter != null ? money(stats.lastPricePerLiter) : '—', u: 'zł', sub: stats.lastFillDaysAgo != null ? `tankowano ${stats.lastFillDaysAgo === 0 ? 'dziś' : stats.lastFillDaysAgo === 1 ? 'wczoraj' : `${stats.lastFillDaysAgo} dni temu`}` : undefined });
    }
    if (showMileage) {
      t.push({ k: 'c100', l: 'Koszt 100 km', v: stats.costPer100km != null ? money(stats.costPer100km) : '—', u: 'zł', sub: stats.cost ? `wszystko · ${pl(stats.cost.kmDelta)} km` : `wszystko · potrzeba ${pl(COST_MIN_KM)} km` });
    }
    if (care) {
      t.push({ k: 'chain', l: 'Od łańcucha', v: care.chainDays != null ? pl(care.chainDays) : '—', u: care.chainDays === 1 ? 'dzień' : 'dni', sub: care.chainLast ? `${care.chainLast.label.toLowerCase()} · ${ddmm(care.chainLast.date)}` : 'wpisz w Serwis' });
      t.push({ k: 'parts', l: `Części ${new Date().getFullYear()}`, v: money(care.yearCost), u: 'zł', sub: care.count ? `${care.count} ${care.count === 1 ? 'wpis' : care.count < 5 ? 'wpisy' : 'wpisów'} · razem ${zl(care.totalCost)}` : 'serwis, części, akcesoria' });
    }
    t.push({ k: 'month', l: 'Ten miesiąc', v: money(summary.thisMonth), u: 'zł', sub: year && year.total > 0 ? `12 mies.: ${zl(year.total)}${year.deltaPct != null ? ` (${year.deltaPct > 0 ? '+' : ''}${year.deltaPct}%)` : ''}` : undefined });
    return t;
  }, [viewing, stats, summary, year, showMileage, hasFuel, care, consSub]);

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
  const hero = isCar && !!stats && !!summary;
  // Pod autem wszystkie kontrolki; przy reszcie pojazdów przegląd/OC/olej mają własną kartę „Terminy”.
  const signs = useMemo(() => (hero ? lamps : lamps.filter((l) => l.target.type !== 'deadline')), [hero, lamps]);

  // Kontrolki z podpisem (2026-12-29): samo kółko nic nie mówiło, dopóki się go nie stuknęło. Max 4, reszta pod „+N”.
  const lampRow = signs.length > 0 ? (
    <View style={s.lamps}>
      {(signs.length > 4 ? signs.slice(0, 3) : signs).map((l) => {
        const col = l.tone === 'missing' ? null : LAMP_COLOR[l.tone];
        return (
          <TouchableOpacity key={l.key} style={[s.lampTile, !!col && s.lampRow]} activeOpacity={0.7} onPress={() => openLamp(l)} accessibilityRole="button" accessibilityLabel={`${l.label}: ${l.text}`}>
            <View style={[s.lamp, col ? { backgroundColor: col } : null]}>
              <LampGlyph lamp={l} size={14} color={col ? '#FFFFFF' : colors.text.muted} />
            </View>
            {col && l.label.length + l.text.length <= 28 ? (
              <>
                <Text style={[s.lampName, s.lampBody]} numberOfLines={1}>{l.label}</Text>
                <Text style={s.lampSub} numberOfLines={1}>{l.text}</Text>
              </>
            ) : (
              <View style={s.lampBody}>
                <Text style={s.lampName} numberOfLines={1}>{l.label}</Text>
                <Text style={s.lampSub} numberOfLines={1}>{col ? l.text : 'wpisz datę'}</Text>
              </View>
            )}
          </TouchableOpacity>
        );
      })}
      {signs.length > 4 && (
        <TouchableOpacity style={[s.lampTile, s.lampRow]} activeOpacity={0.7} onPress={() => { haptic.tap(); setLampList(true); }} accessibilityRole="button" accessibilityLabel={`Wszystkie kontrolki: ${signs.length}`}>
          <View style={s.lamp}><Text style={s.lampMore}>+{signs.length - 3}</Text></View>
          <Text style={[s.lampName, s.lampBody]} numberOfLines={1}>Pokaż wszystkie</Text>
        </TouchableOpacity>
      )}
    </View>
  ) : null;

  const openInfo = (k: InfoKey | null) => { haptic.tap(); setInfoFocus(k); setInfoOpen(true); };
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
    const paid = new Map(expenses.map((e) => [e.id, e]));
    return filterBook(serviceBook(viewing, { withFuel: bookFilter !== 'service', payerOf: (id) => byId.get(id), stationOf: (f) => stationOf(f, paid) }), bookFilter);
  }, [viewing, bookFilter, expenses]);
  // spalanie przy tankowaniu na osi czasu
  const oddFills = useMemo(() => new Set((stats?.fills ?? []).filter((f) => f.odd).map((f) => f.id)), [stats]);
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
          {/* 1. Karta główna (2026-12-29, uproszczenie): licznik nad autem, auto, podpisane kontrolki, cztery podpisane liczby. */}
          <View style={[s.card, s.clip]} >
            {hero && stats && summary ? (
              <>
                <View ref={spot('veh-main')} collapsable={false}>
                <TouchableOpacity style={s.hTop} activeOpacity={0.7} onPress={() => { haptic.tap(); if (viewing.soldOn) { setInfoFocus('odo'); setInfoOpen(true); } else setOdoOpen(true); }} accessibilityLabel={`Licznik: ${stats.odometer != null ? pl(stats.odometer) : 'brak'} km — stuknij, żeby wpisać`}>
                  <OdoDigits km={dash} />
                  <View style={s.hRight}>
                    <Text style={s.hLab} numberOfLines={1}>
                      {MONTH_NOM[new Date().getMonth()]} · <Text style={s.hLabB}>{stats.kmThisMonth != null ? pl(stats.kmThisMonth) : '—'}</Text> km
                    </Text>
                    {!!viewing.odoSwaps?.length && stats.odometer != null && <Text style={s.hLab} numberOfLines={1}>razem <Text style={s.hLabB}>{pl(stats.odometer)}</Text> km</Text>}
                  </View>
                </TouchableOpacity>
                </View>
                <View style={s.hStage}>
                  <CarSpin paint={viewing.paint ?? DEFAULT_CAR_PAINT} gloss={viewing.gloss ?? 0} look={{ ...viewing, body: bodyOf(viewing) ?? undefined, urgent: viewUrgent }} />
                </View>
                {lampRow}
                <View style={s.grid}>
                  <Stat label="Spalanie" value={stats.consumption != null ? pl(stats.consumption, 1) : '—'} unit="l/100 km"
                    sub={stats.consumption == null ? 'po 2 tankowaniach' : consSub} onPress={() => openInfo('cons')} />
                  <Stat label="Paliwo na 100 km" value={stats.fuelPer100km != null ? money(stats.fuelPer100km) : '—'} unit="zł"
                    sub={stats.fuelPer100km == null ? 'po 2 tankowaniach' : undefined} onPress={() => openInfo('fuel100')} />
                  <Stat label={MONTH_NOM[new Date().getMonth()]} value={money(summary.thisMonth)} unit="zł"
                    sub={forecast ? `rok ok. ${zl(roughYear(forecast.total))}` : year && year.total > 0 ? `12 mies.: ${zl(year.total)}` : undefined} onPress={() => openInfo('spend')} />
                  <Stat label="Cena litra" value={stats.lastPricePerLiter != null ? money(stats.lastPricePerLiter) : '—'} unit="zł"
                    sub={stats.lastFillDaysAgo == null ? undefined : stats.lastFillDaysAgo === 0 ? 'tankowane dziś' : stats.lastFillDaysAgo === 1 ? 'tankowane wczoraj' : `tankowane ${stats.lastFillDaysAgo} dni temu`} onPress={() => openInfo('price')} />
                </View>
              </>
            ) : (
              <>
                {/* Jednoślady: model 3D nad liczbami, statystyki zależne od rodzaju. */}
                {bodyOf(viewing) && (
                  <View style={s.bikeStage}>
                    <CarSpin paint={viewing.paint ?? DEFAULT_CAR_PAINT} gloss={viewing.gloss ?? 0} look={{ ...viewing, body: bodyOf(viewing) ?? undefined, urgent: viewUrgent }} />
                  </View>
                )}
                {lampRow}
                <View style={s.grid}>
                  {tiles.map((t) => <Stat key={t.k} label={t.l} value={t.v} unit={t.u} sub={t.sub} onPress={() => openInfo(TILE_INFO[t.k] ?? null)} />)}
                </View>
              </>
            )}
          </View>

          {/* Terminy: przegląd, OC, olej — stuknij, żeby wpisać/odnowić. */}
          {deadlines.length > 0 && !hero && (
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
              {/* Serwis dodaje się przyciskiem na dole; sprzedany pojazd go nie ma, więc tu zostaje. */}
              {!!viewing.soldOn && (
                <TouchableOpacity style={s.attachBtn} onPress={() => { haptic.tap(); setWorkEdit(null); setMaintOpen(true); }} accessibilityLabel="Dodaj serwis">
                  <Plus size={13} color={colors.text.primary} />
                  <Text style={s.attachLabel}>Dodaj serwis</Text>
                </TouchableOpacity>
              )}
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
              <Text style={[s.logSub, { marginTop: spacing[2] }]}>{`Pusto. Wpisz przegląd, OC i olej ${hero ? '(kafelki pod autem)' : 'w Terminach'}, resztę przyciskiem „Serwis” na dole. Tankowania pojawią się same.`}</Text>
            ) : (() => {
              let left = bookAll ? Infinity : BOOK_SHORT;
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
                            onPress={() => { if (it.type === 'swap') { haptic.tap(); setSwapOpen('edit'); } else if (it.type === 'sold') { haptic.tap(); setSoldOpen(true); } else if (it.entry) openEntry(it.entry); else openFill(it.id); }} accessibilityLabel={`${tr(it.title)} ${ddmm(it.date)}`}>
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
                                <Text style={[s.logMain, { flex: 1 }, it.type === 'fuel' && { color: colors.text.secondary }]} numberOfLines={2}>{it.title}</Text>
                                {it.cost ? <Text style={s.bookCost}>{zl(it.cost)}</Text> : null}
                              </View>
                              {it.type !== 'sold' && <Text style={s.logSub} numberOfLines={2}>
                                {[it.dashKm != null ? `${pl(it.dashKm)} km` : null, ...it.lines, cons != null ? `${pl(cons, 1)}\u00a0l/100` : oddFills.has(it.id) ? 'poza średnią' : null].filter(Boolean).join(' · ')}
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
            {bookCount > BOOK_SHORT && (
              <TouchableOpacity onPress={() => { haptic.tap(); setBookAll((v) => !v); }} style={{ paddingTop: spacing[2] }}>
                <Text style={s.moreLink}>{bookAll ? 'Pokaż mniej' : `Cała historia (${bookCount})`}</Text>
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
                <Text style={s.label}>Wydatki · {summary.count}</Text>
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
            <View style={s.actions} ref={spot('veh-add')} collapsable={false}>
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
      <LampListSheet lamps={signs} open={lampList} onClose={() => setLampList(false)} onPick={openLamp} />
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
      <VehicleInfoSheet focus={infoFocus} vehicle={viewing} stats={stats} summary={summary} forecast={forecast} last12={year?.total ?? 0} open={infoOpen} onClose={() => setInfoOpen(false)} />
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
            <DraftInput key={viewing.id} ref={nameRef} selectTextOnFocus={isNewName(viewing.name)} value={viewing.name} onCommit={(t) => updateVehicle(viewing.id, { name: t })} style={s.input} placeholder="Nazwa pojazdu" placeholderTextColor={colors.text.muted} />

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

/** Kafelek jednośladu → pozycja w „Skąd te liczby”. */
const TILE_INFO: Record<string, InfoKey> = { odo: 'odo', kmm: 'avg', cons: 'cons', ppl: 'price', c100: 'all100', month: 'spend' };
const MONTH_NOM = ['Styczeń', 'Luty', 'Marzec', 'Kwiecień', 'Maj', 'Czerwiec', 'Lipiec', 'Sierpień', 'Wrzesień', 'Październik', 'Listopad', 'Grudzień'];

/** Podpisana liczba w karcie pojazdu; stuknięcie = „skąd te liczby”. */
function Stat({ label, value, unit, sub, onPress }: { label: string; value: string; unit: string; sub?: string; onPress: () => void }) {
  const s = makeS();
  return (
    <TouchableOpacity style={s.stat} activeOpacity={0.7} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}: ${value} ${unit} — skąd te liczby`}>
      <FitText style={s.statLab} numberOfLines={1} minimumFontScale={0.85}>{label}</FitText>
      <FitText style={[s.statNum, value === '—' && { color: colors.text.muted }]} numberOfLines={1} minimumFontScale={0.6}>{value}<Text style={s.statUnit}> {unit}</Text></FitText>
      {sub ? <Text style={s.statSub} numberOfLines={2}>{sub}</Text> : null}
    </TouchableOpacity>
  );
}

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
        <FitText style={s.dlName} minimumFontScale={0.8}>{MAINT_KIND_SHORT[d.kind]}</FitText>
      </View>
      <FitText style={[s.dlBig, { color: d.entry ? (d.tone === 'ok' ? colors.text.primary : col) : colors.text.muted }]} numberOfLines={1} minimumFontScale={0.6}>
        {d.entry ? deadlineText(d) : 'dodaj'}
      </FitText>
      <FitText style={s.dlSub} minimumFontScale={0.8}>{sub}</FitText>
      <View style={s.dlBar}>
        {d.due?.used != null && <View style={[s.dlFill, { width: `${Math.round(d.due.used * 100)}%`, backgroundColor: col }]} />}
      </View>
    </TouchableOpacity>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  clip: { overflow: 'hidden' }, // snop świateł (CarSpin) kończy się na krawędzi karty
  hTop: { zIndex: 1, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing[3] },
  hRight: { flexShrink: 1, alignItems: 'flex-end', gap: 2 },
  hLab: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  hLabB: { fontFamily: 'Inter_800ExtraBold', color: c.text.secondary },
  hStage: { height: 176, marginHorizontal: -spacing[2], marginVertical: spacing[1] },
  lamps: { zIndex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing[2] },
  lampTile: { flexGrow: 1, flexBasis: '45%', flexDirection: 'row', alignItems: 'center', gap: spacing[2], minHeight: 48, paddingHorizontal: 10, paddingVertical: 7, borderRadius: radius.md, backgroundColor: c.ui.in },
  lampRow: { flexBasis: '100%', minHeight: 44, paddingVertical: 6 },
  lampBody: { flex: 1, minWidth: 0 },
  lampName: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  lampSub: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.secondary, marginTop: 1 },
  lampMore: { fontSize: 12, fontFamily: 'Inter_900Black', color: c.text.secondary },
  lamp: { width: 28, height: 28, borderRadius: 14, backgroundColor: c.ui.in2, alignItems: 'center', justifyContent: 'center' },
  odo: { flexDirection: 'row', gap: 3, padding: 4, borderRadius: 10, borderWidth: 1, borderColor: c.text.muted + '66' },
  odoCell: { width: 17, height: 25, borderRadius: 4, backgroundColor: c.ui.in2, alignItems: 'center', justifyContent: 'center' },
  odoDig: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, fontVariant: ['tabular-nums'] },
  footer: { paddingHorizontal: spacing[4], paddingTop: spacing[2], backgroundColor: c.bg.primary },
  bikeStage: { height: 150, marginTop: spacing[2], marginHorizontal: -spacing[2] },
  dlRow: { flexDirection: 'row', gap: spacing[2], marginTop: spacing[2] },
  dlCell: { flex: 1, padding: spacing[2], paddingTop: 10, borderRadius: radius.md, backgroundColor: c.ui.in, borderWidth: 1, borderColor: c.border.default, gap: 3 },
  dlCellLate: { borderColor: c.accent.red + '88' },
  dlName: { flex: 1, minWidth: 0, fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary, textTransform: 'uppercase', letterSpacing: 0.4 },
  dlBig: { fontSize: 15, fontFamily: 'Inter_900Black', marginTop: 2 },
  dlSub: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  dlBar: { height: 3, borderRadius: 2, backgroundColor: c.border.default, overflow: 'hidden', marginTop: 4 },
  dlFill: { height: 3, borderRadius: 2 },
  swapLink: { alignSelf: 'flex-start', paddingVertical: spacing[2], marginTop: spacing[2] },
  ownRow: { flexDirection: 'row', gap: spacing[2], marginTop: spacing[2] },
  ownAdd: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 40, borderRadius: radius.md, borderWidth: 1, borderStyle: 'dashed', borderColor: c.border.default },
  ownAddTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  partDue: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', marginLeft: spacing[2] },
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
  bookTop: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  bookCost: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, fontVariant: ['tabular-nums'] },
  bookBefore: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, marginTop: 3 },
  bookPayer: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.accent.orange, marginTop: 3 },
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


  scroll: { padding: spacing[4], paddingTop: spacing[2] },
  card: { backgroundColor: c.bg.card, borderRadius: radius.lg, padding: spacing[4], marginBottom: spacing[3] },
  cardWarn: { borderWidth: 1, borderColor: c.accent.orange + '55' },

  grid: { zIndex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2], marginTop: spacing[2] },
  stat: { flexGrow: 1, flexBasis: '45%', minHeight: 72, paddingHorizontal: spacing[3], paddingVertical: 10, borderRadius: radius.md, backgroundColor: c.ui.in },
  statLab: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  statNum: { fontSize: 20, fontFamily: 'Inter_900Black', color: c.text.primary, letterSpacing: -0.4, fontVariant: ['tabular-nums'], marginTop: 2 },
  statUnit: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, letterSpacing: 0 },
  statSub: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: 1 },

  actions: { flexDirection: 'row', gap: spacing[2] },
  actBtn: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: spacing[3], borderRadius: radius.md, borderWidth: 1, borderColor: c.border.default, backgroundColor: c.bg.card },
  actPrimary: { backgroundColor: c.text.bright, borderColor: c.text.bright },
  actLabel: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary },

  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing[2] },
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

export { ErrorBoundary } from '@/components/ScreenError';
