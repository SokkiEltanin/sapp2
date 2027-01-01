import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing, radius, themedStyles } from '@/theme';
import { useUndoStore, runUndo, useSheetStack } from '@/services/undo';
import { haptic } from '@/utils/haptics';

// Pasek "Cofnij" nad nawigacją — patrz services/undo.ts. `sheet` = id arkusza, w którego oknie leży
// (AppBottomSheet); bez niego = główne okno. Widać tylko jeden: najwyższego otwartego arkusza.
export function UndoToast({ sheet = 0 }: { sheet?: number }) {
  const s = makeS();
  const insets = useSafeAreaInsets();
  const label = useUndoStore((x) => x.label);
  const can = useUndoStore((x) => !!x.action);
  const top = useSheetStack((x) => x.ids[x.ids.length - 1] ?? 0);
  if (!label || top !== sheet) return null;
  return (
    <View pointerEvents="box-none" style={[s.wrap, { bottom: insets.bottom + 156 }]}>
      <View style={s.bar}>
        <Text style={s.txt} numberOfLines={can ? 1 : 2}>{label}</Text>
        {can && <TouchableOpacity onPress={() => { haptic.tap(); runUndo(); }} hitSlop={10} accessibilityRole="button">
          <Text style={s.btn}>Cofnij</Text>
        </TouchableOpacity>}
      </View>
    </View>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  wrap: { position: 'absolute', left: spacing[3], right: spacing[3], alignItems: 'center', zIndex: 60 },
  bar: {
    flexDirection: 'row', alignItems: 'center', gap: spacing[4], maxWidth: 480, width: '100%',
    backgroundColor: c.text.bright, borderRadius: radius.lg, paddingHorizontal: spacing[4], paddingVertical: spacing[3],
  },
  txt: { flex: 1, fontSize: 13, fontFamily: 'Inter_700Bold', color: c.bg.primary },
  btn: { fontSize: 13, fontFamily: 'Inter_900Black', color: c.bg.primary, textDecorationLine: 'underline' },
}));
