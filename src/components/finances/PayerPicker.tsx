import { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput } from 'react-native';
import { Plus, X } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { usePeopleStore } from '@/store/peopleStore';
import { BUILTIN_PAYERS } from '@/utils/payer';
import { offerUndo } from '@/services/undo';
import { haptic } from '@/utils/haptics';

// "Kto płacił" (2026-11-29, user: "akumulator płacił wcześniejszy właściciel — dodać osobę albo że podarowane,
// i móc je usuwać"). Ja / Podarowane + osoby usera (2026-12-11: pełna edycja w Ustawienia → Finanse → Osoby) (× usuwa, z "Cofnij"), "+ osoba"
// wpisuje nową i od razu ją wybiera. Wspólne dla formularza wydatku i formularzy pojazdu.
export default function PayerPicker({ value, onChange, small }: { value: string; onChange: (key: string) => void; small?: boolean }) {
  const s = makeS();
  const people = usePeopleStore((st) => st.people);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');

  const pick = (k: string) => { haptic.tap(); onChange(k); };
  const add = () => {
    const n = name.trim();
    setAdding(false); setName('');
    if (!n) return;
    haptic.success();
    onChange(usePeopleStore.getState().add(n).id);
  };
  const remove = (id: string) => {
    haptic.medium();
    const person = usePeopleStore.getState().people.find((p) => p.id === id);
    if (!person) return;
    usePeopleStore.getState().remove(id);
    if (value === id) onChange('me');
    offerUndo(`Usunięto osobę: ${person.name}`, () => {
      const st = usePeopleStore.getState();
      if (!st.people.some((p) => p.id === id)) usePeopleStore.setState({ people: [...st.people, person] });
    });
  };

  const chip = (key: string, label: string, removable?: boolean) => {
    const on = value === key;
    return (
      <View key={key} style={[s.chip, small && s.chipSm, on && s.on]}>
        <TouchableOpacity onPress={() => pick(key)} activeOpacity={0.7} accessibilityLabel={`Płacił: ${label}`}>
          <Text style={[s.txt, small && s.txtSm, on && s.onTxt]}>{label}</Text>
        </TouchableOpacity>
        {removable && (
          <TouchableOpacity onPress={() => remove(key)} hitSlop={8} accessibilityLabel={`Usuń osobę ${label}`} style={s.x}>
            <X size={11} color={on ? colors.bg.primary : colors.text.muted} />
          </TouchableOpacity>
        )}
      </View>
    );
  };

  return (
    <View style={s.row}>
      {BUILTIN_PAYERS.map((p) => chip(p.key, p.label))}
      {people.map((p) => chip(p.id, p.name, true))}
      {adding ? (
        <View style={[s.chip, small && s.chipSm, s.addOn]}>
          <TextInput value={name} onChangeText={setName} onSubmitEditing={add} onBlur={add} autoFocus placeholder="np. poprzedni właściciel"
            placeholderTextColor={colors.text.muted} style={[s.input, small && s.txtSm]} returnKeyType="done" accessibilityLabel="Nowa osoba" />
        </View>
      ) : (
        <TouchableOpacity style={[s.chip, small && s.chipSm, s.addChip]} onPress={() => { haptic.tap(); setAdding(true); }} accessibilityLabel="Dodaj osobę">
          <Plus size={12} color={colors.text.muted} />
          <Text style={[s.txt, small && s.txtSm, { color: colors.text.muted }]}>osoba</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing[3], paddingVertical: 7, borderRadius: radius.full, borderWidth: 1, borderColor: c.border.default, backgroundColor: c.bg.elevated },
  chipSm: { paddingHorizontal: 10, paddingVertical: 5 },
  on: { backgroundColor: c.text.bright, borderColor: c.text.bright },
  txt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  txtSm: { fontSize: 11.5 },
  onTxt: { color: c.bg.primary },
  x: { marginLeft: -2 },
  addChip: { borderStyle: 'dashed' },
  addOn: { minWidth: 170, paddingVertical: 0 },
  input: { flex: 1, minWidth: 140, paddingVertical: 6, fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.primary },
}));
