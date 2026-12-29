import type { ReactNode } from 'react';
import { StyleSheet, TouchableOpacity, View, Platform, type StyleProp, type ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Plus } from 'lucide-react-native';
import { R } from './theme';
import { spot } from '@/services/spots';
import { isLight } from '@/theme/mode';

const GLOSS = ['rgba(255,255,255,0.32)', 'rgba(255,255,255,0.08)', 'rgba(255,255,255,0.14)'] as const;

// Szklany „+” (2026-12-11, user: „glossy glassmorphism”) — Finanse i Zadania, to samo miejsce i rozmiar:
// Jasny motyw: pełny ciemny przycisk (szkło na białym ginie). Ciemny:
// rozmycie pod spodem, jasny połysk u góry, cienka jasna ramka, biały plus.
export default function GlassAddButton({ onPress, style, accessibilityLabel, children, spot: spotId }: {
  onPress: () => void; style?: StyleProp<ViewStyle>; accessibilityLabel?: string; children?: ReactNode; spot?: string;
}) {
  return (
    <TouchableOpacity ref={spotId ? spot(spotId) : undefined} style={[st.btn, style]} onPress={onPress} activeOpacity={0.8} accessibilityLabel={accessibilityLabel}>
      {!isLight && <BlurView intensity={40} tint="dark" style={[StyleSheet.absoluteFill, st.clip]} pointerEvents="none"
        experimentalBlurMethod={Platform.OS === 'android' ? 'dimezisBlurView' : undefined} />}
      {!isLight && <LinearGradient colors={GLOSS}
        locations={[0, 0.55, 1]} style={[StyleSheet.absoluteFill, st.clip]} pointerEvents="none" />}
      {/* Web: warstwy absolute (szkło) malują się NAD zwykłymi — bez własnej warstwy plus znikał pod rozmyciem. */}
      <View style={st.icon}><Plus size={20} color="#fff" strokeWidth={2.5} /></View>
      {children}
    </TouchableOpacity>
  );
}

const st = StyleSheet.create({
  btn: {
    width: 48, height: 48, borderRadius: R.btn,
    backgroundColor: isLight ? '#26262A' : 'rgba(40,40,44,0.35)', borderWidth: 1,
    borderColor: isLight ? '#26262A' : 'rgba(255,255,255,0.28)',
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  clip: { borderRadius: R.btn - 1, overflow: 'hidden' },
  icon: { position: 'relative', zIndex: 1 },
});
