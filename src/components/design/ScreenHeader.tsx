import { Children, type ReactNode } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { ChevronLeft } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, themedStyles } from '@/theme';

// Wspólny nagłówek ekranów podrzędnych (2026-12-26): strzałka wstecz, tytuł na środku OKNA (nie na środku tego, co
// zostało między przyciskami — z dwiema ikonami po prawej uciekał w lewo), po prawej akcje (`HeaderButton`).
// Zakładki mają swój duży tytuł po lewej w `Screen` (src/ui/layout.tsx).
export default function ScreenHeader({ title, onBack, children }: { title: string; onBack: () => void; children?: ReactNode }) {
  const s = makeS();
  const side = Math.max(1, Children.toArray(children).length) * 44 + spacing[2];
  return (
    <View style={s.header}>
      <View style={[s.titleWrap, { left: side, right: side }]} pointerEvents="none">
        <Text style={s.title} numberOfLines={1} accessibilityRole="header">{title}</Text>
      </View>
      <HeaderButton onPress={onBack} label="Wstecz"><ChevronLeft size={22} color={colors.text.primary} /></HeaderButton>
      <View style={s.right}>{children}</View>
    </View>
  );
}

export function HeaderButton({ onPress, label, disabled, children }: { onPress: () => void; label: string; disabled?: boolean; children: ReactNode }) {
  const s = makeS();
  return (
    <TouchableOpacity onPress={onPress} style={s.btn} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}>
      {children}
    </TouchableOpacity>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 52, paddingHorizontal: spacing[2] },
  titleWrap: { position: 'absolute', top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary },
  right: { flexDirection: 'row', alignItems: 'center' },
  btn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
}));
