import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput } from 'react-native';
import { Check, CalendarDays, Link2, ShieldCheck, ClipboardCheck, Droplet, Plus, Trash2 } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { openPicker } from '@/services/picker';
import { logMaintenance, editMaintenance, deleteMaintenanceEntry } from '@/services/vehicleFuelLog';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { useExpensesStore } from '@/store/expensesStore';
import { MAINT_KIND_LABEL, type MaintKind, type Vehicle, type VehicleMaintenance } from '@/types/vehicles';
import {
  latestOfKind, renewMaintenance, odometerOf, kmPerMonthOf, maintenanceDue, toneOf, daysText, oilPartOptions, lastPartDate, OIL_DEFAULT_KM, OIL_DEFAULT_MONTHS,
} from '@/utils/vehicleDeadlines';
import { findLinkableExpense, linkedVehicleExpenseIds } from '@/utils/vehicleMatch';
import { addMonthsClipped, ymdLocal } from '@/utils/dateMath';
import { haptic } from '@/utils/haptics';
import { todayISO } from '@/utils/date';
import { zl } from '@/utils/money';

// Terminy auta (2026-11-29, user: "do kiedy jest przegląd — kiedy był robiony i do kiedy; tak samo OC
// z przypomnieniami; wymiany oleju"). Jedno okno na rodzaj:
//   przegląd: zrobiony + ważny do (rok / 2 / 3 lata albo data z dowodu),
//   OC: od + do (domyślnie rok minus dzień),
//   olej: kiedy + przy jakim przebiegu + co ile km / miesięcy (co pierwsze; gotowe albo własne), jaki olej
//   i filtr, co jeszcze wymieniono przy okazji (filtry: oleju, powietrza, kabinowy… + własne, z datą ostatniej).
// Układ (2026-11-29, user: "nie rozstrzelaj, zbite jak paragony — w kapsułkach, klikam albo wpisuję"):
// wszystko w kapsułkach jak data w formularzu wydatku; podpowiedzi (10/15/20 tys.) tylko pod aktywną kapsułką.
// Koszt opcjonalny → wydatek z tagiem auta (albo podpięcie płatności, która już przyszła z banku —
// services/vehicleFuelLog.ts logMaintenance). Domyślnie NOWY wpis (odnowienie — historia zostaje);
// "Popraw obecny" zmienia ostatni wpis (literówka w dacie).

const KM_PRESETS = [10000, 15000, 20000, 30000];
const MONTH_PRESETS = [6, 12, 24];
const ICON: Record<MaintKind, typeof ShieldCheck> = { przeglad: ClipboardCheck, oc: ShieldCheck, olej: Droplet };
const num = (t: string) => parseFloat(t.replace(/\s/g, '').replace(',', '.'));
const fmt = (ymd: string) => `${ymd.slice(8, 10)}.${ymd.slice(5, 7)}.${ymd.slice(0, 4)}`;
const parse = (ymd: string) => { const [y, m, d] = ymd.split('-').map(Number); return new Date(y, m - 1, d); };
const plusMonths = (ymd: string, months: number, minusDay = false) => {
  const d = addMonthsClipped(parse(ymd), months);
  if (minusDay) d.setDate(d.getDate() - 1);
  return ymdLocal(d);
};

/** Kapsułka z datą (jak data w paragonie): "od 11.12.2025" — stuknięcie otwiera kalendarz. */
function DatePill({ label, value, onChange, flex }: { label: string; value: string; onChange: (v: string) => void; flex?: boolean }) {
  const s = makeS();
  return (
    <TouchableOpacity style={[s.pill, flex && { flex: 1 }]} activeOpacity={0.7} accessibilityLabel={label}
      onPress={() => {
        haptic.tap();
        openPicker({ value: parse(value), mode: 'date', title: label, onChange: (ev, sel) => { if (ev.type === 'set' && sel) onChange(ymdLocal(sel)); } });
      }}>
      <CalendarDays size={13} color={colors.text.muted} />
      <Text style={s.pillPre}>{label.toLowerCase()}</Text>
      <Text style={s.pillVal}>{fmt(value)}</Text>
    </TouchableOpacity>
  );
}

/** Kapsułka do wpisania z klawiatury: "co [15000] km". `onFocus` = pokaż podpowiedzi pod spodem. */
function InputPill({ pre, suf, value, onChange, placeholder, numeric, flex, onFocus, onBlur, label, caps }: {
  pre: string; suf?: string; value: string; onChange: (t: string) => void; placeholder?: string; numeric?: boolean; flex?: boolean;
  onFocus?: () => void; onBlur?: () => void; label?: string; caps?: boolean;
}) {
  const s = makeS();
  return (
    <View style={[s.pill, flex && { flex: 1 }]}>
      <Text style={s.pillPre}>{pre}</Text>
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={colors.text.muted}
        keyboardType={numeric ? 'decimal-pad' : 'default'} autoCapitalize={caps ? 'characters' : 'sentences'}
        onFocus={onFocus} onBlur={onBlur} accessibilityLabel={label ?? pre}
        style={[s.pillInput, flex && { flex: 1 }]} selectTextOnFocus={numeric} />
      {suf ? <Text style={s.pillPre}>{suf}</Text> : null}
    </View>
  );
}

/** Małe podpowiedzi pod kapsułką (stuknięcie = wpisz tę wartość). */
function Hints<T extends string | number>({ options, value, onPick }: { options: { v: T; l: string }[]; value: T | null; onPick: (v: T) => void }) {
  const s = makeS();
  return (
    <View style={s.hints}>
      {options.map((o) => (
        <TouchableOpacity key={String(o.v)} style={[s.hint1, value === o.v && s.chipOn]} onPress={() => { haptic.tap(); onPick(o.v); }} activeOpacity={0.8}>
          <Text style={[s.hintTxt, value === o.v && s.chipLabelOn]}>{o.l}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

export default function DeadlineSheet({ vehicle, kind, editEntry, onClose }: {
  vehicle: Vehicle | null;
  kind: MaintKind | null;
  /** wpis do poprawienia (np. stuknięty w historii); bez = nowe odnowienie */
  editEntry?: VehicleMaintenance | null;
  onClose: () => void;
}) {
  const s = makeS();
  const vehicles = useVehiclesStore((st) => st.vehicles);
  const expenses = useExpensesStore((st) => st.expenses);
  const v = vehicle ? vehicles.find((x) => x.id === vehicle.id) ?? vehicle : null;
  const latest = v && kind ? latestOfKind(v, kind) : null;
  const [editing, setEditing] = useState(false);
  const [date, setDate] = useState(todayISO());
  const [due, setDue] = useState(todayISO());
  const [odo, setOdo] = useState('');
  const [kmText, setKmText] = useState(String(OIL_DEFAULT_KM));     // co ile km (wpisane albo z podpowiedzi)
  const [monthsText, setMonthsText] = useState(String(OIL_DEFAULT_MONTHS));
  const [focus, setFocus] = useState<'km' | 'mo' | null>(null);    // która kapsułka pokazuje podpowiedzi
  const [dueTouched, setDueTouched] = useState(false);             // "do" zmienione ręcznie W TYM oknie — zmiana "od" go nie rusza
  const [oil, setOil] = useState('');
  const [filter, setFilter] = useState('');
  const [parts, setParts] = useState<string[]>([]);
  const [newPart, setNewPart] = useState('');
  const [cost, setCost] = useState('');
  const [linkOff, setLinkOff] = useState(false);

  const target = editEntry ?? (editing ? latest : null); // wpis poprawiany (null = nowy)
  const open = !!v && !!kind;

  // Wartości startowe: poprawiany wpis 1:1, nowy = odnowienie ostatniego, pierwszy = sensowne domyślne.
  useEffect(() => {
    if (!v || !kind) return;
    const today = todayISO();
    const odometer = odometerOf(v);
    const base: Partial<VehicleMaintenance> = target
      ?? (latest ? renewMaintenance(latest, today, odometer) : { date: today });
    const d0 = (base.date ?? today).slice(0, 10);
    setDate(d0);
    setDue(base.dueDate?.slice(0, 10) ?? (kind === 'oc' ? plusMonths(d0, 12, true) : plusMonths(d0, 12)));
    setOdo(base.odometerKm != null ? String(base.odometerKm) : odometer != null ? String(odometer) : '');
    setKmText(String(base.intervalKm ?? OIL_DEFAULT_KM));
    setMonthsText(String(base.intervalMonths ?? OIL_DEFAULT_MONTHS));
    setFocus(null); setDueTouched(false);
    setOil(base.oil ?? ''); setFilter(base.filter ?? '');
    setParts(base.parts ?? (kind === 'olej' ? ['Filtr oleju'] : [])); setNewPart('');
    setCost(target?.cost ? String(target.cost).replace('.', ',') : '');
    setLinkOff(false);
  }, [v?.id, kind, target?.id, open]); // eslint-disable-line react-hooks/exhaustive-deps
  // Tryb przy otwarciu: ZAWSZE najpierw to, co zapisane ("Popraw obecny"), także po terminie (2026-11-29,
  // user: "dałem poprawkę na 29.09.2025, a po zapisie pokazuje 29.11.2026 i nie ma filtrów" — wpis był
  // zapisany dobrze, ale przeterminowany olej otwierał się od razu jako pusta "Nowa wymiana" z dzisiejszą
  // datą). Nowy wpis = świadomie stuknięte "Nowa …"; po terminie podpowiada to linijka nad polami.
  useEffect(() => {
    if (!open || !v || !kind) { setEditing(false); return; }
    setEditing(!!latestOfKind(v, kind));
  }, [open, v?.id, kind]); // eslint-disable-line react-hooks/exhaustive-deps

  const costV = num(cost);
  const linkable = useMemo(() => (!(costV > 0) || target?.expenseId ? null
    : findLinkableExpense(expenses, { amount: costV, date, linked: linkedVehicleExpenseIds(vehicles) })), [costV, date, expenses, vehicles, target]);
  const link = linkOff ? null : linkable;

  const latestDue = useMemo(() => (v && latest ? maintenanceDue(latest, { odometer: odometerOf(v), kmPerMonth: kmPerMonthOf(v) }) : null), [v, latest]);
  const latestTone = latestDue ? toneOf(latestDue) : null;
  const odoV = num(odo);
  const everyKm = Math.round(num(kmText)), everyMonths = Math.round(num(monthsText));
  const valid = kind !== 'olej' ? due > date : everyKm > 0 && everyMonths > 0;
  /** zmiana "od"/"zrobiony": "do" idzie za nią tylko, póki nie było ustawione ręcznie */
  // Zmiana "od"/"zrobiony" przesuwa "do" o ten sam okres co dotąd (2026-11-29, user: "poprawka z 2025 na 2026
  // przeglądu się nie zaczytuje" — w poprawce "do" zostawało stare, więc przegląd dalej był po terminie).
  // Nie rusza "do", jeśli w tym oknie ustawiono je ręcznie.
  const setStart = (d: string) => {
    setDate(d);
    if (dueTouched) return;
    const span = Math.max(1, Math.round((parse(due).getTime() - parse(date).getTime()) / (86400000 * 30.44))) || 12;
    setDue(kind === 'oc' ? plusMonths(d, span, true) : plusMonths(d, span));
  };
  const setEnd = (d: string) => { setDue(d); setDueTouched(true); };
  const partOpts = useMemo(() => {
    if (!v) return [];
    const opts = oilPartOptions(v);
    for (const p of parts) if (!opts.includes(p)) opts.push(p); // własna dodana teraz
    return opts;
  }, [v, parts]);
  const togglePart = (p: string) => { haptic.tap(); setParts((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p])); };
  const addPart = () => {
    const p = newPart.trim();
    if (!p) return;
    haptic.tap();
    setParts((cur) => (cur.some((x) => x.toLowerCase() === p.toLowerCase()) ? cur : [...cur, p]));
    setNewPart('');
  };

  const save = () => {
    if (!v || !kind || !valid) return;
    haptic.success();
    const entry: Omit<VehicleMaintenance, 'id'> = kind === 'olej'
      ? {
        label: MAINT_KIND_LABEL.olej, kind, date, intervalKm: everyKm, intervalMonths: everyMonths, ...(odoV > 0 ? { odometerKm: odoV } : {}),
        oil: oil.trim() || undefined, filter: filter.trim() || undefined, parts,
      }
      : { label: MAINT_KIND_LABEL[kind], kind, date, dueDate: due };
    const money = { cost: costV > 0 ? costV : undefined, linkExpenseId: link?.id ?? null };
    if (target) editMaintenance(v.id, target.id, { ...entry, label: target.label }, money);
    else logMaintenance(v.id, entry, money);
    onClose();
  };

  const Icon = kind ? ICON[kind] : ShieldCheck;
  const footer = (
    <TouchableOpacity style={[s.saveBtn, !valid && { opacity: 0.4 }]} onPress={save} disabled={!valid} activeOpacity={0.8}>
      <Check size={16} color={colors.bg.primary} />
      <Text style={s.saveLabel}>{target ? 'Zapisz poprawkę' : kind === 'oc' ? 'Zapisz polisę' : kind === 'olej' ? 'Zapisz wymianę' : 'Zapisz przegląd'}</Text>
    </TouchableOpacity>
  );

  return (
    <AppBottomSheet visible={open} onClose={onClose} footer={footer}>
      <View style={s.head}>
        <Icon size={16} color={colors.text.secondary} />
        <Text style={s.title} numberOfLines={1}>{kind ? MAINT_KIND_LABEL[kind] : ''} · {v?.name}</Text>
      </View>
      {latest && !editEntry && (
        <View style={s.seg}>
          {(['fix', 'new'] as const).map((m) => {
            const on = (m === 'fix') === editing;
            const l = m === 'fix' ? 'Popraw obecny' : kind === 'oc' ? 'Nowa polisa' : kind === 'olej' ? 'Nowa wymiana' : 'Nowy przegląd';
            return (
              <TouchableOpacity key={m} style={[s.segBtn, on && s.segOn]} onPress={() => { haptic.tap(); setEditing(m === 'fix'); }} activeOpacity={0.8}>
                <Text style={[s.segTxt, on && s.segTxtOn]}>{l}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {latestTone && editing && !editEntry && (latestTone === 'late' || latestTone === 'soon') && (
        <Text style={[s.status, { color: latestTone === 'late' ? colors.accent.red : colors.accent.orange }]}>
          {latestTone === 'late' ? 'Termin minął' : 'Termin się zbliża'}{latestDue?.dueDate ? ` (${fmt(latestDue.dueDate)})` : ''}.
          {' '}Jeśli już {kind === 'oc' ? 'masz nową polisę' : 'zrobione'}, stuknij „{kind === 'oc' ? 'Nowa polisa' : kind === 'olej' ? 'Nowa wymiana' : 'Nowy przegląd'}”.
        </Text>
      )}

      {kind === 'oc' && (
        <View style={s.row}>
          <DatePill label="Od" value={date} onChange={setStart} flex />
          <DatePill label="Do" value={due} onChange={setEnd} flex />
        </View>
      )}

      {kind === 'przeglad' && (
        <>
          <View style={s.row}>
            <DatePill label="Zrobiony" value={date} onChange={setStart} flex />
            <DatePill label="Ważny do" value={due} onChange={setEnd} flex />
          </View>
          <Hints options={[{ v: 12, l: 'na rok' }, { v: 24, l: '2 lata' }, { v: 36, l: '3 lata' }]}
            value={[12, 24, 36].find((m) => plusMonths(date, m) === due) ?? null} onPick={(m) => setEnd(plusMonths(date, m))} />
        </>
      )}

      {kind === 'olej' && (
        <>
          <View style={s.row}>
            <DatePill label="Wymieniony" value={date} onChange={setDate} />
            <InputPill pre="przy" suf="km" value={odo} onChange={setOdo} placeholder="przebieg" numeric flex label="Przy przebiegu" />
          </View>
          <View style={s.row}>
            <InputPill pre="co" suf="km" value={kmText} onChange={setKmText} numeric flex label="Co ile km"
              onFocus={() => setFocus('km')} onBlur={() => setTimeout(() => setFocus((f) => (f === 'km' ? null : f)), 250)} />
            <InputPill pre="lub co" suf="mies." value={monthsText} onChange={setMonthsText} numeric flex label="Co ile miesięcy"
              onFocus={() => setFocus('mo')} onBlur={() => setTimeout(() => setFocus((f) => (f === 'mo' ? null : f)), 250)} />
          </View>
          {focus === 'km' && <Hints options={KM_PRESETS.map((k) => ({ v: k, l: `${k / 1000} tys.` }))} value={everyKm} onPick={(k) => setKmText(String(k))} />}
          {focus === 'mo' && <Hints options={MONTH_PRESETS.map((m) => ({ v: m, l: `${m} mies.` }))} value={everyMonths} onPick={(m) => setMonthsText(String(m))} />}
          <View style={s.row}>
            <InputPill pre="olej" value={oil} onChange={setOil} placeholder="np. 5W-30" flex label="Olej" />
            <InputPill pre="filtr" value={filter} onChange={setFilter} placeholder="model" flex label="Filtr oleju" caps />
          </View>
          <Text style={s.sect}>Przy okazji</Text>
          <View style={s.hints}>
            {partOpts.map((p) => {
              const on = parts.includes(p);
              const last = v ? lastPartDate(v, p, target?.id) : null;
              return (
                <TouchableOpacity key={p} style={[s.hint1, on && s.chipOn]} onPress={() => togglePart(p)} activeOpacity={0.8} accessibilityLabel={`Część: ${p}`}>
                  <Text style={[s.hintTxt, on && s.chipLabelOn]}>{p}{last ? <Text style={[s.hintDate, on && s.chipLabelOn]}>{` ${last.slice(5, 7)}.${last.slice(2, 4)}`}</Text> : null}</Text>
                </TouchableOpacity>
              );
            })}
            <View style={[s.hint1, s.addPill]}>
              <Plus size={12} color={colors.text.muted} />
              <TextInput value={newPart} onChangeText={setNewPart} onSubmitEditing={addPart} onBlur={addPart} placeholder="inne" placeholderTextColor={colors.text.muted}
                style={s.addInput} returnKeyType="done" accessibilityLabel="Dodaj część" />
            </View>
          </View>
        </>
      )}

      <View style={s.row}>
        <InputPill pre="koszt" suf="zł" value={cost} onChange={setCost} placeholder="opcjonalnie" numeric flex label="Koszt" />
      </View>
      {linkable && (
        <View style={s.linkRow}>
          <Link2 size={13} color={link ? colors.accent.green : colors.text.muted} />
          <Text style={[s.linkTxt, !link && { color: colors.text.muted, textDecorationLine: 'line-through' }]} numberOfLines={2}>
            Ta płatność już jest: {linkable.storeName || linkable.note || 'wydatek'} · {zl(linkable.amount)} — podepnę ją, bez drugiego wydatku
          </Text>
          <TouchableOpacity onPress={() => { haptic.tap(); setLinkOff((o) => !o); }} hitSlop={8} style={s.linkBtn}>
            <Text style={s.linkBtnTxt}>{link ? 'to inna' : 'połącz'}</Text>
          </TouchableOpacity>
        </View>
      )}
      <Text style={s.note}>{kind === 'olej' ? 'Termin z przebiegu i tego, ile jeździsz; przypomnę tydzień przed.' : 'Przypomnę 14 i 2 dni przed terminem.'}{kind === 'olej' ? ' Przy częściach: data ostatniej wymiany.' : ''}</Text>
      {/* Błędny wpis (np. przypadkiem zapisana "nowa" z dzisiejszą datą) — usunięcie z "Cofnij";
          wtedy obecny staje się poprzedni wpis. */}
      {target && v && (
        <TouchableOpacity style={s.delBtn} onPress={() => { haptic.medium(); deleteMaintenanceEntry(v.id, target.id); onClose(); }} hitSlop={6} accessibilityLabel="Usuń ten wpis">
          <Trash2 size={13} color={colors.accent.red} />
          <Text style={s.delTxt}>Usuń ten wpis ({fmt(target.date.slice(0, 10))})</Text>
        </TouchableOpacity>
      )}
      {!valid && <Text style={s.warn}>Data końca musi być po dacie początku.</Text>}
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  title: { flex: 1, fontSize: 17, fontFamily: 'Inter_900Black', color: c.text.primary },
  seg: { flexDirection: 'row', marginTop: spacing[3], padding: 3, borderRadius: radius.md, backgroundColor: c.bg.primary, gap: 3 },
  segBtn: { flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: radius.sm },
  segOn: { backgroundColor: c.bg.elevated },
  segTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted },
  segTxtOn: { color: c.text.primary },
  row: { flexDirection: 'row', gap: spacing[2], marginTop: spacing[2] },
  // kapsułki jak data w formularzu wydatku (addExpenseStyles.ts datePill)
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, minHeight: 40, borderRadius: radius.md, borderWidth: 1, borderColor: c.border.default, backgroundColor: c.bg.card },
  pillPre: { fontSize: 11.5, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  pillVal: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, fontVariant: ['tabular-nums'] },
  pillInput: { minWidth: 30, paddingVertical: 8, fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, fontVariant: ['tabular-nums'] },
  hints: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing[2] },
  hint1: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.full, borderWidth: 1, borderColor: c.border.default, backgroundColor: c.bg.elevated },
  hintTxt: { fontSize: 11.5, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  hintDate: { fontSize: 10, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  chipOn: { backgroundColor: c.text.bright, borderColor: c.text.bright },
  chipLabelOn: { color: c.bg.primary },
  addPill: { paddingVertical: 0, minWidth: 70, maxWidth: 150 },
  addInput: { minWidth: 44, paddingVertical: 5, fontSize: 11.5, fontFamily: 'Inter_700Bold', color: c.text.primary },
  sect: { fontSize: 10.5, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.5, marginTop: spacing[3] },
  delBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: spacing[3], paddingVertical: 4 },
  delTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.accent.red },
  status: { fontSize: 11.5, lineHeight: 15, fontFamily: 'Inter_700Bold', marginTop: spacing[2] },
  note: { fontSize: 10.5, lineHeight: 14, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: spacing[2] },
  warn: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.accent.red, marginTop: spacing[2] },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing[2] },
  linkTxt: { flex: 1, fontSize: 11.5, lineHeight: 15, fontFamily: 'Inter_600SemiBold', color: c.accent.green },
  linkBtn: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.sm, borderWidth: 1, borderColor: c.border.default },
  linkBtnTxt: { fontSize: 10.5, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: c.text.bright, borderRadius: radius.md, paddingVertical: spacing[3] },
  saveLabel: { fontSize: 13, fontFamily: 'Inter_900Black', color: c.bg.primary },
}));
