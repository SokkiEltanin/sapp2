import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Briefcase, Check, Ban } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { useWorkStore } from '@/store/workStore';
import { haptic } from '@/utils/haptics';

// „Z której pracy ta wypłata?” (2026-12-08, user: „złapało wypłatę ze starej pracy, a nie pokazało, że mogę
// dodać, że to wypłata, i z której”). Lista prac (była = z datą końca) + „zwykły przychód”.
export default function PayEmployerSheet({ sender, current, onPick, onClose }: {
  sender: string | null; current: string | null; onPick: (employerId: string | null) => void; onClose: () => void;
}) {
  const s = makeS();
  const employers = useWorkStore((st) => st.employers);
  const pick = (id: string | null) => { haptic.success(); onPick(id); onClose(); };
  return (
    <AppBottomSheet visible={!!sender} onClose={onClose}>
      <Text style={s.title}>Wypłata z której pracy?</Text>
      <Text style={s.sub} numberOfLines={2}>Przelewy od „{sender}” będą liczone jako wypłata wybranej pracy — także te już zaksięgowane.</Text>
      {employers.map((e) => (
        <TouchableOpacity key={e.id} style={[s.row, current === e.id && s.rowOn]} activeOpacity={0.8} onPress={() => pick(e.id)}>
          <Briefcase size={16} color={current === e.id ? colors.bg.primary : colors.text.secondary} />
          <View style={{ flex: 1 }}>
            <Text style={[s.name, current === e.id && s.on]} numberOfLines={1}>{e.name}</Text>
            <Text style={[s.meta, current === e.id && s.on]}>{e.endDate ? `była praca · do ${e.endDate.slice(8, 10)}.${e.endDate.slice(5, 7)}.${e.endDate.slice(0, 4)}` : 'obecna praca'}</Text>
          </View>
          {current === e.id && <Check size={16} color={colors.bg.primary} />}
        </TouchableOpacity>
      ))}
      {employers.length === 0 && <Text style={s.sub}>Nie masz żadnej pracy — dodaj ją w Finanse → Praca.</Text>}
      <TouchableOpacity style={[s.row, current === null && s.rowNone]} activeOpacity={0.8} onPress={() => pick(null)}>
        <Ban size={16} color={colors.text.secondary} />
        <Text style={[s.name, { flex: 1 }]}>Zwykły przychód (nie wypłata)</Text>
      </TouchableOpacity>
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.bright },
  sub: { fontSize: 12, lineHeight: 17, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: 4, marginBottom: spacing[3] },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], padding: spacing[3], borderRadius: radius.lg, borderWidth: 1, borderColor: c.border.default, marginBottom: spacing[2] },
  rowOn: { backgroundColor: c.text.bright, borderColor: c.text.bright },
  rowNone: { borderStyle: 'dashed' },
  name: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  meta: { fontSize: 11, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: 1 },
  on: { color: c.bg.primary },
}));
