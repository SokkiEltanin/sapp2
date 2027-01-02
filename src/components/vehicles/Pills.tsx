import { View, Text, StyleSheet, TouchableOpacity, TextInput } from 'react-native';
import { CalendarDays, Link2, Plus } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { openPicker } from '@/services/picker';
import { addMonthsClipped, ymdLocal } from '@/utils/dateMath';
import { haptic } from '@/utils/haptics';
import { zl } from '@/utils/money';
import type { Vehicle } from '@/types/vehicles';
import { dashAt, groupDigits, lastDash, odometerBounds, odometerFromText, odometerProblem } from '@/utils/padEntry';
import { toDash } from '@/utils/odoSwap';
import type { PadFormField } from '@/components/design/usePadForm';
import type { Expense } from '@/types/finances';

// Kapsułki formularzy pojazdu (2026-11-29, user: "zbite jak paragony — w kapsułkach, klikam albo wpisuję"):
// wspólne dla okna terminów (DeadlineSheet) i "Praca przy aucie" (WorkSheet), wygląd jak data w formularzu
// wydatku (components/finances/addExpenseStyles.ts datePill).

export const num = (t: string) => parseFloat(t.replace(/\s/g, '').replace(',', '.'));
export const fmtDate = (ymd: string) => `${ymd.slice(8, 10)}.${ymd.slice(5, 7)}.${ymd.slice(0, 4)}`;
export const parseYmd = (ymd: string) => { const [y, m, d] = ymd.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
export const plusMonths = (ymd: string, months: number, minusDay = false) => {
  const d = addMonthsClipped(parseYmd(ymd), months);
  if (minusDay) d.setDate(d.getDate() - 1);
  return ymdLocal(d);
};

/** `past` = rzecz już zrobiona, kalendarz nie daje daty z przyszłości. Kapsułka z datą: "od 11.12.2025" — stuknięcie otwiera kalendarz. `pre` = krótszy napis w kapsułce;
 *  dwie obok siebie (`flex`) bez ikonki, żeby na wąskim telefonie nic się nie łamało. */
export function DatePill({ label, value, onChange, flex, pre, past }: { label: string; value: string; onChange: (v: string) => void; flex?: boolean; pre?: string; past?: boolean }) {
  const s = makeS();
  return (
    <TouchableOpacity style={[s.pill, flex && { flex: 1 }]} activeOpacity={0.7} accessibilityLabel={label}
      onPress={() => {
        haptic.tap();
        openPicker({ value: parseYmd(value), mode: 'date', title: label, ...(past ? { maximumDate: new Date() } : {}), onChange: (ev, sel) => { if (ev.type === 'set' && sel) onChange(ymdLocal(sel)); } });
      }}>
      {!flex && <CalendarDays size={13} color={colors.text.muted} />}
      <Text style={s.pillPre} numberOfLines={1}>{(pre ?? label).toLowerCase()}</Text>
      <Text style={s.pillVal} numberOfLines={1}>{fmtDate(value)}</Text>
    </TouchableOpacity>
  );
}

/** Kapsułka do wpisania z klawiatury: "co [15000] km". `onFocus` = pokaż podpowiedzi pod spodem. */
export function InputPill({ pre, suf, value, onChange, placeholder, numeric, flex, onFocus, onBlur, label, caps, multiline, autoFocus }: {
  pre: string; suf?: string; value: string; onChange: (t: string) => void; placeholder?: string; numeric?: boolean; flex?: boolean;
  onFocus?: () => void; onBlur?: () => void; label?: string; caps?: boolean; multiline?: boolean; autoFocus?: boolean;
}) {
  const s = makeS();
  return (
    <View style={[s.pill, flex && { flex: 1 }, multiline && s.pillMulti]}>
      <Text style={s.pillPre}>{pre}</Text>
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={colors.text.muted}
        keyboardType={numeric ? 'decimal-pad' : 'default'} autoCapitalize={caps ? 'characters' : 'sentences'}
        onFocus={onFocus} onBlur={onBlur} accessibilityLabel={label ?? pre} multiline={multiline} autoFocus={autoFocus}
        style={[s.pillInput, flex && { flex: 1 }, multiline && s.pillInputMulti]} selectTextOnFocus={numeric} />
      {suf ? <Text style={s.pillPre}>{suf}</Text> : null}
    </View>
  );
}

/** Kapsułka z liczbą: stuknięcie otwiera klawiaturę w stopce arkusza (components/design/usePadForm.tsx). */
export function PadPill({ pre, suf, text, placeholder = '—', on, onPress, flex, minW, label, bad }: {
  pre: string; suf?: string; text: string; placeholder?: string; on: boolean; onPress: () => void; flex?: boolean; minW?: number; label: string; bad?: string | null;
}) {
  const s = makeS();
  return (
    <View style={minW ? { flexGrow: 1, flexShrink: 1, flexBasis: minW } : flex && { flex: 1 }}>
      <TouchableOpacity style={[s.pill, on && s.pillOn]} activeOpacity={0.7} onPress={() => { haptic.select(); onPress(); }} accessibilityLabel={`${label}: ${text || 'puste'}`}>
        <Text style={s.pillPre} numberOfLines={1}>{pre}</Text>
        <Text style={[s.pillVal, { flex: 1 }, !text && { color: colors.text.muted }]} numberOfLines={1}>{text ? groupDigits(text) : placeholder}</Text>
        {suf ? <Text style={s.pillPre}>{suf}</Text> : null}
      </TouchableOpacity>
      {bad ? <Text style={s.odoBad}>{bad}</Text> : null}
    </View>
  );
}

const ddmm = (ymd: string) => `${ymd.slice(8, 10)}.${ymd.slice(5, 7)}`;
/**
 * Przebieg przy pracy / terminie / części (2026-12-25): wystarczy końcówka; liczba niezgodna z historią licznika
 * dostaje podpis, ale nie blokuje (stary wpis bywa z niepewnych notatek).
 */
export function odoField(v: Vehicle | null, date: string, text: string, set: PadFormField['set'], label = 'Przebieg'): PadFormField {
  const lo = v ? odometerBounds(v, date).lo : null;
  const km = v ? odometerFromText(v, date, text) : 0;
  const bad = v && km > 0 ? odometerProblem(v, date, km) : null;
  return {
    label, unit: 'km', text, set, maxInt: 7, lastKm: v ? lastDash(v, date) : null, bad: !!bad,
    note: bad ? `${ddmm(bad.than.date)} było ${dashAt(v!, bad.than).toLocaleString('pl-PL')} km` : lo ? `${ddmm(lo.date)} było ${dashAt(v!, lo).toLocaleString('pl-PL')} km` : null,
  };
}
/** Kapsułka do `odoField`: pokazuje cały przebieg, także gdy wpisano samą końcówkę. */
export function OdoPill({ field, vehicle, date, pre = 'przy', on, onPress, placeholder = 'przebieg' }: {
  field: PadFormField; vehicle: Vehicle; date: string; pre?: string; on: boolean; onPress: () => void; placeholder?: string;
}) {
  const total = odometerFromText(vehicle, date, field.text), km = total > 0 ? toDash(vehicle, date, total) : 0;
  // Licznik ma 6 cyfr: gdy nie mieści się obok daty (wąski telefon), schodzi do nowego wiersza.
  return <PadPill minW={138} pre={pre} suf="km" text={km > 0 ? String(km) : ''} placeholder={placeholder} label={field.label} on={on} onPress={onPress} bad={field.bad && !on ? field.note : null} />;
}

/** „co ile km / miesięcy” — wspólne dla oleju, prac i części. */
export const KM_HINTS = [10000, 15000, 20000, 30000].map((v) => ({ v, l: `${v / 1000} tys.` }));
export const MONTH_HINTS = [6, 12, 24, 36].map((v) => ({ v, l: `${v} mies.` }));

/** Małe podpowiedzi / przełączniki (stuknięcie = wybierz). */
export function Hints<T extends string | number>({ options, value, onPick }: { options: { v: T; l: string }[]; value: T | null; onPick: (v: T) => void }) {
  const s = makeS();
  return (
    <View style={s.hints}>
      {options.map((o) => (
        <TouchableOpacity key={String(o.v)} style={[s.hint1, value === o.v && s.on]} onPress={() => { haptic.tap(); onPick(o.v); }} activeOpacity={0.8}>
          <Text style={[s.hintTxt, { flexShrink: 1 }, value === o.v && s.onTxt]} numberOfLines={1}>{o.l}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

/** Części do zaznaczenia (wiele) + "+ inne" do wpisania; `dateOf` = data ostatniej wymiany przy nazwie. */
export function PartsPicker({ options, value, onChange, dateOf, newPart, setNewPart }: {
  options: string[]; value: string[]; onChange: (v: string[]) => void; dateOf?: (p: string) => string | null;
  newPart: string; setNewPart: (t: string) => void;
}) {
  const s = makeS();
  const toggle = (p: string) => { haptic.toggle(!value.includes(p)); onChange(value.includes(p) ? value.filter((x) => x !== p) : [...value, p]); };
  const add = () => {
    const p = newPart.trim();
    if (!p) return;
    haptic.tap();
    if (!value.some((x) => x.toLowerCase() === p.toLowerCase())) onChange([...value, p]);
    setNewPart('');
  };
  const all = [...options, ...value.filter((p) => !options.includes(p))];
  return (
    <View style={s.hints}>
      {all.map((p) => {
        const on = value.includes(p);
        const last = dateOf?.(p) ?? null;
        return (
          <TouchableOpacity key={p} style={[s.hint1, on && s.on]} onPress={() => toggle(p)} activeOpacity={0.8} accessibilityLabel={`Część: ${p}`}>
            <Text style={[s.hintTxt, on && s.onTxt]}>{p}{last ? <Text style={[s.hintDate, on && s.onTxt]}>{` ${last.slice(5, 7)}.${last.slice(2, 4)}`}</Text> : null}</Text>
          </TouchableOpacity>
        );
      })}
      <View style={[s.hint1, s.addPill]}>
        <Plus size={12} color={colors.text.muted} />
        <TextInput value={newPart} onChangeText={setNewPart} onSubmitEditing={add} onBlur={add} placeholder={all.length ? 'inne' : 'dodaj część'} placeholderTextColor={colors.text.muted}
          style={s.addInput} returnKeyType="done" accessibilityLabel="Dodaj część" />
      </View>
    </View>
  );
}

/** "Ta płatność już jest…" — podpięcie istniejącego wydatku zamiast drugiego (bez dubli z bankiem). */
export function LinkRow({ expense, linked, onToggle, verb = 'podepnę ją' }: { expense: Expense; linked: boolean; onToggle: () => void; verb?: string }) {
  const s = makeS();
  return (
    <View style={s.linkRow}>
      <Link2 size={13} color={linked ? colors.accent.green : colors.text.muted} />
      <Text style={[s.linkTxt, !linked && { color: colors.text.muted, textDecorationLine: 'line-through' }]} numberOfLines={2}>
        Ta płatność już jest: {expense.storeName || expense.note || 'wydatek'} · {zl(expense.amount)} — {verb}, bez drugiego wydatku
      </Text>
      <TouchableOpacity onPress={() => { haptic.tap(); onToggle(); }} hitSlop={8} style={s.linkBtn}>
        <Text style={s.linkBtnTxt}>{linked ? 'to inna' : 'połącz'}</Text>
      </TouchableOpacity>
    </View>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  odoBad: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.accent.redTxt, marginTop: 3, marginLeft: 4 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, minHeight: 44, borderRadius: radius.md, borderWidth: 1.5, borderColor: 'transparent', backgroundColor: c.ui.in },
  pillOn: { backgroundColor: c.ui.in2, borderColor: c.ui.dim },
  pillMulti: { alignItems: 'flex-start', paddingTop: 13 },
  pillPre: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, flexShrink: 1 },
  pillVal: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, fontVariant: ['tabular-nums'], flexShrink: 0 },
  pillInput: { minWidth: 30, paddingVertical: 8, fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, fontVariant: ['tabular-nums'] },
  pillInputMulti: { paddingTop: 0, paddingBottom: 10, minHeight: 40, textAlignVertical: 'top', fontFamily: 'Inter_600SemiBold' },
  hints: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing[2] },
  hint1: { maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.full, backgroundColor: c.ui.in },
  hintTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  hintDate: { fontSize: 11, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  on: { backgroundColor: c.text.bright },
  onTxt: { color: c.bg.primary },
  addPill: { paddingVertical: 0, minWidth: 70, maxWidth: 150 },
  addInput: { minWidth: 44, paddingVertical: 5, fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.primary },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing[2] },
  linkTxt: { flex: 1, fontSize: 12, lineHeight: 15, fontFamily: 'Inter_600SemiBold', color: c.accent.green },
  linkBtn: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.sm, backgroundColor: c.ui.in },
  linkBtnTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
}));
