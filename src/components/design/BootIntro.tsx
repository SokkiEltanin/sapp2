import { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import Svg, { Path } from 'react-native-svg';
import { LOGO_PATHS } from '@/ui/Logo';

// Start appki (2026-12-15, user: „najpierw jedno logo, potem skacze na drugie — zrób ładniej, loading pod nasz styl”).
// Było: natywny splash (duże S) → JS-owy ekran z małym S i kółkiem → Dashboard, a duże S prześwitywało nad nim.
// Teraz: natywny splash trzyma się (preventAutoHideAsync w app/_layout.tsx), aż appka jest gotowa. Pod nim leży
// ta nakładka z TYM SAMYM logo w TYM SAMYM miejscu (splash.png = logo.svg 1024×1024, `imageWidth` 200 dp, środek
// ekranu) — więc zdjęcie natywnego splasha niczego nie zmienia na ekranie. Potem trzy pasy „S” rozjeżdżają się
// na boki (góra i dół w lewo, środek w prawo), a czarne tło znika i odsłania appkę.
// Gdy start trwa dłużej niż HOLD_MS (wolne logowanie), natywny splash znika wcześniej, a pasy spokojnie
// pulsują po kolei — zamiast systemowego kółka.
// Animujemy tylko transformy/przezroczystość wrapperów (CLAUDE.md #6), każdy pas to osobne Svg z całym viewBoxem,
// więc złożone razem dają dokładnie znak z logo.
export const SPLASH_LOGO_DP = 200;   // = imageWidth splasha w app.json
const HOLD_MS = 2500;
const OUT = [-1, 1, -1];             // kierunek odjazdu pasów

export default function BootIntro({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const bars = useRef(LOGO_PATHS.map(() => ({ x: new Animated.Value(0), o: new Animated.Value(1) }))).current;
  const bg = useRef(new Animated.Value(1)).current;
  const pulse = useRef<Animated.CompositeAnimation | null>(null);
  const nativeHidden = useRef(false);

  const hideNative = () => {
    if (nativeHidden.current) return;
    nativeHidden.current = true;
    SplashScreen.hideAsync().catch(() => {});
  };

  // Długi start: natywny splash znika, pasy pulsują po kolei (jak trzy kropki „piszę…”).
  useEffect(() => {
    const t = setTimeout(() => {
      if (ready) return;
      hideNative();
      pulse.current = Animated.loop(Animated.stagger(160, bars.map((b) => Animated.sequence([
        Animated.timing(b.o, { toValue: 0.35, duration: 380, easing: Easing.inOut(Easing.quad), useNativeDriver: true, isInteraction: false }),
        Animated.timing(b.o, { toValue: 1, duration: 380, easing: Easing.inOut(Easing.quad), useNativeDriver: true, isInteraction: false }),
      ]))));
      pulse.current.start();
    }, HOLD_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!ready) return;
    hideNative();
    pulse.current?.stop();
    // Klatka zapasu: natywny splash schodzi z ekranu, zanim ruszy animacja (inaczej start byłby pod nim).
    const t = setTimeout(() => {
      const ease = Easing.bezier(0.6, 0, 0.3, 1);
      Animated.parallel([
        Animated.stagger(55, bars.map((b, i) => Animated.parallel([
          Animated.timing(b.x, { toValue: OUT[i] * 70, duration: 420, easing: ease, useNativeDriver: true }),
          Animated.timing(b.o, { toValue: 0, duration: 380, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        ]))),
        Animated.timing(bg, { toValue: 0, duration: 360, delay: 160, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      ]).start(() => onDone());
    }, Platform.OS === 'android' ? 120 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  return (
    <Animated.View pointerEvents={ready ? 'none' : 'auto'} style={[StyleSheet.absoluteFill, s.root, { opacity: bg }]}>
      <View style={s.logo}>
        {LOGO_PATHS.map((d, i) => (
          <Animated.View key={d} style={[StyleSheet.absoluteFill, { opacity: bars[i].o, transform: [{ translateX: bars[i].x }] }]}>
            <Svg width={SPLASH_LOGO_DP} height={SPLASH_LOGO_DP} viewBox="0 0 1024 1024"><Path d={d} fill="#D6D6D6" /></Svg>
          </Animated.View>
        ))}
      </View>
    </Animated.View>
  );
}

// Stałe kolory (nie themedStyles): natywny splash jest zawsze czarny z logo #D6D6D6, nakładka musi być identyczna
// także w jasnym motywie — jasna appka pojawia się dopiero, gdy nakładka znika.
const s = StyleSheet.create({
  root: { backgroundColor: '#000000', alignItems: 'center', justifyContent: 'center', zIndex: 1000, elevation: 1000 },
  logo: { width: SPLASH_LOGO_DP, height: SPLASH_LOGO_DP },
});
