import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput } from 'react-native';
import { Check, CalendarDays, Link2, ShieldCheck, ClipboardCheck, Droplet } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { openPicker } from '@/services/picker';
import { logMaintenance, editMaintenance } from '@/services/vehicleFuelLog';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { useExpensesStore } from '@/store/expensesStore';
import { MAINT_KIND_LABEL, type MaintKind, type Vehicle, type VehicleMaintenance } from '@/types/vehicles';
import {
  latestOfKind, renewMaintenance, odometerOf, OIL_DEFAULT_KM, OIL_DEFAULT_MONTHS,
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
//   olej: kiedy + przy jakim przebiegu + co ile km / miesięcy (co pierwsze).
// Koszt opcjonalny → wydatek z tagiem auta (albo podpięcie płatności, która już przyszła z banku —
// services/vehicleFuelLog.ts logMaintenance). Domyślnie NOWY wpis (odnowienie — historia zostaje);
// "Popraw obecny" zmienia ostatni wpis (literówka w dacie).

const ICON: Record<MaintKind, typeof ShieldCheck> = { przeglad: ClipboardCheck, oc: ShieldCheck, olej: Droplet };
const num = (t: string) => parseFloat(t.replace(/\s/g, '').replace(',', '.'));
const fmt = (ymd: string) => `${ymd.slice(8, 10)}.${ymd.slice(5, 7)}.${ymd.slice(0, 4)}`;
const parse = (ymd: string) => { const [y, m, d] = ymd.split('-').map(Number); return new Date(y, m - 1, d); };
const plusMonths = (ymd: string, months: number, minusDay = false) => {
  const d = addMonthsClipped(parse(ymd), months);
  if (minusDay) d.setDate(d.getDate() - 1);
  return ymdLocal(d);
};

function DateField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const s = makeS();
  return (
    <View style={s.cell}>
      <Text style={s.label}>{label}</Text>
      <TouchableOpacity style={s.dateBtn} activeOpacity={0.8} accessibilityLabel={label}
        onPress={() => {
          haptic.tap();
          openPicker({ value: parse(value), mode: 'date', title: label, onChange: (ev, sel) => { if (ev.type === 'set' && sel) onChange(ymdLocal(sel)); } });
        }}>
        <CalendarDays size={14} color={colors.text.secondary} />
        <Text style={s.dateTxt}>{fmt(value)}</Text>
      </TouchableOpacity>
    </View>
  );
}

function Chips<T extends string | number>({ options, value, onPick }: { options: { v: T; l: string }[]; value: T | null; onPick: (v: T) => void }) {
  const s = makeS();
  return (
    <View style={s.chips}>
      {options.map((o) => (
        <TouchableOpacity key={String(o.v)} style={[s.chip, value === o.v && s.chipOn]} onPress={() => { haptic.tap(); onPick(o.v); }} activeOpacity={0.8}>
          <Text style={[s.chipLabel, value === o.v && s.chipLabelOn]}>{o.l}</Text>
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
  const [everyKm, setEveryKm] = useState(OIL_DEFAULT_KM);
  const [everyMonths, setEveryMonths] = useState(OIL_DEFAULT_MONTHS);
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
    setEveryKm(base.intervalKm ?? OIL_DEFAULT_KM);
    setEveryMonths(base.intervalMonths ?? OIL_DEFAULT_MONTHS);
    setCost(target?.cost ? String(target.cost).replace('.', ',') : '');
    setLinkOff(false);
  }, [v?.id, kind, target?.id, open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!open) setEditing(false); }, [open]);

  const costV = num(cost);
  const linkable = useMemo(() => (!(costV > 0) || target?.expenseId ? null
    : findLinkableExpense(expenses, { amount: costV, date, linked: linkedVehicleExpenseIds(vehicles) })), [costV, date, expenses, vehicles, target]);
  const link = linkOff ? null : linkable;

  const odoV = num(odo);
  const valid = kind !== 'olej' ? due > date : true;

  const save = () => {
    if (!v || !kind || !valid) return;
    haptic.success();
    const entry: Omit<VehicleMaintenance, 'id'> = kind === 'olej'
      ? { label: MAINT_KIND_LABEL.olej, kind, date, intervalKm: everyKm, intervalMonths: everyMonths, ...(odoV > 0 ? { odometerKm: odoV } : {}) }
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
        <View style={s.modeRow}>
          <Chips options={[{ v: 'new', l: kind === 'oc' ? 'Nowa polisa' : kind === 'olej' ? 'Nowa wymiana' : 'Nowy przegląd' }, { v: 'fix', l: 'Popraw obecny' }]}
            value={editing ? 'fix' : 'new'} onPick={(m) => setEditing(m === 'fix')} />
        </View>
      )}

      {kind === 'oc' && (
        <>
          <View style={s.grid}>
            <DateField label="Od" value={date} onChange={(d) => { setDate(d); setDue(plusMonths(d, 12, true)); }} />
            <DateField label="Do" value={due} onChange={setDue} />
          </View>
          <Text style={s.hint}>Przypomnę 14 i 2 dni przed końcem polisy.</Text>
        </>
      )}

      {kind === 'przeglad' && (
        <>
          <View style={s.grid}>
            <DateField label="Zrobiony" value={date} onChange={(d) => { setDate(d); setDue(plusMonths(d, 12)); }} />
            <DateField label="Ważny do" value={due} onChange={setDue} />
          </View>
          <Chips options={[{ v: 12, l: 'rok' }, { v: 24, l: '2 lata' }, { v: 36, l: '3 lata' }]}
            value={[12, 24, 36].find((m) => plusMonths(date, m) === due) ?? null} onPick={(m) => setDue(plusMonths(date, m))} />
          <Text style={s.hint}>Data z pieczątki w dowodzie. Przypomnę 14 i 2 dni przed.</Text>
        </>
      )}

      {kind === 'olej' && (
        <>
          <View style={s.grid}>
            <DateField label="Wymieniony" value={date} onChange={setDate} />
            <View style={s.cell}>
              <Text style={s.label}>Przy przebiegu</Text>
              <TextInput value={odo} onChangeText={setOdo} style={s.input} keyboardType="number-pad" placeholder="km" placeholderTextColor={colors.text.muted} />
            </View>
          </View>
          <Text style={[s.label, s.spaced]}>Co ile km</Text>
          <Chips options={[10000, 15000, 20000, 30000].map((k) => ({ v: k, l: `${k / 1000} tys.` }))} value={everyKm} onPick={setEveryKm} />
          <Text style={[s.label, s.spaced]}>albo co (co pierwsze)</Text>
          <Chips options={[6, 12, 24].map((m) => ({ v: m, l: m === 12 ? 'rok' : m === 24 ? '2 lata' : '6 mies.' }))} value={everyMonths} onPick={setEveryMonths} />
          <Text style={s.hint}>Termin liczę z przebiegu i tego, ile jeździsz miesięcznie. Przypomnę tydzień przed.</Text>
        </>
      )}

      <Text style={[s.label, s.spaced]}>Koszt (opcjonalnie)</Text>
      <TextInput value={cost} onChangeText={setCost} style={s.input} keyboardType="decimal-pad" placeholder="zł — doda wydatek z tagiem auta" placeholderTextColor={colors.text.muted} />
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
      {!valid && <Text style={s.warn}>Data końca musi być po dacie początku.</Text>}
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  title: { flex: 1, fontSize: 17, fontFamily: 'Inter_900Black', color: c.text.primary },
  modeRow: { marginTop: spacing[1] },
  grid: { flexDirection: 'row', gap: spacing[2], marginTop: spacing[3] },
  cell: { flex: 1 },
  label: { fontSize: 10.5, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  spaced: { marginTop: spacing[3] },
  dateBtn: {
    marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: c.border.default, borderRadius: radius.md,
    paddingHorizontal: spacing[3], paddingVertical: spacing[2],
  },
  dateTxt: { fontSize: 15, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, fontVariant: ['tabular-nums'] },
  input: {
    marginTop: 6, borderWidth: 1, borderColor: c.border.default, borderRadius: radius.md,
    paddingHorizontal: spacing[3], paddingVertical: spacing[2], fontSize: 15, fontFamily: 'Inter_800ExtraBold', color: c.text.primary,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2], marginTop: spacing[2] },
  chip: { paddingHorizontal: spacing[3], paddingVertical: 7, borderRadius: radius.full, borderWidth: 1, borderColor: c.border.default, backgroundColor: c.bg.elevated },
  chipOn: { backgroundColor: c.text.bright, borderColor: c.text.bright },
  chipLabel: { fontSize: 11.5, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  chipLabelOn: { color: c.bg.primary },
  hint: { fontSize: 11, lineHeight: 15, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: spacing[2] },
  warn: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.accent.red, marginTop: spacing[2] },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing[2] },
  linkTxt: { flex: 1, fontSize: 11.5, lineHeight: 15, fontFamily: 'Inter_600SemiBold', color: c.accent.green },
  linkBtn: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.sm, borderWidth: 1, borderColor: c.border.default },
  linkBtnTxt: { fontSize: 10.5, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: c.text.bright, borderRadius: radius.md, paddingVertical: spacing[3] },
  saveLabel: { fontSize: 13, fontFamily: 'Inter_900Black', color: c.bg.primary },
}));
