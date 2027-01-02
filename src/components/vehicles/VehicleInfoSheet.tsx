import { plural } from '@/utils/plural';
import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { ChevronDown, Fuel, Gauge, Key, RefreshCw, Trash2, Wrench } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import MoreToggle from '@/components/design/MoreToggle';
import FitText from '@/ui/FitText';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { usePeopleStore } from '@/store/peopleStore';
import { offerUndo } from '@/services/undo';
import { dashOf, odometerReadings, ownReadings, type OdoReading } from '@/utils/vehicleDeadlines';
import { fillDoubt, kmThisMonthInfo, COST_MIN_KM, CONS_MIN_KM, roughYear, FORECAST_MIN_DAYS, type VehicleStats, type VehicleSummary, type VehicleYearForecast } from '@/utils/vehicleMatch';
import { isOthersMoney, payerLabel } from '@/utils/payer';
import { FUEL_TYPE_LABEL, vehicleHasOdometer, vehicleUsesFuel, type FuelType, type Vehicle } from '@/types/vehicles';
import { tr } from '@/i18n';
import { RawText } from '@/i18n/rn';
import { stationStats } from '@/utils/fuelStations';
import { useExpensesStore } from '@/store/expensesStore';
import { haptic } from '@/utils/haptics';
import { zl } from '@/utils/money';
import { todayISO } from '@/utils/date';

// "Skąd te liczby" (2026-11-29, user: "pokazuje, że zrobiłem ponad 2500 km w miesiącu, a dopiero podjechałem pod
// blok — jak kliknę, niech będzie informacja, skąd to się wzięło"). Od 2026-12-30 (user: „bardzo dużo zamieszania,
// nie wiem na co patrzeć") najpierw same liczby, a opis „skąd" dopiero po stuknięciu wiersza; stuknięty kafelek
// otwiera okno z rozwiniętą swoją pozycją (`focus`). Spalanie: ogólne, 3 miesiące, ten miesiąc i słupki poprzednich miesięcy.

export type InfoKey = 'cons' | 'odo' | 'month' | 'avg' | 'fuel100' | 'all100' | 'price' | 'spend' | 'year' | 'yearServ' | 'last12';

const dmy = (ymd: string) => `${ymd.slice(8, 10)}.${ymd.slice(5, 7)}.${ymd.slice(0, 4)}`;
const km = (n: number) => `${Math.round(n).toLocaleString('pl-PL')} km`;
const l100 = (n: number) => n.toFixed(1).replace('.', ',');
const ICON = { odo: Gauge, fuel: Fuel, maint: Wrench, buy: Key, swap: RefreshCw } as const;
const MONTHS = ['Styczeń', 'Luty', 'Marzec', 'Kwiecień', 'Maj', 'Czerwiec', 'Lipiec', 'Sierpień', 'Wrzesień', 'Październik', 'Listopad', 'Grudzień'];
const MONTHS_SHORT = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
const BARS = 6;       // tyle miesięcy w słupkach
const STATION_ROWS = 5; // tyle stacji, od ostatnio odwiedzonej
const SPEND_ROWS = 4; // tyle wydatków, zanim „Pokaż wszystkie”

/** Wiersz: nazwa i liczba; stuknięcie rozwija jedno krótkie wyjaśnienie. */
function InfoRow({ label, value, why, open, onToggle, last }: { label: string; value: string; why: string; open: boolean; onToggle: () => void; last?: boolean }) {
  const s = makeS();
  return (
    <TouchableOpacity style={[s.row, !last && s.line]} activeOpacity={0.7} onPress={() => { haptic.tap(); onToggle(); }}
      accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${label}: ${value}`}>
      <View style={s.rowTop}>
        <Text style={s.rowLab} numberOfLines={2}>{label}</Text>
        <Text style={[s.rowVal, value === '—' && s.mut]} numberOfLines={1}>{value}</Text>
        <ChevronDown size={15} color={colors.text.muted} style={open ? s.up : undefined} />
      </View>
      {open && <Text style={s.why}>{why}</Text>}
    </TouchableOpacity>
  );
}

export default function VehicleInfoSheet({ vehicle, stats, summary, forecast, last12 = 0, open, onClose, focus }: {
  vehicle: Vehicle | null; stats: VehicleStats | null; summary: VehicleSummary | null; forecast?: VehicleYearForecast | null; last12?: number; open: boolean; onClose: () => void; focus?: InfoKey | null;
}) {
  const s = makeS();
  const people = usePeopleStore((st) => st.people);
  const [shown, setShown] = useState<InfoKey | null>(null);
  const [allSpend, setAllSpend] = useState(false);
  const [odoOpen, setOdoOpen] = useState(false);
  useEffect(() => { if (open) { setShown(focus ?? null); setAllSpend(false); setOdoOpen(false); } }, [open, focus]);

  const readings = useMemo(() => (vehicle ? odometerReadings(vehicle) : []), [vehicle]);
  const own = useMemo(() => (vehicle ? ownReadings(vehicle) : []), [vehicle]);
  const month = useMemo(() => kmThisMonthInfo(own), [own]);
  const top = readings.length ? readings.reduce((a, b) => (b.km > a.km ? b : a)) : null;
  const first = own[0], last = own[own.length - 1];
  const since = vehicle?.ownedSince?.slice(0, 10);
  const ym = todayISO().slice(0, 7);
  const monthExp = (summary?.expenses ?? []).filter((e) => (e.date ?? '').slice(0, 7) === ym);
  const hasFuel = vehicle ? vehicleUsesFuel(vehicle) : false;
  const hasOdo = vehicle ? vehicleHasOdometer(vehicle) : false;

  // ── Stacje ── własne ceny, nic spoza telefonu (2027-01-02)
  const expenses = useExpensesStore((st) => st.expenses);
  const stations = useMemo(() => (open && vehicle ? stationStats(vehicle.fuelLog, new Map(expenses.map((e) => [e.id, e]))) : null), [open, vehicle, expenses]);
  const manyFuels = new Set(stations?.rows.map((r) => r.fuelType)).size > 1;

  const delOdo = (r: OdoReading) => {
    if (!vehicle || r.source !== 'odo') return;
    haptic.medium();
    const entry = vehicle.odometerLog.find((o) => o.id === r.id);
    useVehiclesStore.getState().deleteOdometerReading(vehicle.id, r.id);
    if (entry) offerUndo(`Usunięto odczyt ${km(entry.km)}`, () => useVehiclesStore.getState().addOdometerReading(vehicle.id, { date: entry.date, km: entry.km }));
  };

  const ref = (r: OdoReading) => `${dmy(r.date)} (${km(r.km)})`;

  // ── Spalanie ──
  const cons = stats?.consumption ?? null;
  const consMonth = stats?.consumptionThisMonth ?? null;
  const bars = (stats?.consumptionMonths ?? []).filter((m) => m.value != null).slice(0, BARS).reverse();
  const maxBar = Math.max(...bars.map((m) => m.value as number), 1);
  const why = stats?.consumptionWhy;
  const odd = (stats?.fills ?? []).filter((f) => f.odd && f.seg && f.fuelType === stats?.mainFuel).slice(0, 3);
  // Kierunek błędu mówi, które tankowanie nie było do pełna (`fillDoubt`).
  const oddNote = odd.map((f) => {
    const d = vehicle ? fillDoubt(vehicle, f.id) : null, day = dmy(f.date).slice(0, 5);
    const head = `${day}: ${l100(f.seg!.liters)} l po ${km(f.seg!.km)}, poza średnią.`;
    return `\n\n${tr(head)}${!d ? '' : ` ${tr(d.kind === 'prev' ? `Pewnie tankowanie z ${dmy(d.prev.date).slice(0, 5)} nie było do pełna. Stuknij ${day} na osi czasu i odpowiedz.` : 'Pewnie nie było do pełna. Stuknij je na osi czasu i odpowiedz.')}`}`;
  }).join('');
  const consWhy = cons != null
    ? `${tr('Litry wlane do pełna dzielę przez kilometry od poprzedniego tankowania do pełna. Dolewki doliczam do następnego pełnego. Do miesiąca liczą się tankowania do pełna z tego miesiąca, a 3 miesiące to bieżący i dwa poprzednie.')}${oddNote}`
    : why?.kind === 'short'
      ? `Za mało jazdy: ${km(why.km)} od pełnego do pełnego, a liczę od ${CONS_MIN_KM} km. Jeśli któreś tankowanie nie było do pełna, oznacz je jako dolewkę.`
      : why?.kind === 'odd'
        ? `Wychodzi nierealny wynik: ${l100(why.raw)} l/100 km na ${km(why.km)}. Pewnie któreś tankowanie nie było do pełna albo przebieg jest źle wpisany.`
        : `Potrzeba dwóch tankowań do pełna z przebiegiem, na razie: ${stats?.fills.filter((f) => !f.partial).length ?? 0}. Pierwsze to punkt startu.`;

  // ── Pozostałe liczby ──
  const rows: { k: InfoKey; label: string; value: string; why: string }[] = [];
  if (hasOdo) {
    const swapped = !!vehicle?.odoSwaps?.length && !!top;
    rows.push({ k: 'odo', label: 'Przebieg', value: top ? km(top.km) : '—',
      why: !top ? 'Brak odczytów licznika. Wpisz przebieg przez „Licznik” albo przy tankowaniu.'
        : swapped ? `Najwyższy odczyt, z ${dmy(top.date)}. Licznik pokazuje ${km(dashOf(vehicle as Vehicle) ?? 0)}, bo był wymieniany; tu jest wszystko razem.`
          : `Najwyższy odczyt, z ${dmy(top.date)}.` });
    rows.push({ k: 'month', label: 'W tym miesiącu', value: month.km != null ? km(month.km) : '—',
      why: month.km != null && month.base && month.top ? `Od ${ref(month.base)} do ${ref(month.top)}.` : month.note });
    rows.push({ k: 'avg', label: 'Średnio na miesiąc', value: stats?.kmPerMonth != null ? km(stats.kmPerMonth) : '—',
      why: stats?.kmPerMonth != null && first && last
        ? (since ? `Od zakupu: od ${ref(first)} do ${ref(last)}.` : `Od ${ref(first)} do ${ref(last)}. Żeby liczyć od zakupu, ustaw „Moje od” w edycji auta.`)
        : 'Potrzeba dwóch odczytów oddalonych o co najmniej 2 tygodnie.' });
  }
  if (hasFuel) {
    rows.push({ k: 'price', label: 'Cena litra', value: stats?.lastPricePerLiter != null ? zl(stats.lastPricePerLiter) : '—', why: stats?.lastPricePerLiter != null && stats.avgPricePerLiter != null
      ? `Z ostatniego tankowania. Koszt 100 km liczę ze średniej 3 ostatnich: ${zl(stats.avgPricePerLiter)}.` : 'Z ostatniego tankowania.' });
    rows.push({ k: 'fuel100', label: 'Paliwo na 100 km', value: stats?.fuelPer100km != null ? zl(stats.fuelPer100km) : '—',
      why: stats?.fuelPer100km == null ? 'Potrzeba dwóch tankowań do pełna z przebiegiem.'
        : stats.fills.some((f) => f.fuelType !== stats.mainFuel) ? 'Spalanie razy cena litra, suma wszystkich paliw.' : 'Spalanie razy cena litra.' });
  }
  if (hasOdo) rows.push({ k: 'all100', label: 'Wszystko na 100 km', value: stats?.cost ? zl(stats.costPer100km ?? 0) : '—',
    why: stats?.cost
      ? `Paliwo, serwis i części: ${zl(stats.cost.spendDelta)} od ${dmy(stats.cost.fromDate)} do ${dmy(stats.cost.toDate)} na ${km(stats.cost.kmDelta)}.`
      : `Paliwo, serwis i części razem. Policzę po ${km(COST_MIN_KM)}, bo na krótkim odcinku jedna naprawa psuje wynik.` });

  // ── Prognoza na rok ── (zdania tłumaczone osobno, bo sklejają się zależnie od danych)
  const yearRows: { k: InfoKey; label: string; value: string; why: string }[] = [];
  if (forecast) {
    const pct = Math.round(Math.abs(forecast.season) * 100);
    yearRows.push({ k: 'year', label: 'Paliwo', value: zl(roughYear(forecast.fuel)), why: [
      tr(`${km(forecast.kmYear)} w rok, ${l100(forecast.consumption)} l/100 km, ${zl(forecast.price)} za litr.`),
      tr(`Kilometry przeliczam z ${forecast.days} ${plural(forecast.days, 'dnia', 'dni', 'dni')} jazdy.`),
      pct < 1 ? '' : forecast.season > 0
        ? tr(`Spalanie obniżam o ${pct}%, bo zmierzone zimą: mróz i zimowe opony podnoszą je ponad średnią.`)
        : tr(`Spalanie podnoszę o ${pct}%, bo zmierzone w ciepłych miesiącach, a zimą auto pali więcej.`),
    ].filter(Boolean).join(' ') });
    yearRows.push({ k: 'yearServ', label: 'Serwis', value: zl(roughYear(forecast.service)), why: [
      ...forecast.services.map((x) => `${tr(x.label)}: ${zl(x.cost)}${Math.abs(x.perYear - 1) > 0.05 ? ` × ${l100(x.perYear)}` : ''}.`),
      tr(forecast.services.length ? 'Każda praca tyle razy, ile wypada w roku.' : 'Żadna praca z terminem nie ma jeszcze kwoty.'),
      forecast.noCost.length ? `${tr('Bez kwoty, więc poza prognozą:')} ${forecast.noCost.map((x) => tr(x)).join(', ')}.` : '',
      tr('Jednorazowych zakupów i napraw nie liczę.'),
    ].filter(Boolean).join(' ') });
  }
  if (last12 > 0) yearRows.push({ k: 'last12', label: 'Ostatnie 12 miesięcy', value: zl(last12), why: 'Wszystko, co naprawdę poszło na auto, razem z jednorazowymi zakupami.' });

  const spend = allSpend ? monthExp : monthExp.slice(0, SPEND_ROWS);
  const toggle = (k: InfoKey) => setShown((x) => (x === k ? null : k));

  // Po stuknięciu „Grudzień 245,10 zł” ta karta jest pierwsza, inaczej na końcu (2026-12-31: trzeba było jej szukać).
  const spendCard = (
    <View style={s.card}>
      <View style={s.headRow}>
        <Text style={[s.head, { flex: 1 }]}>Wydatki w tym miesiącu</Text>
        <Text style={s.headVal}>{zl(summary?.thisMonth ?? 0)}</Text>
      </View>
      {monthExp.length === 0 && <Text style={s.why}>Jeszcze nic.</Text>}
      {spend.map((e) => {
        const others = isOthersMoney(e);
        return (
          <View key={e.id} style={s.exp}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[s.expName, others && s.mut]} numberOfLines={2}>{e.storeName || e.note || 'Wydatek'}</Text>
              {others && <Text style={s.expNote}>{payerLabel(e.payer, people)}, nie liczy się</Text>}
            </View>
            <Text style={[s.expAmt, others && s.off]}>{zl(summary?.share[e.id] ?? e.amount)}</Text>
          </View>
        );
      })}
      {monthExp.length > SPEND_ROWS && <MoreToggle open={allSpend} onToggle={() => setAllSpend((x) => !x)} label={allSpend ? 'Zwiń' : `Pokaż wszystkie (${monthExp.length})`} />}
    </View>
  );
  return (
    <AppBottomSheet visible={open && !!vehicle} onClose={onClose}>
      <Text style={s.title}>Skąd te liczby</Text>
      <Text style={s.sub} numberOfLines={1}>{vehicle?.name}{since ? ` · Twoje od ${dmy(since)}` : ''}</Text>

      {focus === 'spend' && spendCard}

      {hasFuel && (
        <View style={s.card}>
          <View style={s.headRow}>
            <Text style={s.head}>Spalanie</Text>
            {stats?.mainFuel ? <Text style={s.headNote}>{`${tr(FUEL_TYPE_LABEL[stats.mainFuel as FuelType])} · l/100 km`}</Text> : null}
          </View>
          <View style={s.pair}>
            {([['Ogólnie', cons], ['3 miesiące', stats?.consumptionQuarter ?? null], [MONTHS[Number(ym.slice(5, 7)) - 1], consMonth]] as [string, number | null][]).map(([lab, v]) => (
              <View key={lab} style={s.half}>
                <Text style={s.halfLab}>{lab}</Text>
                <FitText style={[s.big, v == null && s.mut]} minimumFontScale={0.6}>{v != null ? l100(v) : '—'}</FitText>
              </View>
            ))}
          </View>
          {bars.length > 1 && (
            <View style={s.bars}>
              {bars.map((m) => (
                <View key={m.ym} style={s.barCol} accessible accessibilityLabel={`${MONTHS[Number(m.ym.slice(5, 7)) - 1]}: ${l100(m.value as number)} l/100 km`}>
                  <Text style={s.barVal}>{l100(m.value as number)}</Text>
                  <View style={[s.bar, { height: Math.max(4, ((m.value as number) / maxBar) * 48) }, m.ym === ym && s.barNow]} />
                  <Text style={s.barLab}>{MONTHS_SHORT[Number(m.ym.slice(5, 7)) - 1]}</Text>
                </View>
              ))}
            </View>
          )}
          {cons == null
            ? <Text style={s.why}>{consWhy}</Text>
            : (
              <TouchableOpacity style={s.how} activeOpacity={0.7} onPress={() => { haptic.tap(); toggle('cons'); }} accessibilityRole="button" accessibilityState={{ expanded: shown === 'cons' }}>
                <View style={s.rowTop}>
                  <Text style={s.howLab}>Jak to liczę</Text>
                  <ChevronDown size={15} color={colors.text.muted} style={shown === 'cons' ? s.up : undefined} />
                </View>
                {shown === 'cons' && <Text style={s.why}>{consWhy}</Text>}
              </TouchableOpacity>
            )}
        </View>
      )}

      {rows.length > 0 && (
        <View style={[s.card, s.cardRows]}>
          {rows.map((r, i) => <InfoRow key={r.k} label={r.label} value={r.value} why={r.why} open={shown === r.k} onToggle={() => toggle(r.k)} last={i === rows.length - 1} />)}
        </View>
      )}

      {!!stations && (stations.rows.length > 0 || stations.saved > 0) && (
        <View style={s.card}>
          <View style={s.headRow}>
            <Text style={[s.head, { flex: 1 }]}>Ceny na stacjach</Text>
            <Text style={s.headNote}>ostatnie tankowanie</Text>
          </View>
          {stations.rows.slice(0, STATION_ROWS).map((r) => (
            <View key={`${r.station}|${r.fuelType}`} style={s.exp}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <RawText style={s.expName} numberOfLines={1}>{r.station}</RawText>
                <Text style={s.expNote}>{[manyFuels ? tr(FUEL_TYPE_LABEL[r.fuelType]) : null, dmy(r.date), tr(`${r.fills} ${plural(r.fills, 'tankowanie', 'tankowania', 'tankowań')}`)].filter(Boolean).join(' · ')}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={s.expAmt}>{`${zl(r.paid)}/l`}</Text>
                {r.pump != null && <Text style={s.expNote}>{`bez rabatu ${zl(r.pump)}`}</Text>}
              </View>
            </View>
          ))}
          {stations.saved > 0 && <Text style={s.why}>{`Rabaty zdjęły razem ${zl(stations.saved)} przy ${stations.savedFills} ${plural(stations.savedFills, 'tankowaniu', 'tankowaniach', 'tankowaniach')}.`}</Text>}
        </View>
      )}

      {hasFuel && !vehicle?.soldOn && (forecast || yearRows.length > 0) && (
        <View style={[s.card, s.cardRows]}>
          <View style={[s.headRow, s.yearHead]}>
            <Text style={[s.head, { flex: 1 }]}>Prognoza na rok</Text>
            <Text style={s.headVal}>{forecast ? `ok. ${zl(roughYear(forecast.total))}` : '—'}</Text>
          </View>
          {!forecast && <Text style={s.why}>{`Policzę, gdy będą ${FORECAST_MIN_DAYS / 7} tygodnie odczytów licznika i spalanie.`}</Text>}
          {yearRows.map((r, i) => <InfoRow key={r.k} label={r.label} value={r.value} why={r.why} open={shown === r.k} onToggle={() => toggle(r.k)} last={i === yearRows.length - 1} />)}
        </View>
      )}

      {focus !== 'spend' && spendCard}

      {readings.length > 0 && (
        <View style={[s.card, s.cardRows]}>
          <TouchableOpacity style={s.row} activeOpacity={0.7} onPress={() => { haptic.tap(); setOdoOpen((x) => !x); }} accessibilityRole="button" accessibilityState={{ expanded: odoOpen }}>
            <View style={s.rowTop}>
              <Text style={s.rowLab}>Odczyty licznika</Text>
              <Text style={s.rowVal}>{readings.length}</Text>
              <ChevronDown size={15} color={colors.text.muted} style={odoOpen ? s.up : undefined} />
            </View>
          </TouchableOpacity>
          {odoOpen && [...readings].reverse().map((r) => {
            const Icon = ICON[r.source];
            const before = !!since && r.date < since;
            return (
              <View key={`${r.source}:${r.id}`} style={s.odo}>
                <Icon size={15} color={colors.text.muted} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[s.odoKm, before && s.mut]}>{km(r.km)}</Text>
                  <Text style={s.odoSrc} numberOfLines={1}>{dmy(r.date)} · {r.label}{before ? ' · przed zakupem' : ''}</Text>
                </View>
                {r.source === 'odo' && (
                  <TouchableOpacity style={s.del} onPress={() => delOdo(r)} accessibilityRole="button" accessibilityLabel="Usuń odczyt">
                    <Trash2 size={16} color={colors.text.muted} />
                  </TouchableOpacity>
                )}
              </View>
            );
          })}
          {odoOpen && <Text style={[s.why, { marginBottom: spacing[3] }]}>Odczyty z tankowań i serwisu poprawiasz, stukając wpis na osi czasu.</Text>}
        </View>
      )}
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary },
  sub: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: 2 },
  card: { backgroundColor: c.ui.in, borderRadius: radius.lg, padding: spacing[4], marginTop: spacing[3] },
  cardRows: { paddingVertical: 0 },
  yearHead: { paddingTop: spacing[3] },
  headRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing[2] },
  head: { fontSize: 15, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  headNote: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  headVal: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary, fontVariant: ['tabular-nums'] },
  pair: { flexDirection: 'row', gap: spacing[3], marginTop: spacing[3] },
  half: { flex: 1, minWidth: 0 },
  halfLab: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.secondary },
  big: { fontSize: 30, fontFamily: 'Inter_900Black', color: c.text.primary, fontVariant: ['tabular-nums'], letterSpacing: -0.5 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing[2], marginTop: spacing[4] },
  barCol: { flex: 1, maxWidth: 56, alignItems: 'center', gap: 4 },
  bar: { width: '100%', borderRadius: 6, backgroundColor: c.ui.dim },
  barNow: { backgroundColor: c.text.secondary },
  barVal: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.primary, fontVariant: ['tabular-nums'] },
  barLab: { fontSize: 11, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  how: { marginTop: spacing[2], marginBottom: -spacing[2], minHeight: 40, justifyContent: 'center' },
  howLab: { flex: 1, fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.secondary },
  row: { minHeight: 48, justifyContent: 'center', paddingVertical: spacing[3] },
  line: { borderBottomWidth: 1, borderBottomColor: c.ui.in2 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  rowLab: { flex: 1, fontSize: 14, fontFamily: 'Inter_600SemiBold', color: c.text.secondary },
  rowVal: { fontSize: 15, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, fontVariant: ['tabular-nums'] },
  up: { transform: [{ rotate: '180deg' }] },
  why: { fontSize: 13, lineHeight: 18, fontFamily: 'Inter_500Medium', color: c.text.secondary, marginTop: spacing[2] },
  mut: { color: c.text.muted },
  off: { color: c.text.muted, textDecorationLine: 'line-through' },
  exp: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], marginTop: spacing[3] },
  expName: { fontSize: 14, fontFamily: 'Inter_600SemiBold', color: c.text.primary },
  expNote: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: 1 },
  expAmt: { fontSize: 14, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, fontVariant: ['tabular-nums'] },
  odo: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], minHeight: 48 },
  odoKm: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary, fontVariant: ['tabular-nums'] },
  odoSrc: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted },
  del: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -spacing[3] },
}));
