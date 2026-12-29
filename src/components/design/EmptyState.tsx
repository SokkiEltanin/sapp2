import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { Plus } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { haptic } from '@/utils/haptics';

// Pusty stan (2026-12-13, NEXT_STEPS pkt 6: „każdy ekran bez danych ma sensowny tekst i przycisk dodaj”):
// ikona w kółku, krótki tytuł, jedno zdanie po co to jest, główny przycisk (+ opcjonalny drugi, tekstowy).
// `compact` = w środku listy/arkusza (mniejsze odstępy, bez flex:1).
export default function EmptyState({ icon: Icon, title, text, action, secondary, compact }: {
  icon: LucideIcon;
  title: string;
  text?: string;
  action?: { label: string; onPress: () => void };
  secondary?: { label: string; onPress: () => void };
  compact?: boolean;
}) {
  const s = makeS();
  return (
    <View style={[s.wrap, compact ? s.compact : s.full]}>
      <View style={s.icon}><Icon size={compact ? 20 : 26} color={colors.text.secondary} strokeWidth={1.8} /></View>
      <Text style={s.title}>{title}</Text>
      {text ? <Text style={s.text}>{text}</Text> : null}
      {action && (
        <TouchableOpacity style={s.btn} onPress={() => { haptic.tap(); action.onPress(); }} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={action.label}>
          <Plus size={16} color={colors.bg.primary} />
          <Text style={s.btnLabel}>{action.label}</Text>
        </TouchableOpacity>
      )}
      {secondary && (
        <TouchableOpacity onPress={() => { haptic.tap(); secondary.onPress(); }} style={s.linkBtn} activeOpacity={0.7} accessibilityRole="button">
          <Text style={s.link}>{secondary.label}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  wrap: { alignItems: 'center', paddingHorizontal: spacing[6] },
  full: { flex: 1, justifyContent: 'center', paddingBottom: spacing[8] },
  compact: { paddingVertical: spacing[6] },
  icon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: c.ui.in, marginBottom: spacing[3] },
  title: { fontSize: 15, fontFamily: 'Inter_900Black', color: c.text.primary, textAlign: 'center' },
  text: { fontSize: 13, fontFamily: 'Inter_500Medium', color: c.text.muted, textAlign: 'center', lineHeight: 19, marginTop: 6, maxWidth: 300 },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.text.bright, borderRadius: radius.md, paddingHorizontal: spacing[4], paddingVertical: spacing[3], marginTop: spacing[4] },
  btnLabel: { fontSize: 13, fontFamily: 'Inter_900Black', color: c.bg.primary },
  link: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.secondary },
  linkBtn: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing[4], marginTop: 4 },
}));
