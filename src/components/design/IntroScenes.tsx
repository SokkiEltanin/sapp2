import { memo, useMemo } from 'react';
import { Animated, PixelRatio, StyleSheet, View, useWindowDimensions } from 'react-native';
import { coverCells, logoCells, type IntroKind } from '@/utils/introArt';
import { colors } from '@/theme/colors';
import { SKIN } from '@/theme/mode';
import { SKIN_TONES } from '@/theme/skins';
import { rng } from './pixelAnim';
import Pet from './Pet';

// Sceny animacji startu (2027-01-02). Wszystkie jadą na jednej wartości `t` 0→1 (natywny sterownik) i ruszają tylko
// transformy i przezroczystość kilku warstw; gwiazdy i piksele to zwykłe View w środku warstwy, bez osobnej animacji.
// Pierwsza klatka (t = 0) każdej sceny = czarne tło, logo rysuje BootIntro: natywny splash schodzi niezauważenie.
type T = Animated.Value;
const INK = '#D6D6D6';
const K = 200 / 1024; // jednostka logo → dp (SPLASH_LOGO_DP)
const at = (t: T, inputRange: number[], outputRange: number[] | string[]) => t.interpolate({ inputRange, outputRange: outputRange as number[], extrapolate: 'clamp' });

/** Tło i logo pod sceną: kiedy gasną. */
export function sceneBase(kind: IntroKind, t: T) {
  switch (kind) {
    case 'stars': return { bg: at(t, [0, 0.4, 0.95], [1, 1, 0]), logo: at(t, [0, 0.2], [1, 0]), scale: 1 as const };
    case 'warp': return { bg: at(t, [0, 0.55, 0.95], [1, 1, 0]), logo: at(t, [0, 0.35, 0.62], [1, 1, 0]), scale: at(t, [0, 0.14, 0.4, 0.65], [1, 0.9, 1.5, 6]) };
    case 'pixel': return { bg: at(t, [0, 0.02], [1, 0]), logo: at(t, [0, 0.1], [1, 0]), scale: 1 as const };
    case 'pet': return { bg: at(t, [0, 0.3, 0.31], [1, 1, 0]), logo: at(t, [0, 0.2], [1, 0]), scale: at(t, [0, 0.08, 0.22], [1, 1.06, 0.7]) };
    default: return { bg: at(t, [0, 1], [1, 0]), logo: at(t, [0, 1], [1, 0]), scale: 1 as const };
  }
}

// ── „S” rozsypuje się w gwiazdy ──
function Stars({ t }: { t: T }) {
  const layers = useMemo(() => {
    const r = rng(7), out: { x: number; y: number; d: number; o: number; plus: boolean }[][] = [[], [], [], [], []];
    for (const c of logoCells(38)) {
      const big = r() > 0.9;
      out[Math.floor(r() * 5)].push({ x: (c.x + (r() - 0.5) * 20) * K, y: (c.y + (r() - 0.5) * 20) * K, d: 0.9 + r() * 1.3, o: 0.55 + r() * 0.45, plus: big });
    }
    return out;
  }, []);
  return (
    <>
      {layers.map((dots, i) => {
        const grow = 2.2 + i * 1.1;
        return (
          <Animated.View key={i} style={[s.center, { opacity: at(t, [0, 0.16, 0.3 + i * 0.04, 0.5, 0.72 + i * 0.06], [0, 1, 0.6, 1, 0]),
            transform: [{ rotate: at(t, [0, 0.2, 1], ['0deg', '0deg', `${(i % 2 ? 1 : -1) * (5 + i * 2)}deg`]) }, { scale: at(t, [0, 0.2, 0.4, 0.7, 1], [1, 1, 1 + grow * 0.12, 1 + grow * 0.5, 1 + grow]) }] }]}>
            <View style={s.zero}>{dots.map((p, n) => p.plus
              ? <View key={n} style={{ position: 'absolute', left: p.x, top: p.y }}>
                <View style={[s.dot, { left: -2.4, top: -0.35, width: 4.8, height: 0.7 }]} /><View style={[s.dot, { left: -0.35, top: -2.4, width: 0.7, height: 4.8 }]} />
              </View>
              : <View key={n} style={[s.dot, { left: p.x - p.d / 2, top: p.y - p.d / 2, width: p.d, height: p.d, borderRadius: p.d, opacity: p.o }]} />)}</View>
          </Animated.View>
        );
      })}
    </>
  );
}

// ── Lot przez gwiazdy ──
function Warp({ t }: { t: T }) {
  const { width, height } = useWindowDimensions();
  const layers = useMemo(() => {
    const r = rng(21), far = Math.hypot(width, height) / 2;
    return [0, 1, 2, 3].map(() => Array.from({ length: 20 }, () => {
      const a = r() * Math.PI * 2, d = 26 + Math.sqrt(r()) * far * 0.8;
      return { x: Math.cos(a) * d, y: Math.sin(a) * d, a, len: 2 + d * 0.07, th: 1 + r() * 0.9, o: 0.5 + r() * 0.5 };
    }));
  }, [width, height]);
  return (
    <>
      {layers.map((stars, i) => {
        const from = i * 0.09;
        return (
          <Animated.View key={i} style={[s.center, { opacity: at(t, [from, from + 0.12, from + 0.45, from + 0.62], [0, 1, 1, 0]),
            transform: [{ scale: at(t, [from, from + 0.2, from + 0.4, from + 0.62], [0.12, 0.34, 1, 3.2]) }] }]}>
            <View style={s.zero}>{stars.map((p, n) => <View key={n} style={[s.dot, { left: p.x - p.len / 2, top: p.y - p.th / 2, width: p.len, height: p.th, borderRadius: p.th, opacity: p.o, transform: [{ rotate: `${p.a}rad` }] }]} />)}</View>
          </Animated.View>
        );
      })}
    </>
  );
}

// ── Ekran rozpada się na piksele ──
const GROUPS = 12;
function Pixels({ t }: { t: T }) {
  const { width, height } = useWindowDimensions();
  const size = PixelRatio.roundToNearestPixel(Math.max(36, width / 9));
  const cover = useMemo(() => {
    const out: { x: number; y: number }[][] = Array.from({ length: GROUPS }, () => []);
    for (const c of coverCells(width, height, size, GROUPS, rng(5))) out[c.group].push(c);
    return out;
  }, [width, height, size]);
  const STEP = 36;
  const px = PixelRatio.roundToNearestPixel(STEP * K), gap = PixelRatio.roundToNearestPixel(0.9);
  const logo = useMemo(() => {
    const r = rng(11), out: { x: number; y: number }[][] = [[], [], [], [], []];
    for (const c of logoCells(STEP)) out[Math.floor(r() * 5)].push({ x: Math.floor(c.x / STEP) * px, y: Math.floor(c.y / STEP) * px });
    return out;
  }, [px]);
  return (
    <>
      {cover.map((cells, i) => {
        const off = 0.28 + (i / GROUPS) * 0.66;
        return (
          <Animated.View key={i} style={[StyleSheet.absoluteFill, { opacity: at(t, [0, off, off + 0.03], [1, 1, 0]) }]}>
            {cells.map((c, n) => <View key={n} style={{ position: 'absolute', left: c.x, top: c.y, width: size + 1, height: size + 1, backgroundColor: '#000000' }} />)}
          </Animated.View>
        );
      })}
      {logo.map((cells, i) => {
        const go = 0.16 + i * 0.07;
        return (
          <Animated.View key={`l${i}`} style={[s.center, { opacity: at(t, [0, 0.08, go + 0.14, go + 0.3], [0, 1, 1, 0]),
            transform: [{ translateY: at(t, [go, go + 0.1, go + 0.2, go + 0.3], [0, 16, 70, 170]) }] }]}>
            <View style={s.zero}>{cells.map((c, n) => <View key={n} style={{ position: 'absolute', left: c.x, top: c.y, width: px - gap, height: px - gap, backgroundColor: INK }} />)}</View>
          </Animated.View>
        );
      })}
    </>
  );
}

// ── Zwierzak motywu wyskakuje na tle w kolorze motywu ──
const CONFETTI = Array.from({ length: 10 }, (_, i) => ({ a: (i / 10) * Math.PI * 2 + 0.3, d: i % 2 ? 128 : 102, size: i % 3 === 0 ? 10 : 7 }));
const HOT = (SKIN && SKIN_TONES[SKIN].hot) || [INK, INK];
function PetScene({ t }: { t: T }) {
  const { width, height } = useWindowDimensions();
  const d = Math.hypot(width, height) + 40;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: at(t, [0, 0.84, 1], [1, 1, 0]) }]}>
      <Animated.View style={{ position: 'absolute', left: (width - d) / 2, top: (height - d) / 2, width: d, height: d, borderRadius: d / 2, backgroundColor: colors.bg.primary,
        opacity: at(t, [0, 0.01], [0, 1]), transform: [{ scale: at(t, [0, 0.04, 0.14, 0.3], [0.001, 0.05, 0.4, 1]) }] }} />
      <Animated.View style={[s.center, { opacity: at(t, [0.36, 0.42, 0.7, 0.84], [0, 1, 1, 0]), transform: [{ scale: at(t, [0.34, 0.46, 0.56, 0.84], [0.3, 0.9, 1.04, 1.12]) }, { rotate: at(t, [0.34, 0.84], ['-16deg', '10deg']) }] }]}>
        <View style={s.zero}>{CONFETTI.map((c, i) => <View key={i} style={{ position: 'absolute', left: Math.cos(c.a) * c.d - c.size / 2, top: Math.sin(c.a) * c.d - c.size / 2, width: c.size, height: c.size, backgroundColor: HOT[i % 2] }} />)}</View>
      </Animated.View>
      <Animated.View style={[s.pet, { opacity: at(t, [0.2, 0.26], [0, 1]), transform: [
        { translateY: at(t, [0.2, 0.36, 0.44, 0.52, 0.6, 0.67, 0.73], [90, -12, 0, 0, -20, 0, 0]) },
        { scaleX: at(t, [0.2, 0.34, 0.44, 0.5, 0.56, 0.6, 0.67, 0.73], [0.4, 0.96, 1.1, 1, 1.06, 0.97, 1.06, 1]) },
        { scaleY: at(t, [0.2, 0.34, 0.44, 0.5, 0.56, 0.6, 0.67, 0.73], [0.4, 1.08, 0.88, 1, 0.92, 1.05, 0.93, 1]) },
      ] }]}>
        <Pet px={8} />
      </Animated.View>
    </Animated.View>
  );
}

export default memo(function IntroScene({ kind, t }: { kind: IntroKind; t: T }) {
  if (kind === 'stars') return <Stars t={t} />;
  if (kind === 'warp') return <Warp t={t} />;
  if (kind === 'pixel') return <Pixels t={t} />;
  if (kind === 'pet') return <PetScene t={t} />;
  return null;
});

const s = StyleSheet.create({
  // punkt zerowy na środku ekranu: dzieci mają współrzędne względem niego, a skala warstwy rośnie ze środka
  // (warstwa zajmuje cały ekran, żeby przezroczystość na Androidzie nie przycięła dzieci do pustego pola)
  center: { ...StyleSheet.absoluteFillObject },
  zero: { position: 'absolute', left: '50%', top: '50%', width: 0, height: 0 },
  dot: { position: 'absolute', backgroundColor: INK },
  pet: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
});
