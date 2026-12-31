import type { ReactNode } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { ChevronDown, ChevronRight } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import FitText from '@/ui/FitText';
import { haptic } from '@/utils/haptics';
import { vsPrevText } from '@/utils/wydatkiData';

/**
 * Wspólny wygląd zakładek okna Wydatki (2026-12-29): Stałe, Jedzenie, Zmienne i Wpływy miały trzy kopie tego samego
 * wiersza, w których pasek stał obok nazwy i ucinał ją do „Salon Samoc…”. Teraz nazwa ma całą szerokość (2 linie),
 * a pasek leży pod spodem. Nagłówek bez nazwy miesiąca — miesiąc jest już u góry okna.
 */
export function BreakdownCard({ title, total, changePercent, previousTotal, children }: {
  title: string; total: string; changePercent?: number | null; previousTotal?: string; children: ReactNode;
}) {
  const s = makeS();
  return (
    <View style={s.card}>
      <View style={s.head}>
        <Text style={s.title} numberOfLines={1}>{title}</Text>
        <FitText style={s.total} minimumFontScale={0.6}>{total}</FitText>
      </View>
      {previousTotal != null && <Text style={s.compare}>{vsPrevText(changePercent ?? null, previousTotal)}</Text>}
      {children}
    </View>
  );
}

export function BreakdownRow({ label, sub, amount, pct, color, extra, open, onPress }: {
  label: string; sub?: string; amount: string;
  /** Udział względem największej pozycji, 0–1. */
  pct: number;
  color?: string; extra?: ReactNode;
  /** Rozwijana pozycja: true/false = strzałka w dół/w bok. */
  open?: boolean;
  onPress?: () => void;
}) {
  const s = makeS();
  const Arrow = open ? ChevronDown : ChevronRight;
  return (
    <TouchableOpacity style={s.row} onPress={onPress && (() => { haptic.tap(); onPress(); })} disabled={!onPress} activeOpacity={0.7}>
      <View style={s.line}>
        {color ? <View style={[s.dot, { backgroundColor: color }]} /> : null}
        <View style={s.names}>
          <Text style={s.label} numberOfLines={2}>{label}</Text>
          {sub ? <Text style={s.sub} numberOfLines={1}>{sub}</Text> : null}
        </View>
        {extra}
        <Text style={s.amount} numberOfLines={1}>{amount}</Text>
        <Arrow size={15} color={onPress ? colors.text.muted : 'transparent'} />
      </View>
      <View style={s.track}><View style={[s.fill, { width: `${Math.max(2, Math.min(1, pct) * 100)}%` }, color ? { backgroundColor: color } : null]} /></View>
    </TouchableOpacity>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  card: { backgroundColor: c.ui.in, borderRadius: radius.lg, padding: spacing[3] },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing[3] },
  title: { fontSize: 15, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  total: { flexShrink: 1, fontSize: 20, fontFamily: 'Inter_900Black', color: c.text.bright, fontVariant: ['tabular-nums'], letterSpacing: -0.5 },
  compare: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: 2 },
  row: { minHeight: 48, justifyContent: 'center', gap: 6, paddingVertical: 6 },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  dot: { width: 9, height: 9, borderRadius: 5 },
  names: { flex: 1, minWidth: 0 },
  label: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  sub: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: 1 },
  amount: { flexShrink: 0, fontSize: 14, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, fontVariant: ['tabular-nums'] },
  track: { height: 4, borderRadius: 2, backgroundColor: c.ui.in2, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 2, backgroundColor: c.text.secondary },
}));
