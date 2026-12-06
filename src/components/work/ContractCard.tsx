import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { CalendarDays, X } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import NumberInput from '@/components/design/NumberInput';
import { useProfileStore } from '@/store/profileStore';
import { openPicker } from '@/services/picker';
import { haptic } from '@/utils/haptics';
import { zl } from '@/utils/money';
import type { Employer } from '@/types/work';
import { netFromGross, grossFromNet, payStatus, upcomingPayChanges, turns26 } from '@/utils/payCalc';

// Umowa i wypłata pracodawcy (2026-12-02, user: "w pracodawcy stała wypłata netto lub brutto, i żeby rozumiał, że
// student — z datą zakończenia studiów"). Rodzaj umowy (o pracę / zlecenie), pensja + netto/brutto (druga kwota
// liczona), student do [data] i ostrzeżenie, jak zmieni się wypłata po studiach / 26. urodzinach (data urodzenia
// z profilu). Liczenie: utils/payCalc.ts — przybliżenie, stawki 2026.
const dmy = (s: string) => `${s.slice(8, 10)}.${s.slice(5, 7)}.${s.slice(0, 4)}`;
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export default function ContractCard({ emp, onChange }: { emp: Employer; onChange: (p: Partial<Employer>) => void }) {
  const s = makeS();
  const birth = useProfileStore((st) => st.birthDate);
  const contract = emp.contract ?? 'uop';
  const basis = emp.salaryBasis ?? 'netto';
  const now = new Date();
  const st = payStatus(now, birth, emp.studentUntil);
  const amount = emp.monthlySalary || 0;
  const br = basis === 'brutto' ? netFromGross(amount, contract, st) : null;
  const otherGross = basis === 'netto' && amount > 0 ? grossFromNet(amount, contract, st) : null;
  const changes = upcomingPayChanges(emp, now, birth);
  const t26 = turns26(birth);

  const pickStudent = () => openPicker({
    value: emp.studentUntil ? new Date(`${emp.studentUntil}T12:00:00`) : new Date(now.getFullYear() + 1, 8, 30),
    mode: 'date', minimumDate: now, title: 'Student do',
    onChange: (ev, d) => { if (ev.type === 'set' && d) { haptic.tap(); onChange({ studentUntil: ymd(d) }); } },
  });
  const chip = (on: boolean, label: string, press: () => void, key: string) => (
    <TouchableOpacity key={key} style={[s.chip, on && s.chipOn]} onPress={() => { haptic.select(); press(); }} accessibilityLabel={label}>
      <Text style={[s.chipTxt, on && s.chipTxtOn]}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={s.card}>
      <Text style={s.label}>Umowa i wypłata</Text>
      <View style={s.row}>
        {chip(contract === 'uop', 'Umowa o pracę', () => onChange({ contract: 'uop' }), 'uop')}
        {chip(contract === 'zlecenie', 'Zlecenie', () => onChange({ contract: 'zlecenie' }), 'zl')}
      </View>

      <View style={[s.row, { alignItems: 'center' }]}>
        <View style={s.amount}>
          <NumberInput value={emp.monthlySalary || undefined} onChangeValue={(n) => onChange({ monthlySalary: n ?? 0 })} style={s.amountInput}
            placeholder="pensja / mies." placeholderTextColor={colors.text.muted} accessibilityLabel="Pensja miesięcznie" />
          <Text style={s.zl}>zł</Text>
        </View>
        {chip(basis === 'netto', 'netto', () => onChange({ salaryBasis: 'netto' }), 'n')}
        {chip(basis === 'brutto', 'brutto', () => onChange({ salaryBasis: 'brutto' }), 'b')}
      </View>
      {br && amount > 0 && (
        <Text style={s.calc}>
          <Text style={s.calcB}>≈ {zl(br.net)} netto</Text>
          {br.zus || br.health || br.pit ? ` · ZUS ${zl(br.zus)} · zdrowotna ${zl(br.health)} · PIT ${zl(br.pit)}` : ' · bez składek i podatku'}
        </Text>
      )}
      {otherGross != null && <Text style={s.calc}>to ok. <Text style={s.calcB}>{zl(otherGross)} brutto</Text></Text>}

      <View style={[s.row, { alignItems: 'center' }]}>
        <TouchableOpacity style={[s.chip, !!emp.studentUntil && s.chipOn, s.dateChip]} onPress={() => { haptic.select(); pickStudent(); }} accessibilityLabel="Student do">
          <CalendarDays size={13} color={emp.studentUntil ? colors.bg.primary : colors.text.secondary} />
          <Text style={[s.chipTxt, !!emp.studentUntil && s.chipTxtOn]}>{emp.studentUntil ? `student do ${dmy(emp.studentUntil)}` : 'jestem studentem…'}</Text>
        </TouchableOpacity>
        {!!emp.studentUntil && (
          <TouchableOpacity onPress={() => { haptic.tap(); onChange({ studentUntil: null }); }} hitSlop={8} accessibilityLabel="Nie jestem studentem">
            <X size={15} color={colors.text.muted} />
          </TouchableOpacity>
        )}
      </View>

      <Text style={s.note}>
        {contract === 'zlecenie'
          ? (st.student ? 'Student do 26 lat na zleceniu: bez ZUS, zdrowotnej i podatku — brutto = netto.' : 'Zlecenie: ZUS, zdrowotna i podatek (koszty 20%).')
          : 'Umowa o pracę: składki zawsze; status studenta nie zmienia wypłaty — liczy się wiek (do 26 lat bez PIT).'}
        {!birth ? ' Dodaj datę urodzenia w profilu, żeby policzyć ulgę do 26 lat.' : t26 && st.under26 ? ` Ulga do 26 lat do ${dmy(t26)}.` : ''}
      </Text>

      {changes.map((c) => (
        <View key={c.date + c.why} style={s.change}>
          <Text style={s.changeTxt}>
            Od {dmy(c.date)} ({c.why}): <Text style={s.calcB}>ok. {zl(c.netAfter)} netto</Text>
            <Text style={{ color: c.netAfter < c.netBefore ? colors.accent.orange : colors.accent.green }}> ({c.netAfter < c.netBefore ? '−' : '+'}{zl(Math.abs(c.netAfter - c.netBefore))})</Text>
          </Text>
        </View>
      ))}
      <Text style={s.fine}>Przybliżenie wg stawek 2026 (bez innych umów i ulg). Prawdziwa wypłata z banku i tak ma pierwszeństwo.</Text>
    </View>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  card: { marginTop: spacing[4], padding: spacing[3], borderRadius: radius.lg, backgroundColor: c.ui.in, gap: spacing[2] },
  label: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.full, backgroundColor: c.ui.in2 },
  chipOn: { backgroundColor: c.text.bright },
  chipTxt: { fontSize: 12.5, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  chipTxtOn: { color: c.bg.primary },
  dateChip: { paddingVertical: 7 },
  amount: { flexGrow: 1, minWidth: 130, flexDirection: 'row', alignItems: 'center', borderRadius: radius.full, backgroundColor: c.ui.in2, paddingHorizontal: 14 },
  amountInput: { flex: 1, paddingVertical: 7, fontSize: 14, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  zl: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted },
  calc: { fontSize: 12, lineHeight: 17, fontFamily: 'Inter_600SemiBold', color: c.text.secondary },
  calcB: { fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  note: { fontSize: 11, lineHeight: 15, fontFamily: 'Inter_500Medium', color: c.text.muted },
  change: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: radius.md, backgroundColor: c.ui.in2 },
  changeTxt: { fontSize: 12, lineHeight: 17, fontFamily: 'Inter_600SemiBold', color: c.text.secondary },
  fine: { fontSize: 10, lineHeight: 14, fontFamily: 'Inter_500Medium', color: c.text.muted },
}));
