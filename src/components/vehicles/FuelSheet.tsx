import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import NumPad from '@/components/design/NumPad';
import { openPicker } from '@/services/picker';
import { Fuel, Check, ChevronDown, ChevronRight, CalendarDays, Link2 } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { logFuelFillUp, logFuelForExistingExpense } from '@/services/vehicleFuelLog';
import { fuelSegments, findLinkableExpense, linkedVehicleExpenseIds, unlinkedFuelExpenses, mainCarId } from '@/utils/vehicleMatch';
import { FUEL_TYPE_LABEL, vehicleUsesFuel, type FuelType, type Vehicle } from '@/types/vehicles';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { useExpensesStore } from '@/store/expensesStore';
import { odometerBounds, odometerProblem, padPress, padText, padValue, resolveOdometer, type PadKey } from '@/utils/padEntry';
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
// 2026-12-25 (user: „nie może być mniejszego przebiegu; litry i cenę i tak trzeba wpisać; za pierwszym stuknięciem tylko
// się podświetla”): zamiast suwaków klawiatura w arkuszu (NumPad) — otwarta od razu na przebiegu, jeden przycisk
// prowadzi przez pola: Dalej → Dalej → Zapisz. Przebieg: wystarczą ostatnie cyfry (`resolveOdometer`), ostatni odczyt
// zawsze widoczny, mniejszego nie da się zapisać. Litry i kwota bez podpowiadanych wartości (cena paliwa się zmienia);
// ostatnia cena litra służy tylko do ostrzeżenia, gdy wychodzi podejrzana.
type Field = 'km' | 'liters' | 'amount';
const FIELDS: Field[] = ['km', 'liters', 'amount'];
const SPEC: Record<Field, { label: string; next: string; miss: string; unit: string; decimals: number; maxInt: number }> = {
  km: { label: 'Przebieg', next: 'Dalej: przebieg', miss: 'Wpisz przebieg', unit: 'km', decimals: 0, maxInt: 7 },
  liters: { label: 'Litry', next: 'Dalej: litry', miss: 'Wpisz litry', unit: 'l', decimals: 2, maxInt: 3 },
  amount: { label: 'Kwota', next: 'Dalej: kwota', miss: 'Wpisz kwotę', unit: 'zł', decimals: 2, maxInt: 4 },
};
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
  const fuelVehicles = useMemo(() => vehicles.filter((v) => vehicleUsesFuel(v)), [vehicles]);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [pickOpen, setPickOpen] = useState(false);
  const [linkOff, setLinkOff] = useState(false);
  const [fromBank, setFromBank] = useState<FuelPrefill | null>(null); // skrót "z banku" wybrany w formularzu
  // świeża wersja z store'a (prop może być sprzed zmiany), z ewentualnie przełączonym pojazdem
  const cur = (pickedId ? fuelVehicles.find((v) => v.id === pickedId) : null) ?? (vehicle ? vehicles.find((v) => v.id === vehicle.id) ?? vehicle : null);
  const pre = prefill?.expenseId ? prefill : fromBank;
  // Wpisany tekst pól; wartości liczone z niego. `fresh` = pole dopiero wybrane → pierwsza cyfra zaczyna od nowa.
  const [text, setText] = useState<Record<Field, string>>({ km: '', liters: '', amount: '' });
  const [active, setActive] = useState<Field>('km');
  const [fresh, setFresh] = useState(true);
  const focus = (f: Field) => { setActive(f); setFresh(true); };
  const [date, setDate] = useState(todayISO());
  const [fuelType, setFuelType] = useState<FuelType | null>(null);
  const [full, setFull] = useState(true); // do pełna (domyślnie) albo dolewka

  useEffect(() => {
    if (!vehicle) return;
    setText({ km: '', liters: '', amount: padText(prefill?.amount, 2) });
    setActive('km'); setFresh(true);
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
  // Ostatni odczyt do dnia tankowania (wpis wsteczny ma własny punkt odniesienia).
  const { lo } = useMemo(() => (cur ? odometerBounds(cur, date) : { lo: null }), [cur, date]);
  const lastSame = useMemo(() => (cur ? [...cur.fuelLog].filter((f) => f.fuelType === effFuel)
    .sort((a, b) => b.date.localeCompare(a.date) || b.odometerKm - a.odometerKm)[0] : undefined), [cur, effFuel]);
  const refPrice = lastSame && lastSame.liters > 0 ? lastSame.amount / lastSame.liters : null;
  const odo = resolveOdometer(text.km, lo?.km ?? null);
  const kmV = odo.km ?? 0, lV = padValue(text.liters) ?? 0, aV = padValue(text.amount) ?? 0;
  const problem = useMemo(() => (cur && kmV > 0 ? odometerProblem(cur, date, kmV) : null), [cur, date, kmV]);
  const done: Record<Field, boolean> = { km: kmV > 0 && !problem, liters: lV > 0, amount: aV > 0 };
  const canSave = !!cur && done.km && done.liters && done.amount;
  const oddPrice = lV > 0 && aV > 0 && refPrice != null && (aV / lV > refPrice * 1.6 || aV / lV < refPrice * 0.6);

  const press = (k: PadKey) => {
    setText((t) => ({ ...t, [active]: padPress(t[active], k, { ...SPEC[active], fresh }) }));
    setFresh(false);
  };
  // Następne nieuzupełnione pole po aktywnym (w kółko); null = brakuje tylko tego, które jest otwarte.
  const i0 = FIELDS.indexOf(active);
  const next = canSave ? null : [1, 2].map((d) => FIELDS[(i0 + d) % 3]).find((f) => !done[f]) ?? null;

  // Płatność, którą już mamy (ta sama kwota, ±1 dzień, z banku/ręczna, jeszcze niepodpięta).
  const linkable = useMemo(() => (pre?.expenseId || !(aV > 0) ? null
    : findLinkableExpense(expenses, { amount: aV, date, linked: linkedVehicleExpenseIds(vehicles), fuel: true })), [pre, aV, date, expenses, vehicles]);
  const link = linkOff ? null : linkable;
  // Świeże (7 dni) tankowania z banku bez litrów — skrót do uzupełnienia zamiast wpisywania kwoty.
  const recentBank = useMemo(() => (pre || !cur ? [] : unlinkedFuelExpenses(cur, expenses, mainCarId(vehicles), 7)).slice(0, 2), [pre, cur, expenses, vehicles]);

  // Podgląd na żywo: cena litra + spalanie odcinka "pełny → pełny" (jak fuelSegments: dolewki od
  // ostatniego pełnego doliczone do litrów). Dolewka nie zamyka odcinka → bez spalania.
  const preview = useMemo(() => {
    if (!cur || problem) return null;
    const price = lV > 0 && aV > 0 ? aV / lV : null;
    if (!full || !(kmV > 0) || !(lV > 0)) return { price, dist: null, cons: null, extra: 0, noAnchor: false };
    const probe = { fuelLog: [...cur.fuelLog, { id: '__new', date, odometerKm: kmV, fuelType: effFuel, liters: lV, amount: aV }] };
    const seg = fuelSegments(probe, effFuel).get('__new');
    const anyFull = cur.fuelLog.some((f) => f.fuelType === effFuel && !f.partial && f.odometerKm < kmV);
    return seg
      ? { price, dist: seg.km, cons: (seg.liters / seg.km) * 100, extra: seg.fills - 1, noAnchor: false }
      : { price, dist: null, cons: null, extra: 0, noAnchor: !anyFull };
  }, [cur, effFuel, kmV, lV, aV, full, date, problem]);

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

  const goOn = () => {
    if (canSave) save();
    else if (next) { haptic.tap(); focus(next); }
  };
  const footer = (
    <View style={{ gap: spacing[2] }}>
      <NumPad onKey={press} onClear={() => setText((t) => ({ ...t, [active]: '' }))} onEnter={goOn} comma={SPEC[active].decimals > 0} />
      <TouchableOpacity style={[s.saveBtn, !canSave && s.nextBtn, !canSave && !next && { opacity: 0.5 }]} onPress={goOn} disabled={!canSave && !next} activeOpacity={0.8}>
        {canSave && <Check size={16} color={colors.bg.primary} />}
        <Text style={[s.saveLabel, !canSave && s.nextLabel]}>
          {canSave ? (pre?.expenseId || link ? 'Uzupełnij tankowanie' : 'Zapisz tankowanie') : next ? SPEC[next].next : problem && active === 'km' ? 'Popraw przebieg' : SPEC[active].miss}
        </Text>
        {!canSave && !!next && <ChevronRight size={16} color={colors.text.primary} />}
      </TouchableOpacity>
    </View>
  );
  const dm = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}`;
  // Linijka pod nazwą pola: co wiemy, a gdy coś nie gra — dlaczego.
  const note: Record<Field, string | null> = {
    km: problem ? (problem.kind === 'low' ? `licznik się nie cofa: ${dm(problem.than.date)} było ${pl(problem.than.km)}` : `za dużo: ${dm(problem.than.date)} było ${pl(problem.than.km)}`)
      : lo && kmV > lo.km ? `+${pl(kmV - lo.km)} km od ostatniego`
      : lo ? `ostatnio ${pl(lo.km)} · wystarczy końcówka` : 'cała liczba z licznika',
    liters: lastSame ? `ostatnio ${pl(lastSame.liters, 2)}` : null,
    amount: lV > 0 && aV > 0 ? (oddPrice ? `${pl(aV / lV, 2)} zł/l? sprawdź litry i kwotę` : `${pl(aV / lV, 2)} zł/l${refPrice ? ` · ostatnio ${pl(refPrice, 2)}` : ''}`)
      : pre?.expenseId && aV > 0 ? 'z banku' : null,
  };
  const bad: Record<Field, boolean> = { km: !!problem, liters: false, amount: oddPrice };
  const kmTxt = (d: string) => d.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

  return (
    <AppBottomSheet visible={!!vehicle} onClose={onClose} footer={footer} maxHeightRatio={0.92}>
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
            setText((t) => ({ ...t, amount: padText(e.amount, 2) })); setDate(e.date.slice(0, 10));
          }}>
          <Link2 size={13} color={colors.accent.orange} />
          <Text style={s.bankTxt} numberOfLines={1}>Z banku: {e.storeName || e.note || 'płatność'} · {zl(e.amount)} · {e.date.slice(8, 10)}.{e.date.slice(5, 7)}</Text>
          <Text style={s.bankAct}>uzupełnij</Text>
        </TouchableOpacity>
      ))}

      <View style={s.fields}>
        {FIELDS.map((f) => {
          const on = active === f, t = text[f];
          const full = f === 'km' ? kmTxt(odo.prefix + t) : t;
          const cutAt = f === 'km' ? kmTxt(odo.prefix + t).length - (odo.prefix ? kmTail(odo.prefix, t) : full.length) : 0;
          return (
            <TouchableOpacity key={f} style={[s.field, on && s.fieldOn]} onPress={() => { haptic.select(); focus(f); }} activeOpacity={0.8}
              accessibilityLabel={`${SPEC[f].label}: ${full || 'puste'}`} accessibilityState={{ selected: on }}>
              <View style={s.fieldLeft}>
                <Text style={[s.fieldLabel, on && { color: colors.text.primary }]}>{SPEC[f].label}</Text>
                {note[f] ? <Text style={[s.fieldNote, bad[f] && { color: colors.accent.red }]} numberOfLines={2}>{note[f]}</Text> : null}
              </View>
              <View style={s.fieldRight}>
                {/* wartość gotowa do zastąpienia (pole wybrane ponownie) = zaznaczona, jak tekst w polu */}
                <Text style={[s.fieldVal, on && fresh && !!t && s.fieldSel]} numberOfLines={1}>
                  {cutAt > 0 ? <Text style={{ color: colors.text.muted }}>{full.slice(0, cutAt)}</Text> : null}{full.slice(cutAt)}
                </Text>
                {on && !(fresh && t) ? <View style={s.caret} /> : null}
                <Text style={s.fieldUnit}>{SPEC[f].unit}</Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      {fuelOptions.length > 1 && (
        <View style={s.chips}>
          {fuelOptions.map((f) => (
            <TouchableOpacity key={f} style={[s.chip, effFuel === f && s.chipOn]} onPress={() => { haptic.select(); setFuelType(f); }} activeOpacity={0.8}>
              <Text style={[s.chipLabel, effFuel === f && s.chipLabelOn]}>{FUEL_TYPE_LABEL[f]}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      <View style={[s.chips, { alignItems: 'center' }]}>
        {[{ l: 'Do pełna', v: true }, { l: 'Dolewka', v: false }].map((o) => (
          <TouchableOpacity key={o.l} style={[s.chip, full === o.v && s.chipOn]} onPress={() => { haptic.select(); setFull(o.v); }} activeOpacity={0.8}
            accessibilityLabel={o.v ? 'Tankowanie do pełna' : 'Dolewka, nie do pełna'}>
            <Text style={[s.chipLabel, full === o.v && s.chipLabelOn]}>{o.l}</Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity style={[s.chip, s.dateChip]} onPress={openDayPicker} activeOpacity={0.8} accessibilityLabel="Zmień datę tankowania">
          <CalendarDays size={13} color={colors.text.secondary} />
          <Text style={s.chipLabel}>{date === todayISO() ? 'Dziś' : date === ymd(new Date(Date.now() - 86400000)) ? 'Wczoraj' : date.split('-').reverse().join('.')}</Text>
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

      {preview && (preview.cons != null || !full || (preview.noAnchor && kmV > 0 && lV > 0)) && (
        <Text style={s.preview}>
          {[
            !full ? 'dolewka — spalanie policzę przy następnym tankowaniu do pełna'
              : preview.cons != null ? `${preview.dist} km od ostatniego pełnego${preview.extra ? ` (+${preview.extra} ${preview.extra === 1 ? 'dolewka' : 'dolewki'})` : ''} → ${preview.cons.toFixed(1).replace('.', ',')} l/100 km`
              : preview.noAnchor && kmV > 0 && lV > 0 ? 'pierwsze do pełna — od niego zacznę liczyć spalanie' : null,
          ].filter(Boolean).join(' · ')}
        </Text>
      )}
    </AppBottomSheet>
  );
}

/** Ile znaków z końca sformatowanej liczby wpisał user (cyfry + spacje między nimi) — reszta to dopisany początek. */
function kmTail(prefix: string, typed: string): number {
  const spaces = Array.from({ length: typed.length }, (_, k) => k).filter((k) => k > 0 && k % 3 === 0).length;
  return prefix ? typed.length + spaces : typed.length;
}

const makeS = themedStyles((c) => StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  title: { flex: 1, fontSize: 17, fontFamily: 'Inter_900Black', color: c.text.primary },
  sub: { fontSize: 11.5, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: 4 },
  fields: { gap: 6, marginTop: spacing[3] },
  field: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], minHeight: 58, paddingHorizontal: spacing[3], paddingVertical: 8, borderRadius: radius.md, backgroundColor: c.ui.in, borderWidth: 1.5, borderColor: 'transparent' },
  fieldOn: { backgroundColor: c.ui.in2, borderColor: c.ui.dim },
  fieldLeft: { flex: 1, gap: 2 },
  fieldLabel: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  fieldNote: { fontSize: 11, lineHeight: 14, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  fieldRight: { flexDirection: 'row', alignItems: 'center' },
  fieldVal: { fontSize: 25, fontFamily: 'Inter_900Black', color: c.text.primary, fontVariant: ['tabular-nums'], borderRadius: 4 },
  fieldSel: { backgroundColor: c.ui.dim },
  fieldUnit: { width: 24, marginLeft: 6, fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.muted },
  caret: { width: 2, height: 24, marginLeft: 2, borderRadius: 1, backgroundColor: c.text.bright },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2], marginTop: spacing[3] },
  chip: { paddingHorizontal: spacing[3], paddingVertical: 7, borderRadius: radius.full, backgroundColor: c.ui.in },
  chipOn: { backgroundColor: c.text.bright },
  dateChip: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipLabel: { fontSize: 11.5, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  chipLabelOn: { color: c.bg.primary },
  preview: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary, marginTop: spacing[3] },
  bankRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing[2], paddingHorizontal: spacing[3], paddingVertical: 8, borderRadius: radius.md, borderWidth: 1, borderColor: c.accent.orange + '55' },
  bankTxt: { flex: 1, fontSize: 11.5, fontFamily: 'Inter_700Bold', color: c.text.primary },
  bankAct: { fontSize: 11.5, fontFamily: 'Inter_800ExtraBold', color: c.accent.orange },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing[3] },
  linkTxt: { flex: 1, fontSize: 11.5, lineHeight: 15, fontFamily: 'Inter_600SemiBold', color: c.accent.green },
  linkBtn: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.sm, borderWidth: 1, borderColor: c.border.default },
  linkBtnTxt: { fontSize: 10.5, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: c.text.bright, borderRadius: radius.md, paddingVertical: spacing[3] },
  nextBtn: { backgroundColor: c.ui.in2 },
  nextLabel: { color: c.text.primary },
  saveLabel: { fontSize: 13, fontFamily: 'Inter_900Black', color: c.bg.primary },
}));
