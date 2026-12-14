import { Text, TouchableOpacity, StyleSheet } from 'react-native';
import { ChevronDown } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, themedStyles } from '@/theme';
import { haptic } from '@/utils/haptics';

// „Więcej opcji” w formularzach (2026-12-14, user: „formularze skomplikowane — uprościć”): rzadko używane
// pola chowane pod jednym rozwijanym wierszem. `hint` = krótko, co jest w środku.
export default function MoreToggle({ open, onToggle, hint, label = 'Więcej opcji' }: {
  open: boolean; onToggle: () => void; hint?: string; label?: string;
}) {
  const s = makeS();
  return (
    <TouchableOpacity style={s.row} onPress={() => { haptic.tap(); onToggle(); }} activeOpacity={0.7}
      accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={label}>
      <Text style={s.label}>{label}</Text>
      {hint && !open ? <Text style={s.hint} numberOfLines={1}>{hint}</Text> : null}
      <ChevronDown size={16} color={colors.text.secondary} style={open ? s.up : undefined} />
    </TouchableOpacity>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], marginTop: spacing[4], paddingVertical: spacing[2] },
  label: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  hint: { flex: 1, fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted },
  up: { transform: [{ rotate: '180deg' }] },
}));
