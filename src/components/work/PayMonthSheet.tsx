import { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Check, ChevronRight, Square, CheckSquare } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { useWorkStore } from '@/store/workStore';
import { useExpensesStore } from '@/store/expensesStore';
import { isEmployerPaycheck } from '@/utils/etat';
import { paycheckTargetMonth } from '@/utils/paycheck';
import { offerUndo } from '@/services/undo';
import { haptic } from '@/utils/haptics';
import { zl } from '@/utils/money';
import type { Employer } from '@/types/work';

// „Za który miesiąc ta wypłata?” (2026-12-22, user: „dostaję wypłatę pod koniec miesiąca, za który pracowałem —
// 22 grudnia to wypłata za grudzień, a appka liczy za listopad; muszę móc to przeklikać”). Stuknięcie wypłaty
// w Praca → Wypłaty. Domyślnie zmiana dotyczy całej pracy (`Employer.payTiming`, też kolejne wypłaty), odznaczone —
// tylko tej jednej (`Expense.payMonth`). Liczenie: utils/paycheck.ts paycheckTargetMonth.
const MONTHS = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
const pad = (n: number) => String(n).padStart(2, '0');
const shift = (ym: string, d: number) => { const t = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + d, 1); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}`; };
const label = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
const dmy = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;

export type PayRef = { id: string; date: string; amount: number; month: string };

export default function PayMonthSheet({ pay, employer, onClose, counted, onCounted, onShifts, shiftsOpen }: {
  pay: PayRef | null; employer: Employer | null; onClose: () => void;
  /** Liczona do stawki godzinowej (undefined = praca na etat, nie dotyczy). Wcześniej oko w każdym wierszu listy. */
  counted?: boolean; onCounted?: () => void;
  onShifts?: () => void;
  /** lista zmian tego miesiąca jest już rozwinięta pod wypłatą — przycisk ją chowa */
  shiftsOpen?: boolean;
}) {
  const s = makeS();
  const [all, setAll] = useState(true);
  const updateEmployer = useWorkStore((st) => st.updateEmployer);
  if (!pay || !employer) return <AppBottomSheet visible={false} onClose={onClose}>{null}</AppBottomSheet>;
  const same = pay.date.slice(0, 7), prev = shift(same, -1);
  const opts: { ym: string; timing: 'prev' | 'same'; sub: string }[] = [
    { ym: prev, timing: 'prev', sub: 'z dołu — wypłata do ~10. za poprzedni miesiąc' },
    { ym: same, timing: 'same', sub: 'pod koniec miesiąca, za który pracujesz' },
  ];

  const pick = (ym: string, timing: 'prev' | 'same') => {
    haptic.success();
    const ex = useExpensesStore.getState();
    const now = new Date().toISOString();
    if (all) {
      // cała praca: reguła + zdjęcie ręcznych wyjątków z jej wypłat (żeby reguła je objęła)
      const pays = ex.expenses.filter((e) => isEmployerPaycheck(e, employer, ex.expenses));
      const before = { timing: employer.payTiming, months: pays.filter((e) => e.payMonth).map((e) => [e.id, e.payMonth] as const) };
      updateEmployer(employer.id, { payTiming: timing });
      // przelew przed czasem (31. zamiast 1.) wybrany ręcznie na poprzedni miesiąc: sama reguła pracy dałaby inny
      const own = pays.find((e) => e.id === pay.id), was = own?.payMonth;
      const off = !!own && paycheckTargetMonth({ ...own, payMonth: undefined }, { payTiming: timing }, pays.filter((e) => e !== own)) !== ym;
      ex.updateExpenses([...before.months.map(([id]) => ({ id, patch: { payMonth: undefined } })), ...(off ? [{ id: pay.id!, patch: { payMonth: ym } }] : [])]);
      offerUndo(timing === 'same' ? 'Wypłaty za bieżący miesiąc' : 'Wypłaty za poprzedni miesiąc', () => {
        updateEmployer(employer.id, { payTiming: before.timing });
        useExpensesStore.getState().updateExpenses([...(off ? [{ id: pay.id!, patch: { payMonth: was } }] : []), ...before.months.map(([id, m]) => ({ id, patch: { payMonth: m } }))]);
      });
    } else {
      const e = ex.expenses.find((x) => x.id === pay.id);
      if (!e) { onClose(); return; }
      const old = e.payMonth;
      // wyjątek tylko, gdy reguła pracy daje inny miesiąc
      const byRule = paycheckTargetMonth({ ...e, payMonth: undefined }, employer, ex.expenses.filter((x) => x.id !== e.id && isEmployerPaycheck(x, employer, ex.expenses)));
      ex.updateExpense(pay.id, { payMonth: byRule === ym ? undefined : ym, updatedAt: now });
      offerUndo(`Wypłata za ${label(ym)}`, () => useExpensesStore.getState().updateExpense(pay.id, { payMonth: old, updatedAt: new Date().toISOString() }));
    }
    onClose();
  };

  return (
    <AppBottomSheet visible onClose={onClose}>
      <Text style={s.title}>Za który miesiąc ta wypłata?</Text>
      <Text style={s.sub}>{`Wpłynęła ${dmy(pay.date)} · ${zl(pay.amount)}`}</Text>
      <View style={s.card}>
        {opts.map((o, i) => {
          const on = pay.month === o.ym;
          return (
            <TouchableOpacity key={o.ym} style={[s.row, i > 0 && s.sep]} activeOpacity={0.8} onPress={() => pick(o.ym, o.timing)}
              accessibilityRole="button" accessibilityState={{ selected: on }}>
              <View style={{ flex: 1 }}>
                <Text style={s.name}>{`za ${label(o.ym)}`}</Text>
                <Text style={s.meta}>{o.sub}</Text>
              </View>
              {on && <Check size={17} color={colors.text.primary} />}
            </TouchableOpacity>
          );
        })}
      </View>
      {pay.month !== prev && pay.month !== same && <Text style={s.note}>{`Teraz: za ${label(pay.month)} (z tytułu przelewu)`}</Text>}
      <TouchableOpacity style={s.check} activeOpacity={0.8} onPress={() => { haptic.select(); setAll((a) => !a); }} accessibilityRole="checkbox" accessibilityState={{ checked: all }}>
        {all ? <CheckSquare size={18} color={colors.text.primary} /> : <Square size={18} color={colors.text.muted} />}
        <View style={{ flex: 1 }}>
          <Text style={s.name}>Wszystkie wypłaty tej pracy</Text>
          <Text style={s.meta}>{all ? 'też wcześniejsze i kolejne' : 'tylko ta jedna wypłata'}</Text>
        </View>
      </TouchableOpacity>
      {(counted != null || onShifts) && (
        <View style={s.card}>
          {counted != null && (
            <TouchableOpacity style={s.row} activeOpacity={0.8} onPress={onCounted} accessibilityRole="checkbox" accessibilityState={{ checked: counted }}>
              <View style={{ flex: 1 }}>
                <Text style={s.name}>Licz do stawki za godzinę</Text>
                <Text style={s.meta}>wyłącz przy nietypowej, np. z premią</Text>
              </View>
              {counted ? <CheckSquare size={18} color={colors.text.primary} /> : <Square size={18} color={colors.text.muted} />}
            </TouchableOpacity>
          )}
          {onShifts && (
            <TouchableOpacity style={[s.row, counted != null && s.sep]} activeOpacity={0.8} onPress={() => { haptic.tap(); onShifts(); }}>
              <Text style={[s.name, { flex: 1 }]}>{shiftsOpen ? 'Ukryj zmiany z tego miesiąca' : 'Zmiany z tego miesiąca'}</Text>
              <ChevronRight size={17} color={colors.text.muted} />
            </TouchableOpacity>
          )}
        </View>
      )}
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.bright },
  sub: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: 4, marginBottom: spacing[3] },
  card: { backgroundColor: c.ui.in, borderRadius: radius.lg, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], paddingHorizontal: spacing[3], paddingVertical: 12 },
  sep: { borderTopWidth: 1, borderTopColor: c.ui.in2 },
  name: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  meta: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: 1 },
  note: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: spacing[2] },
  check: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], paddingHorizontal: spacing[1], paddingVertical: spacing[3], marginTop: spacing[2] },
}));
