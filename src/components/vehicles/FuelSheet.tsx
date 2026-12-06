import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import ScrubNumber from '@/components/design/ScrubNumber';
import { openPicker } from '@/services/picker';
import { Fuel, Check, ChevronDown, Link2 } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { logFuelFillUp, logFuelForExistingExpense } from '@/services/vehicleFuelLog';
import { currentOdometer, fuelSegments, findLinkableExpense, linkedVehicleExpenseIds, unlinkedFuelExpenses, mainCarId } from '@/utils/vehicleMatch';
import { FUEL_TYPE_LABEL, vehicleHasFuel, type FuelType, type Vehicle } from '@/types/vehicles';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { useExpensesStore } from '@/store/expensesStore';
import { zl } from '@/utils/money';
import { haptic } from '@/utils/haptics';
import { todayISO, ymd } from '@/utils/date';

// Formularz tankowania jako sheet (2026-11-12, CLAUDE.md zasada 10 — wcześniej
// rozwijany na stałe w karcie ekranu Pojazdy). Dwa tryby:
// - nowe tankowanie → `logFuelFillUp` (tworzy wydatek),
// - `prefill.expenseId` → uzupełnia JUŻ ISTNIEJĄCY wydatek (np. Orlen z banku)
//   o litry/przebieg, bez drugiego wydatku (`logFuelForExistingExpense`).
// 2026-11-29 (user: "przycisk tankowania na kaflu auta; żeby się nie dublowało z powiadomieniami,
// podpisywało pod tag auta; przy kilku autach kliknąć nazwę pojazdu i zmienić"): stuknięcie nazwy =
// wybór pojazdu; gdy płatność o tej kwocie już przyszła z banku, formularz pokazuje "połączę z…" i ją
// uzupełnia zamiast dodawać drugi wydatek; świeże tankowania z banku do uzupełnienia jako skrót.
const ALL_FUELS: FuelType[] = ['benzyna', 'diesel', 'lpg', 'elektryczny'];

export interface FuelPrefill { expenseId?: string; amount?: number; date?: string; label?: string }

const pl = (n: number, d = 0) => n.toLocaleString('pl-PL', { minimumFractionDigits: d, maximumFractionDigits: d });

export default function FuelSheet({ vehicle, prefill, onClose, onSaved }: {
  vehicle: Vehicle | null;
  prefill?: FuelPrefill | null;
  onClose: () => void;
  onSaved?: () => void; // np. AddExpenseModal zamyka się, żeby jego stan nie nadpisał tagów/kwoty
}) {
  const s = makeS();
  const vehicles = useVehiclesStore((st) => st.vehicles);
  const expenses = useExpensesStore((st) => st.expenses);
  const fuelVehicles = useMemo(() => vehicles.filter((v) => vehicleHasFuel(v.kind)), [vehicles]);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [pickOpen, setPickOpen] = useState(false);
  const [linkOff, setLinkOff] = useState(false);
  const [fromBank, setFromBank] = useState<FuelPrefill | null>(null); // skrót "z banku" wybrany w formularzu
  // świeża wersja z store'a (prop może być sprzed zmiany), z ewentualnie przełączonym pojazdem
  const cur = (pickedId ? fuelVehicles.find((v) => v.id === pickedId) : null) ?? (vehicle ? vehicles.find((v) => v.id === vehicle.id) ?? vehicle : null);
  const pre = prefill?.expenseId ? prefill : fromBank;
  // Liczby przesuwane palcem (2026-12-06): null = nieruszone (pokazuje ostatnią wartość przygaszoną).
  const [km, setKm] = useState<number | null>(null);
  const [liters, setLiters] = useState<number | null>(null);
  const [amount, setAmount] = useState<number | null>(null); // null = auto: litry × ostatnia cena litra
  const [date, setDate] = useState(todayISO());
  const [fuelType, setFuelType] = useState<FuelType | null>(null);
  const [full, setFull] = useState(true); // do pełna (domyślnie) albo dolewka

  useEffect(() => {
    if (!vehicle) return;
    setKm(null); setLiters(null);
    setAmount(prefill?.amount ?? null);
    setDate(prefill?.date?.slice(0, 10) ?? todayISO());
    setPickedId(null); setPickOpen(false); setLinkOff(false); setFromBank(null); setFull(true);
  }, [vehicle, prefill]);
  // Domyślnie paliwo z OSTATNIEGO tankowania (auto na LPG+benzynie tankuje
  // zwykle LPG) — dopiero bez historii pierwsze z "co pije". Też po zmianie pojazdu.
  const curId = cur?.id;
  useEffect(() => {
    if (!cur) return;
    const lastFill = [...cur.fuelLog].sort((a, b) => b.date.localeCompare(a.date) || b.odometerKm - a.odometerKm)[0];
    setFuelType(lastFill?.fuelType ?? cur.fuelTypes?.[0] ?? null);
  }, [curId]); // eslint-disable-line react-hooks/exhaustive-deps

  const fuelOptions = cur?.fuelTypes?.length ? cur.fuelTypes : ALL_FUELS;
  const effFuel = fuelType ?? fuelOptions[0];
  const odometer = cur ? currentOdometer(cur) : null;
  // Punkty startu: ostatni przebieg, litry z ostatniego tankowania tego paliwa, jego cena litra.
  const lastSame = useMemo(() => (cur ? [...cur.fuelLog].filter((f) => f.fuelType === effFuel)
    .sort((a, b) => b.date.localeCompare(a.date) || b.odometerKm - a.odometerKm)[0] : undefined), [cur, effFuel]);
  const refPrice = lastSame && lastSame.liters > 0 ? lastSame.amount / lastSame.liters : null;
  // Kwota z banku i cena → litry startują od kwota/cena (zwykle trafia od razu).
  const litersBase = amount != null && refPrice ? Math.round((amount / refPrice) * 100) / 100 : lastSame?.liters ?? 30;
  const kmV = km ?? 0, lV = liters ?? 0;
  const autoAmount = lV > 0 && refPrice ? Math.round(lV * refPrice * 100) / 100 : 0;
  const aV = amount ?? autoAmount;
  const canSave = !!cur && kmV > 0 && lV > 0 && aV > 0;

  // Płatność, którą już mamy (ta sama kwota, ±1 dzień, z banku/ręczna, jeszcze niepodpięta).
  const linkable = useMemo(() => (pre?.expenseId || !(aV > 0) ? null
    : findLinkableExpense(expenses, { amount: aV, date, linked: linkedVehicleExpenseIds(vehicles), fuel: true })), [pre, aV, date, expenses, vehicles]);
  const link = linkOff ? null : linkable;
  // Świeże (7 dni) tankowania z banku bez litrów — skrót do uzupełnienia zamiast wpisywania kwoty.
  const recentBank = useMemo(() => (pre || !cur ? [] : unlinkedFuelExpenses(cur, expenses, mainCarId(vehicles), 7)).slice(0, 2), [pre, cur, expenses, vehicles]);

  // Podgląd na żywo: cena litra + spalanie odcinka "pełny → pełny" (jak fuelSegments: dolewki od
  // ostatniego pełnego doliczone do litrów). Dolewka nie zamyka odcinka → bez spalania.
  const preview = useMemo(() => {
    if (!cur) return null;
    const price = lV > 0 && aV > 0 ? aV / lV : null;
    if (!full || !(kmV > 0) || !(lV > 0)) return { price, dist: null, cons: null, extra: 0, noAnchor: false };
    const probe = { fuelLog: [...cur.fuelLog, { id: '__new', date, odometerKm: kmV, fuelType: effFuel, liters: lV, amount: aV }] };
    const seg = fuelSegments(probe, effFuel).get('__new');
    const anyFull = cur.fuelLog.some((f) => f.fuelType === effFuel && !f.partial && f.odometerKm < kmV);
    return seg
      ? { price, dist: seg.km, cons: (seg.liters / seg.km) * 100, extra: seg.fills - 1, noAnchor: false }
      : { price, dist: null, cons: null, extra: 0, noAnchor: !anyFull };
  }, [cur, effFuel, kmV, lV, aV, full, date]);

  const save = () => {
    if (!cur || !canSave) return;
    haptic.success();
    const input = { date, odometerKm: kmV, fuelType: effFuel, liters: lV, amount: aV, ...(full ? {} : { partial: true }) };
    const existingId = pre?.expenseId ?? link?.id;
    if (existingId) logFuelForExistingExpense(cur.id, existingId, input);
    else logFuelFillUp(cur.id, input);
    onClose();
    onSaved?.();
  };

  const openDayPicker = () => {
    haptic.tap();
    openPicker({
      value: new Date(`${date}T12:00:00`), mode: 'date',
      onChange: (ev, sel) => { if (ev.type === 'set' && sel) setDate(ymd(sel)); },
    });
  };

  const footer = (
    <TouchableOpacity style={[s.saveBtn, !canSave && { opacity: 0.4 }]} onPress={save} disabled={!canSave} activeOpacity={0.8}>
      <Check size={16} color={colors.bg.primary} />
      <Text style={s.saveLabel}>{pre?.expenseId || link ? 'Uzupełnij tankowanie' : 'Zapisz tankowanie'}</Text>
    </TouchableOpacity>
  );

  return (
    <AppBottomSheet visible={!!vehicle} onClose={onClose} footer={footer}>
      <TouchableOpacity style={s.head} disabled={fuelVehicles.length < 2} onPress={() => { haptic.tap(); setPickOpen((o) => !o); }}
        activeOpacity={0.7} accessibilityLabel="Zmień pojazd">
        <Fuel size={16} color={colors.text.secondary} />
        <Text style={s.title} numberOfLines={1}>Tankowanie · {cur?.name}</Text>
        {fuelVehicles.length > 1 && <ChevronDown size={16} color={colors.text.secondary} />}
      </TouchableOpacity>
      {pickOpen && (
        <View style={s.chips}>
          {fuelVehicles.map((v) => (
            <TouchableOpacity key={v.id} style={[s.chip, v.id === cur?.id && s.chipOn]} onPress={() => { haptic.select(); setPickedId(v.id); setPickOpen(false); }} activeOpacity={0.8}>
              <Text style={[s.chipLabel, v.id === cur?.id && s.chipLabelOn]}>{v.name}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
      {pre?.label ? <Text style={s.sub} numberOfLines={1}>{pre.label}</Text> : null}
      {recentBank.map((e) => (
        <TouchableOpacity key={e.id} style={s.bankRow} activeOpacity={0.8}
          onPress={() => {
            haptic.tap();
            setFromBank({ expenseId: e.id, amount: e.amount, date: e.date, label: `Uzupełniasz: ${e.storeName || e.note || 'płatność'} · ${zl(e.amount)} · ${e.date.slice(8, 10)}.${e.date.slice(5, 7)}` });
            setAmount(e.amount); setDate(e.date.slice(0, 10));
          }}>
          <Link2 size={13} color={colors.accent.orange} />
          <Text style={s.bankTxt} numberOfLines={1}>Z banku: {e.storeName || e.note || 'płatność'} · {zl(e.amount)} · {e.date.slice(8, 10)}.{e.date.slice(5, 7)}</Text>
          <Text style={s.bankAct}>uzupełnij</Text>
        </TouchableOpacity>
      ))}

      <ScrubNumber
        label="Przebieg" unit="km" value={km} base={odometer ?? 0} onChange={setKm} step={1} pxPerStep={4} maxBoost={25}
        sub={odometer != null && kmV > odometer ? `+${pl(kmV - odometer)} km od ostatniego` : null}
        hint={odometer != null ? 'ostatni odczyt · przeciągnij w prawo' : 'przeciągnij albo stuknij'}
      />
      <ScrubNumber
        label="Litry" unit="l" value={liters} base={litersBase} onChange={setLiters} step={0.01} decimals={2} pxPerStep={2} maxBoost={30}
        sub={lastSame ? `ostatnio ${pl(lastSame.liters, 2)} l` : null}
        hint={amount != null && refPrice ? `z kwoty ÷ ${pl(refPrice, 2)} zł/l · stuknij = zgadza się` : lastSame ? 'jak ostatnio · przeciągnij albo stuknij' : 'przeciągnij albo stuknij'}
      />
      <ScrubNumber
        label="Kwota" unit="zł" value={amount ?? (autoAmount > 0 ? autoAmount : null)} base={lastSame?.amount ?? 0} onChange={setAmount} step={0.01} decimals={2} pxPerStep={2} maxBoost={30}
        sub={amount == null ? (refPrice ? `auto · litry × ${pl(refPrice, 2)} zł/l` : null) : lV > 0 ? `${pl(aV / lV, 2)} zł/l` : null}
        hint={refPrice ? 'policzę z litrów' : 'przeciągnij albo stuknij'}
      />
      {odometer != null && kmV > 0 && kmV < odometer && (
        <Text style={s.warn}>Mniej niż ostatni odczyt ({odometer.toLocaleString('pl-PL')} km) — literówka?</Text>
      )}

      {fuelOptions.length > 1 && (
        <View style={s.chips}>
          {fuelOptions.map((f) => (
            <TouchableOpacity key={f} style={[s.chip, effFuel === f && s.chipOn]} onPress={() => { haptic.select(); setFuelType(f); }} activeOpacity={0.8}>
              <Text style={[s.chipLabel, effFuel === f && s.chipLabelOn]}>{FUEL_TYPE_LABEL[f]}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      <View style={s.chips}>
        {[{ l: 'Do pełna', v: true }, { l: 'Dolewka', v: false }].map((o) => (
          <TouchableOpacity key={o.l} style={[s.chip, full === o.v && s.chipOn]} onPress={() => { haptic.select(); setFull(o.v); }} activeOpacity={0.8}
            accessibilityLabel={o.v ? 'Tankowanie do pełna' : 'Dolewka, nie do pełna'}>
            <Text style={[s.chipLabel, full === o.v && s.chipLabelOn]}>{o.l}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={s.chips}>
        {[{ l: 'Dziś', v: todayISO() }, { l: 'Wczoraj', v: ymd(new Date(Date.now() - 86400000)) }].map((o) => (
          <TouchableOpacity key={o.l} style={[s.chip, date === o.v && s.chipOn]} onPress={() => { haptic.select(); setDate(o.v); }} activeOpacity={0.8}>
            <Text style={[s.chipLabel, date === o.v && s.chipLabelOn]}>{o.l}</Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity style={[s.chip, date !== todayISO() && date !== ymd(new Date(Date.now() - 86400000)) && s.chipOn]} onPress={openDayPicker} activeOpacity={0.8}>
          <Text style={[s.chipLabel, date !== todayISO() && date !== ymd(new Date(Date.now() - 86400000)) && s.chipLabelOn]}>{date.split('-').reverse().join('.')}</Text>
        </TouchableOpacity>
      </View>

      {linkable && (
        <View style={s.linkRow}>
          <Link2 size={13} color={link ? colors.accent.green : colors.text.muted} />
          <Text style={[s.linkTxt, !link && { color: colors.text.muted, textDecorationLine: 'line-through' }]} numberOfLines={2}>
            Ta płatność już jest: {linkable.storeName || linkable.note || 'wydatek'} · {zl(linkable.amount)} · {linkable.date.slice(8, 10)}.{linkable.date.slice(5, 7)} — uzupełnię ją, bez drugiego wydatku
          </Text>
          <TouchableOpacity onPress={() => { haptic.tap(); setLinkOff((o) => !o); }} hitSlop={8} style={s.linkBtn}>
            <Text style={s.linkBtnTxt}>{link ? 'to inna' : 'połącz'}</Text>
          </TouchableOpacity>
        </View>
      )}

      {preview && (
        <Text style={s.preview}>
          {[
            preview.price != null ? `${preview.price.toFixed(2).replace('.', ',')} zł/l` : null,
            !full ? 'dolewka — spalanie policzę przy następnym tankowaniu do pełna'
              : preview.cons != null ? `${preview.dist} km od ostatniego pełnego${preview.extra ? ` (+${preview.extra} ${preview.extra === 1 ? 'dolewka' : 'dolewki'})` : ''} → ${preview.cons.toFixed(1).replace('.', ',')} l/100 km`
              : preview.noAnchor && kmV > 0 && lV > 0 ? 'pierwsze do pełna — od niego zacznę liczyć spalanie' : null,
          ].filter(Boolean).join(' · ')}
        </Text>
      )}
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  title: { flex: 1, fontSize: 17, fontFamily: 'Inter_900Black', color: c.text.primary },
  sub: { fontSize: 11.5, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: 4 },
  grid: { flexDirection: 'row', gap: spacing[2], marginTop: spacing[3] },
  cell: { flex: 1 },
  label: { fontSize: 10.5, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: {
    marginTop: 6, borderWidth: 1, borderColor: c.border.default, borderRadius: radius.md,
    paddingHorizontal: spacing[3], paddingVertical: spacing[2], fontSize: 15, fontFamily: 'Inter_800ExtraBold', color: c.text.primary,
  },
  warn: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.accent.red, marginTop: spacing[1] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2], marginTop: spacing[3] },
  chip: { paddingHorizontal: spacing[3], paddingVertical: 7, borderRadius: radius.full, borderWidth: 1, borderColor: c.border.default, backgroundColor: c.bg.elevated },
  chipOn: { backgroundColor: c.text.bright, borderColor: c.text.bright },
  chipLabel: { fontSize: 11.5, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  chipLabelOn: { color: c.bg.primary },
  preview: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.accent.green, marginTop: spacing[3] },
  bankRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing[2], paddingHorizontal: spacing[3], paddingVertical: 8, borderRadius: radius.md, borderWidth: 1, borderColor: c.accent.orange + '55' },
  bankTxt: { flex: 1, fontSize: 11.5, fontFamily: 'Inter_700Bold', color: c.text.primary },
  bankAct: { fontSize: 11.5, fontFamily: 'Inter_800ExtraBold', color: c.accent.orange },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing[3] },
  linkTxt: { flex: 1, fontSize: 11.5, lineHeight: 15, fontFamily: 'Inter_600SemiBold', color: c.accent.green },
  linkBtn: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.sm, borderWidth: 1, borderColor: c.border.default },
  linkBtnTxt: { fontSize: 10.5, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: c.text.bright, borderRadius: radius.md, paddingVertical: spacing[3] },
  saveLabel: { fontSize: 13, fontFamily: 'Inter_900Black', color: c.bg.primary },
}));
