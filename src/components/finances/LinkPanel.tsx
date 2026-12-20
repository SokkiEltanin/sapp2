import { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, TextInput, StyleSheet } from 'react-native';
import { Check } from 'lucide-react-native';
import { spacing, radius, themedStyles, useColors } from '@/theme';
import { useExpensesStore } from '@/store/expensesStore';
import { linkCandidates } from '@/utils/refund';
import { toDisplayDate } from '@/utils/dateInput';
import { zl } from '@/utils/money';
import { haptic } from '@/utils/haptics';
import type { Expense } from '@/types/finances';

// Zwrot pod wydatek (2026-12-20, utils/refund.ts): panel pod pigułką w formularzu. Przychód wybiera JEDEN
// wydatek (np. Olesia oddaje za zakupy), wydatek — przychody, które oddają jego część. Wybrane na górze,
// pod nimi najbliższe datą; szukanie po nazwie, opisie albo kwocie w całej historii.
export default function LinkPanel({ self, selected, onToggle }: {
  self: { id?: string; type: 'expense' | 'income'; date: string };
  selected: string[];
  onToggle: (id: string) => void;
}) {
  const s = makeS();
  const c = useColors();
  const expenses = useExpensesStore((st) => st.expenses);
  const [q, setQ] = useState('');
  const picked = useMemo(
    () => selected.map((id) => expenses.find((e) => e.id === id)).filter((e): e is Expense => !!e),
    [selected, expenses],
  );
  const list = useMemo(
    () => linkCandidates(expenses, self, q).filter((e) => !selected.includes(e.id)),
    [expenses, self.id, self.type, self.date, q, selected], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const rows = [...picked, ...list];
  const forIncome = self.type === 'income';
  return (
    <View style={s.wrap}>
      <Text style={s.hint} numberOfLines={1}>
        {forIncome ? 'Zwrot za wydatek — tylko informacja, sumy bez zmian' : 'Kto oddał część — tylko informacja, wydatek liczy się w całości'}
      </Text>
      <TextInput
        value={q}
        onChangeText={setQ}
        placeholder={forIncome ? 'Szukaj wydatku — sklep albo kwota' : 'Szukaj przychodu — od kogo albo kwota'}
        placeholderTextColor={c.text.muted}
        style={s.search}
        returnKeyType="search"
      />
      {rows.map((e, i) => {
        const on = selected.includes(e.id);
        return (
          <TouchableOpacity key={e.id} style={[s.row, i > 0 && s.rowLine]} onPress={() => { haptic.select(); onToggle(e.id); }} activeOpacity={0.7}
            accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
            <View style={[s.box, on && s.boxOn]}>{on ? <Check size={12} color={c.bg.primary} strokeWidth={3} /> : null}</View>
            <Text style={[s.name, on && s.on]} numberOfLines={1}>{e.storeName || e.note || (e.type === 'income' ? 'Przychód' : 'Wydatek')}</Text>
            <Text style={s.date}>{toDisplayDate(e.date.slice(0, 10)).slice(0, 5)}</Text>
            <Text style={[s.amt, on && s.on]}>{zl(e.amount)}</Text>
          </TouchableOpacity>
        );
      })}
      {rows.length === 0 && <Text style={s.empty}>{q.trim() ? 'Nic nie pasuje' : 'Brak pasujących z ostatnich 60 dni — wyszukaj'}</Text>}
    </View>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  wrap: { gap: 2 },
  hint: { fontSize: 11, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginBottom: spacing[1] },
  search: {
    fontSize: 13, fontFamily: 'Inter_500Medium', color: c.text.primary, backgroundColor: c.ui.in2,
    borderRadius: radius.sm, paddingHorizontal: spacing[3], paddingVertical: spacing[2], marginBottom: spacing[1],
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], paddingVertical: 9 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.ui.in2 },
  box: { width: 18, height: 18, borderRadius: 5, borderWidth: 1.5, borderColor: c.ui.dim, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: c.text.bright, borderColor: c.text.bright },
  name: { flex: 1, fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  on: { color: c.text.bright },
  date: { fontSize: 11.5, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  amt: { fontSize: 12.5, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary, minWidth: 74, textAlign: 'right' },
  empty: { fontSize: 11.5, fontFamily: 'Inter_600SemiBold', color: c.text.muted, paddingVertical: spacing[2] },
}));
