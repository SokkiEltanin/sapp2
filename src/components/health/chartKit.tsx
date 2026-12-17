import { useRef, useState } from 'react';
import { View, Text, StyleSheet, type GestureResponderEvent } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { colors } from '@/theme/colors';
import { themedStyles } from '@/theme';
import { haptic } from '@/utils/haptics';
import { lockSwipe } from '@/utils/swipeLock';

// Wspólne dla okien zdrowia (kroki, sen, waga — 2026-12-02): przeciąganie palcem po słupkach i pierścień celu.
// Jeden wygląd i jedno zachowanie we wszystkich wykresach.

/** Przeciąganie palcem po rzędzie słupków: indeks z pozycji X (dzieci mają pointerEvents="none"). */
export function useScrub(count: number, onPick: (i: number) => void) {
  const [w, setW] = useState(1);
  const at = (e: GestureResponderEvent) => Math.max(0, Math.min(count - 1, Math.floor((e.nativeEvent.locationX / w) * count)));
  const last = useRef(-1);
  return {
    onLayout: (e: { nativeEvent: { layout: { width: number } } }) => setW(Math.max(1, e.nativeEvent.layout.width)),
    onStartShouldSetResponder: () => true,
    onResponderTerminationRequest: () => true,
    onResponderGrant: (e: GestureResponderEvent) => { lockSwipe(); last.current = at(e); haptic.tap(); onPick(last.current); },
    onResponderMove: (e: GestureResponderEvent) => { const i = at(e); if (i !== last.current) { last.current = i; haptic.tick(); onPick(i); } },
  };
}

/** Pierścień % celu (zielony po osiągnięciu). `label` zamiast procentu, gdy podany. */
export function GoalRing({ pct, size = 62, label }: { pct: number; size?: number; label?: string }) {
  const s = makeS();
  const sw = 6, r = (size - sw) / 2, c = 2 * Math.PI * r;
  const done = pct >= 1;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.ui.in2} strokeWidth={sw} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={done ? colors.accent.green : colors.text.bright} strokeWidth={sw} fill="none"
          strokeDasharray={`${c * Math.min(1, Math.max(0, pct))} ${c}`} strokeLinecap="round" transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      <Text style={[s.ringTxt, done && { color: colors.accent.green }]}>{label ?? `${Math.round(pct * 100)}%`}</Text>
    </View>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  ringTxt: { fontSize: 13, fontFamily: 'Inter_900Black', color: c.text.primary },
}));
