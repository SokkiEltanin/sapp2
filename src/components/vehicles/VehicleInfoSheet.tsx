import AmountCol from '@/components/finances/AmountCol';
import { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Gauge, Fuel, Wrench, Trash2, Key, RefreshCw } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { usePeopleStore } from '@/store/peopleStore';
import { offerUndo } from '@/services/undo';
import { dashOf, odometerReadings, ownReadings, type OdoReading } from '@/utils/vehicleDeadlines';
import { kmThisMonthInfo, COST_MIN_KM, CONS_MIN_KM, type VehicleStats, type VehicleSummary } from '@/utils/vehicleMatch';
import { isOthersMoney, payerLabel } from '@/utils/payer';
import { FUEL_TYPE_LABEL, type FuelType, type Vehicle } from '@/types/vehicles';
import { haptic } from '@/utils/haptics';
import { zl } from '@/utils/money';
import { todayISO } from '@/utils/date';

// "Skąd te liczby" (2026-11-29, user: "pokazuje, że zrobiłem ponad 2500 km w miesiącu, a dopiero podjechałem pod
// blok — jak kliknę, niech będzie informacja, skąd to się wzięło"). Stuknięcie liczby w karcie auta w Pojazdach:
// przebieg (najwyższy odczyt i skąd), km w tym miesiącu (od którego do którego odczytu albo czemu brak), średnio
// km/mies., spalanie, wydatki tego miesiąca (z podziałem; podarowane osobno) i WSZYSTKIE odczyty licznika ze
// źródłem — ręczny odczyt da się tu usunąć (literówka).

const dmy = (ymd: string) => `${ymd.slice(8, 10)}.${ymd.slice(5, 7)}.${ymd.slice(0, 4)}`;
const km = (n: number) => `${Math.round(n).toLocaleString('pl-PL')} km`;
const ICON = { odo: Gauge, fuel: Fuel, maint: Wrench, buy: Key, swap: RefreshCw } as const;

export default function VehicleInfoSheet({ vehicle, stats, summary, open, onClose }: {
  vehicle: Vehicle | null; stats: VehicleStats | null; summary: VehicleSummary | null; open: boolean; onClose: () => void;
}) {
  const s = makeS();
  const people = usePeopleStore((st) => st.people);
  const readings = useMemo(() => (vehicle ? odometerReadings(vehicle) : []), [vehicle]);
  const own = useMemo(() => (vehicle ? ownReadings(vehicle) : []), [vehicle]);
  const month = useMemo(() => kmThisMonthInfo(own), [own]);
  const top = readings.length ? readings.reduce((a, b) => (b.km > a.km ? b : a)) : null;
  const first = own[0], last = own[own.length - 1];
  const since = vehicle?.ownedSince?.slice(0, 10);
  const ym = todayISO().slice(0, 7);
  const monthExp = (summary?.expenses ?? []).filter((e) => (e.date ?? '').slice(0, 7) === ym);

  const delOdo = (r: OdoReading) => {
    if (!vehicle || r.source !== 'odo') return;
    haptic.medium();
    const entry = vehicle.odometerLog.find((o) => o.id === r.id);
    useVehiclesStore.getState().deleteOdometerReading(vehicle.id, r.id);
    if (entry) offerUndo(`Usunięto odczyt ${km(entry.km)}`, () => useVehiclesStore.getState().addOdometerReading(vehicle.id, { date: entry.date, km: entry.km }));
  };

  const ref = (r?: OdoReading) => (r ? `${km(r.km)} · ${dmy(r.date)} · ${r.label}` : '—');

  return (
    <AppBottomSheet visible={open && !!vehicle} onClose={onClose}>
      <Text style={s.title}>Skąd te liczby · {vehicle?.name}</Text>

      {since ? <Text style={s.hint}>Twoje od {dmy(since)}{vehicle?.ownedKm ? ` (przebieg przy zakupie ${km(vehicle.ownedKm)})` : ''}. Średnie i km w miesiącu liczę od tej daty.</Text> : null}
      <Text style={s.h}>Przebieg</Text>
      {!!vehicle?.odoSwaps?.length && top && <Text style={s.p}>{`Licznik pokazuje ${km(dashOf(vehicle) ?? 0)}, a auto przejechało razem ${km(top.km)}. Niżej wszystko w km łącznie.`}</Text>}
      <Text style={s.p}>{top ? `${km(top.km)} — najwyższy odczyt: ${dmy(top.date)}, ${top.label.toLowerCase()}.` : 'Brak odczytów licznika. Wpisz przez „Licznik”, tankowanie albo przy pracy przy aucie.'}</Text>

      <Text style={s.h}>W tym miesiącu</Text>
      <Text style={s.p}>{month.km != null ? `+${km(month.km)}: od ${ref(month.base)} do ${ref(month.top)}.` : 'Nie pokazuję.'} {month.note}</Text>

      <Text style={s.h}>Średnio na miesiąc</Text>
      <Text style={s.p}>
        {stats?.kmPerMonth != null && first && last
          ? `${km(stats.kmPerMonth)}/mies. — od pierwszego odczytu (${ref(first)}) do ostatniego (${ref(last)}). ${since ? `Liczę od zakupu (${dmy(since)}).` : 'Liczy całą wpisaną historię, także sprzed zakupu — ustaw „Moje od” w edycji auta.'}`
          : 'Potrzeba dwóch odczytów oddalonych o co najmniej 2 tygodnie.'}
      </Text>

      <Text style={s.h}>Spalanie</Text>
      <Text style={s.p}>
        {stats?.consumption != null
          ? `${stats.consumption.toFixed(1).replace('.', ',')} l/100 km${stats.mainFuel ? ` (${FUEL_TYPE_LABEL[stats.mainFuel as FuelType]})` : ''} — od pełnego do pełnego: litry wlane do pełna (plus dolewki po drodze) dzielone przez km od poprzedniego tankowania do pełna. Stanu baku nie znam — przy tankowaniu do pełna nie jest potrzebny.`
          : stats?.consumptionWhy?.kind === 'short'
            ? `Na razie za mało jazdy: ${stats.consumptionWhy.km} km od pełnego do pełnego (wyszłoby ${stats.consumptionWhy.raw.toFixed(1).replace('.', ',')} l/100). Liczę od ${CONS_MIN_KM} km — na krótkim odcinku każde niedolanie do pełna daje absurdalny wynik. Jeśli któreś tankowanie nie było do pełna, oznacz je jako dolewkę.`
            : stats?.consumptionWhy?.kind === 'odd'
              ? `Wynik wychodzi nierealny (${stats.consumptionWhy.raw.toFixed(1).replace('.', ',')} l/100 na ${stats.consumptionWhy.km} km) — pewnie któreś tankowanie nie było do pełna albo przebieg jest źle wpisany. Popraw je w tankowaniach (dolewka / przebieg).`
              : `Potrzeba dwóch tankowań do pełna z przebiegiem (jest ${stats?.fills.filter((f) => !f.partial).length ?? 0}). Pierwsze to punkt startu — wlane wtedy litry nie mówią, ile spaliłeś wcześniej. Dolewki doliczam do następnego pełnego.`}
      </Text>

      <Text style={s.h}>Koszt 100 km</Text>
      <Text style={s.p}>
        {stats?.fuelPer100km != null
          ? `Paliwo: ${zl(stats.fuelPer100km)} — spalanie × średnia cena litra z 3 ostatnich tankowań${stats.fills.some((f) => f.fuelType !== stats.mainFuel) ? ', suma wszystkich paliw' : ''}.`
          : 'Paliwo: potrzeba dwóch tankowań z przebiegiem (jak spalanie).'}
        {' '}
        {stats?.cost
          ? `Wszystko (paliwo, serwis, części): ${zl(stats.costPer100km ?? 0)} — ${zl(stats.cost.spendDelta)} wydane od ${dmy(stats.cost.fromDate)} do ${dmy(stats.cost.toDate)} na ${km(stats.cost.kmDelta)}.`
          : `Wszystko (paliwo, serwis, części): liczę dopiero na odcinku min. ${km(COST_MIN_KM)} od pierwszego zapisanego wydatku auta — na krótkim jedna naprawa daje absurdalny wynik.`}
      </Text>

      <Text style={s.h}>Wydatki w tym miesiącu · {zl(summary?.thisMonth ?? 0)}</Text>
      {monthExp.length === 0 ? <Text style={s.p}>Brak.</Text> : monthExp.map((e) => (
        <View key={e.id} style={s.row}>
          <AmountCol small text={zl(summary?.share[e.id] ?? e.amount)} style={isOthersMoney(e) && s.dim} />
          <Text style={[s.rowMain, isOthersMoney(e) && s.dim]} numberOfLines={1}>{e.storeName || e.note || 'Wydatek'}</Text>
          {isOthersMoney(e) && <Text style={s.rowNote}>{payerLabel(e.payer, people)} — nie liczy się</Text>}
        </View>
      ))}
      <Text style={s.hint}>Wszystko, co jest podpięte do auta (tag, tankowanie, serwis) — lista „Wydatki” na dole ekranu.</Text>

      <Text style={s.h}>Odczyty licznika · {readings.length}</Text>
      {[...readings].reverse().map((r) => {
        const Icon = ICON[r.source];
        return (
          <View key={`${r.source}:${r.id}`} style={s.odo}>
            <Icon size={13} color={colors.text.muted} />
            <Text style={s.odoDate}>{dmy(r.date)}</Text>
            <Text style={s.odoKm}>{km(r.km)}</Text>
            <Text style={[s.odoSrc, since && r.date < since && s.dim]} numberOfLines={1}>{r.label}{since && r.date < since ? ' · przed zakupem' : ''}</Text>
            {r.source === 'odo' && (
              <TouchableOpacity onPress={() => delOdo(r)} hitSlop={8} accessibilityLabel="Usuń odczyt">
                <Trash2 size={13} color={colors.text.muted} />
              </TouchableOpacity>
            )}
          </View>
        );
      })}
      <Text style={s.hint}>Odczyty z tankowań i serwisu poprawiasz, stukając wpis na osi czasu.</Text>
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary, marginBottom: spacing[1] },
  h: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.5, marginTop: spacing[4] },
  p: { fontSize: 13, lineHeight: 18, fontFamily: 'Inter_600SemiBold', color: c.text.primary, marginTop: 4 },
  hint: { fontSize: 12, lineHeight: 15, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: spacing[2] },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing[2], paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: c.border.default },
  rowMain: { flex: 1, fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  rowAmt: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, fontVariant: ['tabular-nums'] },
  rowNote: { width: '100%', fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.accent.orange },
  dim: { color: c.text.muted, textDecorationLine: 'line-through' },
  odo: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: c.border.default },
  odoDate: { width: 78, fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.secondary, fontVariant: ['tabular-nums'] },
  odoKm: { width: 92, fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, fontVariant: ['tabular-nums'] },
  odoSrc: { flex: 1, fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
}));
