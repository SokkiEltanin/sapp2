import { nWydatkow } from '@/utils/plural';
import { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput } from 'react-native';
import { Plus, Trash2 } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import Toggle from '@/components/design/Toggle';
import { usePeopleStore, type Person } from '@/store/peopleStore';
import { useExpensesStore } from '@/store/expensesStore';
import { offerUndo } from '@/services/undo';
import { haptic } from '@/utils/haptics';

// Osoby — kto płacił (2026-12-11, pod sprzedaż: nic na sztywno). Dodawanie, zmiana nazwy, „wspólny budżet”
// (liczy się do wydatków, nie rusza salda) i usuwanie — wydatki usuniętej osoby wracają na „Ja” (z Cofnij).
export default function PeopleSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const s = makeS();
  const people = usePeopleStore((st) => st.people);
  const expenses = useExpensesStore((st) => st.expenses);
  const [name, setName] = useState('');
  const uses = useMemo(() => {
    const m = new Map<string, number>();
    if (visible) for (const e of expenses) if (e.payer) m.set(e.payer, (m.get(e.payer) ?? 0) + 1);
    return m;
  }, [visible, expenses]);

  const add = () => {
    const n = name.trim();
    if (!n) return;
    haptic.success();
    usePeopleStore.getState().add(n);
    setName('');
  };
  const remove = (p: Person) => {
    haptic.medium();
    const ids = useExpensesStore.getState().expenses.filter((e) => e.payer === p.id).map((e) => e.id);
    usePeopleStore.getState().remove(p.id);
    useExpensesStore.getState().updateExpenses(ids.map((id) => ({ id, patch: { payer: 'me' } })));
    offerUndo(`Usunięto: ${p.name}${ids.length ? ` (${ids.length} wyd. → Ja)` : ''}`, () => {
      const st = usePeopleStore.getState();
      if (!st.people.some((x) => x.id === p.id)) usePeopleStore.setState({ people: [...st.people, p] });
      useExpensesStore.getState().updateExpenses(ids.map((id) => ({ id, patch: { payer: p.id } })));
    });
  };

  return (
    <AppBottomSheet visible={visible} onClose={onClose} header={
      <View>
        <Text style={s.title}>Osoby</Text>
        <Text style={s.sub}>Kto może płacić za Twoje wydatki. „Wspólny budżet” liczy się do wydatków, ale nie rusza salda; pozostałe osoby i „Podarowane” zostają tylko w historii.</Text>
      </View>
    }>
      {people.length === 0 && <Text style={s.empty}>Na razie tylko Ty. Dodaj np. partnera albo poprzedniego właściciela auta.</Text>}
      {people.map((p) => (
        <View key={p.id} style={s.row}>
          <View style={s.main}>
            <TextInput defaultValue={p.name} onEndEditing={(e) => usePeopleStore.getState().update(p.id, { name: e.nativeEvent.text })}
              style={s.name} placeholderTextColor={colors.text.muted} returnKeyType="done" accessibilityLabel={`Nazwa: ${p.name}`} />
            <Text style={s.meta}>{uses.get(p.id) ? nWydatkow(uses.get(p.id)!) : 'bez wydatków'} · {p.shared ? 'wspólny budżet' : 'cudze pieniądze'}</Text>
          </View>
          <View style={s.sharedCol}>
            <Text style={s.sharedLbl}>wspólny</Text>
            <Toggle label={`${p.name}: wspólny`} value={!!p.shared} onValueChange={() => usePeopleStore.getState().update(p.id, { shared: !p.shared })} />
          </View>
          <TouchableOpacity onPress={() => remove(p)} hitSlop={8} style={s.del} accessibilityLabel={`Usuń ${p.name}`}>
            <Trash2 size={16} color={colors.text.muted} />
          </TouchableOpacity>
        </View>
      ))}
      <View style={s.addRow}>
        <TextInput value={name} onChangeText={setName} onSubmitEditing={add} placeholder="Nowa osoba, np. Ania" placeholderTextColor={colors.text.muted}
          style={s.addInput} returnKeyType="done" accessibilityLabel="Nowa osoba" />
        <TouchableOpacity style={[s.addBtn, !name.trim() && { opacity: 0.4 }]} onPress={add} disabled={!name.trim()} accessibilityLabel="Dodaj osobę">
          <Plus size={18} color={colors.bg.primary} />
        </TouchableOpacity>
      </View>
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary },
  sub: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: 2, paddingBottom: spacing[2], lineHeight: 16 },
  empty: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.muted, paddingVertical: spacing[3] },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], paddingVertical: spacing[2], borderBottomWidth: 1, borderBottomColor: c.ui.line },
  main: { flex: 1, minWidth: 0 },
  name: { fontSize: 15, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, paddingVertical: 2 },
  meta: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  sharedCol: { alignItems: 'center', gap: 3 },
  sharedLbl: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.4 },
  del: { padding: 4 },
  addRow: { flexDirection: 'row', gap: spacing[2], marginTop: spacing[3] },
  addInput: { flex: 1, height: 44, borderRadius: radius.md, backgroundColor: c.bg.elevated, paddingHorizontal: spacing[3], fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  addBtn: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: c.text.bright, alignItems: 'center', justifyContent: 'center' },
}));
