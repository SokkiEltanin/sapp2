import { createContext, memo, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Platform, StyleSheet, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import FitText from '@/ui/FitText';
import { RawText } from '@/i18n/rn';
import { rng } from '@/components/design/pixelAnim';

// Animacje „Twojego roku” (2026-12-31, user: „liczby fajnie jakby były animowane, więcej koloru”). Każdy element startuje,
// gdy jego strona jest na ekranie (`PageCtx.on`), z własnym opóźnieniem. `move: false` (animacje wyłączone w Ustawieniach
// albo w telefonie) = od razu stan końcowy. Same przesunięcia i przezroczystość, bez zmian układu.
const NATIVE = Platform.OS !== 'web';
export const PageCtx = createContext<{ on: boolean; move: boolean }>({ on: true, move: false });

function useEnter(delay: number, ms: number): Animated.Value {
  const { on, move } = useContext(PageCtx);
  const a = useRef(new Animated.Value(move ? 0 : 1)).current;
  const played = useRef(false); // strona, z której schodzimy, zostaje na ekranie (2026-12-31: znikała od razu po „Dalej”)
  useEffect(() => {
    if (!move) { a.setValue(1); return; }
    if (!on || played.current) return;
    a.setValue(0); played.current = true;
    const t = Animated.timing(a, { toValue: 1, duration: ms, delay, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE });
    t.start();
    return () => { t.stop(); a.setValue(1); };
  }, [on, move, a, delay, ms]);
  return a;
}
const mix = (a: Animated.Value, from: number, to: number) => a.interpolate({ inputRange: [0, 1], outputRange: [from, to] });

/** Wjazd od dołu (albo z boku, `x`) z pojawieniem się. */
export function Rise({ delay = 0, ms = 460, x = 0, y = 18, style, children }: { delay?: number; ms?: number; x?: number; y?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const a = useEnter(delay, ms);
  return <Animated.View style={[style, { opacity: a.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1] }), transform: [{ translateX: mix(a, x, 0) }, { translateY: mix(a, x ? 0 : y, 0) }] }]}>{children}</Animated.View>;
}

/** Ikona: wyskakuje z lekkim przerostem. */
export function Pop({ children }: { children: ReactNode }) {
  const a = useEnter(0, 520);
  return <Animated.View style={{ alignSelf: 'flex-start', opacity: a.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }), transform: [{ scale: a.interpolate({ inputRange: [0, 0.65, 1], outputRange: [0.4, 1.12, 1] }) }] }}>{children}</Animated.View>;
}

/** Liczba naliczana od zera. Przerysowuje się tylko ona. */
export const Count = memo(function Count({ v, fmt, unit, style, unitStyle, delay = 150, ms = 1100, fit }: {
  v: number; fmt: (n: number) => string; unit?: string; style?: StyleProp<TextStyle>; unitStyle?: StyleProp<TextStyle>; delay?: number; ms?: number; fit?: boolean;
}) {
  const { on, move } = useContext(PageCtx);
  const [n, setN] = useState(move ? 0 : v);
  const played = useRef(false);
  useEffect(() => {
    if (!move) { setN(v); return; }
    if (!on) return;
    if (played.current) { setN(v); return; }
    played.current = true; setN(0);
    let raf = 0;
    const t0 = Date.now() + delay;
    const tick = () => {
      const p = Math.min(1, Math.max(0, (Date.now() - t0) / ms));
      setN(p >= 1 ? v : v * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); setN(v); };
  }, [on, move, v, delay, ms]);
  const label = `${fmt(v)}${unit ? ` ${unit}` : ''}`;
  const body = <>{fmt(n)}{unit ? <RawText style={unitStyle}>{` ${unit}`}</RawText> : null}</>;
  return fit ? <FitText style={style} accessibilityLabel={label}>{body}</FitText> : <RawText style={style} accessibilityLabel={label}>{body}</RawText>;
});

/** Słupek pionowy: rośnie od dołu (przesunięcie w okienku, bez zmiany wysokości). */
export function GrowBar({ h, color, delay }: { h: number; color: string; delay: number }) {
  const a = useEnter(delay, 620);
  return (
    <View style={{ width: '100%', height: h, overflow: 'hidden', borderRadius: 4 }}>
      <Animated.View style={{ height: h, borderRadius: 4, backgroundColor: color, transform: [{ translateY: mix(a, h, 0) }] }} />
    </View>
  );
}

/** Pasek poziomy: wjeżdża od lewej. */
export function FillBar({ pct, color, delay }: { pct: number; color: string; delay: number }) {
  const a = useEnter(delay, 760);
  return (
    <View style={{ width: `${Math.max(2, Math.min(100, pct))}%`, height: '100%', overflow: 'hidden', borderRadius: 4 }}>
      <Animated.View style={{ height: '100%', borderRadius: 4, backgroundColor: color, transform: [{ translateX: mix(a, -560, 0) }] }} />
    </View>
  );
}

/** Wystrzał pikseli zza ikony (początek, rekordy, koniec). */
export const Burst = memo(function Burst({ colors, n = 26, seed = 7, x = 60, y = 60, r = 190 }: { colors: string[]; n?: number; seed?: number; x?: number; y?: number; r?: number }) {
  const a = useEnter(120, 1500);
  const bits = useMemo(() => {
    const rnd = rng(seed);
    return Array.from({ length: n }, (_, i) => {
      const ang = (i / n) * Math.PI * 2 + rnd() * 0.4, d = r * (0.45 + rnd() * 0.55);
      return { dx: Math.cos(ang) * d, dy: Math.sin(ang) * d, s: 5 + Math.round(rnd() * 3), c: colors[i % colors.length], fall: 40 + rnd() * 70 };
    });
  }, [n, seed, r, colors]);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: x, top: y }}>
      {bits.map((b, i) => (
        <Animated.View key={i} style={{
          position: 'absolute', width: b.s, height: b.s, backgroundColor: b.c,
          opacity: a.interpolate({ inputRange: [0, 0.05, 0.6, 1], outputRange: [0, 1, 1, 0] }),
          transform: [{ translateX: mix(a, 0, b.dx) }, { translateY: a.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, b.dy * 0.8, b.dy + b.fall] }) }],
        }} />
      ))}
    </View>
  );
});

/** Poświata strony u góry ekranu; przy zmianie strony nowa pojawia się na starej. */
export function Glow({ color }: { color: string }) {
  const [pair, setPair] = useState<[string, string]>([color, color]);
  const a = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (pair[1] === color) return;
    a.setValue(0);
    setPair([pair[1], color]);
  }, [color, pair, a]);
  useEffect(() => { Animated.timing(a, { toValue: 1, duration: 380, useNativeDriver: NATIVE }).start(); }, [pair, a]);
  const layer = (c: string) => <LinearGradient colors={[`${c}3D`, `${c}14`, `${c}00`]} locations={[0, 0.35, 0.75]} style={StyleSheet.absoluteFill} />;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: mix(a, 1, 0) }]}>{layer(pair[0])}</Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: a }]}>{layer(pair[1])}</Animated.View>
    </View>
  );
}
