import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Dimensions, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { create } from 'zustand';
import { usePathname } from 'expo-router';
import { radius, spacing, themedStyles } from '@/theme';
import { colors } from '@/theme/colors';
import { measureSpot, type Box } from '@/services/spots';
import { useOnboardingStore } from '@/store/onboardingStore';
import { bubblePlace, tourFromPath, TOURS, visibleBox, type TourKey, type TourStep } from '@/utils/tours';
import { haptic } from '@/utils/haptics';

/** Pokaż podpowiedzi zakładki teraz (z ekranu Przewodnik), niezależnie od tego, czy już były. */
export const useTour = create<{ ask: TourKey | null }>(() => ({ ask: null }));

const PAD = 6, R = 18;
/** Cały ekran z wyciętym zaokrąglonym otworem (even-odd). */
function holePath(w: number, h: number, b: Box): string {
  const x = b.x - PAD, y = b.y - PAD, W = b.w + PAD * 2, H = b.h + PAD * 2, r = Math.min(R, W / 2, H / 2);
  return `M0 0H${w}V${h}H0Z M${x + r} ${y}H${x + W - r}A${r} ${r} 0 0 1 ${x + W} ${y + r}V${y + H - r}A${r} ${r} 0 0 1 ${x + W - r} ${y + H}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + H - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
}

/** Miejsce tak, jak je widać: bez części schowanej pod dolnym paskiem (na komputerze paska nie ma). */
async function seen(id: string): Promise<Box | null> {
  // Praca, Wymiany, Pojazdy i Stałe opłaty nakrywają zakładki, więc ich dolny pasek ich nie dotyczy.
  const [b, nav] = await Promise.all([measureSpot(id), /^(nav|work|rep|veh|subs|note|bank)-/.test(id) ? null : measureSpot('nav-tabs')]);
  return b && visibleBox(b, nav ? nav.y - 6 : Dimensions.get('window').height);
}

/**
 * Podpowiedzi na ekranach (2026-12-29): podświetla prawdziwe kafelki i mówi, co to jest. Samo przy pierwszym wejściu na zakładkę
 * po przewodniku startowym (`onboardingStore.tours`), potem z ekranu Przewodnik. Jedno dla całej appki, w app/_layout.tsx.
 */
export default function TourOverlay() {
  const s = makeS();
  const tab = tourFromPath(usePathname());
  const { done, tours } = useOnboardingStore();
  const ask = useTour((x) => x.ask);
  const [run, setRun] = useState<{ tab: TourKey; auto: boolean; steps: TourStep[]; i: number } | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [win, setWin] = useState({ w: 0, h: 0 });
  const [bubbleH, setBubbleH] = useState(150);
  const root = useRef<View>(null);

  const auto = done && !!tab && tours.includes(tab);
  useEffect(() => {
    if (run || !tab || (ask ? ask !== tab : !auto)) return;
    // Chwila na wejście ekranu i ułożenie kafelków.
    let live = true;
    const t = setTimeout(async () => {
      const boxes = await Promise.all(TOURS[tab].map((x) => seen(x.spot)));
      if (!live) return;
      const steps = TOURS[tab].filter((_, i) => boxes[i]);
      useTour.setState({ ask: null });
      if (steps.length) setRun({ tab, auto: !ask, steps, i: 0 });
    }, ask ? 450 : 900);
    return () => { live = false; clearTimeout(t); };
  }, [ask, auto, run, tab]);

  const end = useCallback((skip: boolean) => {
    const st = useOnboardingStore.getState();
    // „Pomiń” przy podpowiedziach, które wyszły same = nie chcę ich też na innych ekranach.
    if (run) st.setTours(skip && run.auto ? [] : st.tours.filter((t) => t !== run.tab));
    setRun(null); setBox(null);
  }, [run]);
  const next = useCallback(() => {
    if (!run) return;
    if (run.i + 1 >= run.steps.length) end(false); else setRun({ ...run, i: run.i + 1 });
  }, [run, end]);

  useEffect(() => {
    if (!run) return;
    if (tab !== run.tab) { setRun(null); setBox(null); return; }
    let live = true;
    void Promise.all([seen(run.steps[run.i].spot), new Promise<Box | null>((r) => {
      if (root.current) root.current.measureInWindow((x, y, w, h) => r({ x, y, w, h })); else r(null);
    })]).then(([b, o]) => {
      if (!live) return;
      if (!b || !o) { next(); return; }
      setWin({ w: o.w, h: o.h });
      setBox({ x: b.x - o.x, y: b.y - o.y, w: b.w, h: b.h });
    });
    return () => { live = false; };
  }, [run, tab]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!run) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { end(true); return true; });
    return () => sub.remove();
  }, [run, end]);

  if (!run) return null;
  const step = run.steps[run.i], last = run.i + 1 === run.steps.length;
  const at = box ? bubblePlace(box, win, bubbleH) : null;
  return (
    <View ref={root} style={StyleSheet.absoluteFill} collapsable={false} accessibilityViewIsModal>
      {box && at && (
        <>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => { haptic.tap(); next(); }} accessibilityLabel={last ? 'Gotowe' : 'Dalej'}>
            <Svg width={win.w} height={win.h}>
              <Path d={holePath(win.w, win.h, box)} fill="#000" fillOpacity={0.78} fillRule="evenodd" />
              <Rect x={box.x - PAD} y={box.y - PAD} width={box.w + PAD * 2} height={box.h + PAD * 2} rx={R} fill="none" stroke="#fff" strokeWidth={2} />
            </Svg>
          </Pressable>
          <View style={[s.bubble, { top: at.top, left: at.left, width: at.width }]} onLayout={(e) => setBubbleH(e.nativeEvent.layout.height)}>
            <Text style={s.title} accessibilityRole="header">{step.title}</Text>
            <Text style={s.text} accessibilityLiveRegion="polite">{step.text}</Text>
            <View style={s.foot}>
              <Text style={s.count}>{run.i + 1} / {run.steps.length}</Text>
              {!last && <TouchableOpacity style={s.skip} onPress={() => { haptic.tap(); end(true); }} accessibilityRole="button"><Text style={s.skipTxt}>Pomiń</Text></TouchableOpacity>}
              <TouchableOpacity style={s.btn} onPress={() => { haptic.tap(); next(); }} activeOpacity={0.8} accessibilityRole="button">
                <Text style={s.btnTxt}>{last ? 'Gotowe' : 'Dalej'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </>
      )}
    </View>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  bubble: { position: 'absolute', backgroundColor: c.bg.pop, borderRadius: radius.xl, padding: spacing[4], gap: spacing[1] },
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary },
  text: { fontSize: 14, fontFamily: 'Inter_500Medium', color: c.text.secondary, lineHeight: 20 },
  foot: { flexDirection: 'row', alignItems: 'center', marginTop: spacing[2] },
  count: { flex: 1, fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, fontVariant: ['tabular-nums'] },
  skip: { height: 44, paddingHorizontal: spacing[4], justifyContent: 'center' },
  skipTxt: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  btn: { height: 44, minWidth: 96, paddingHorizontal: spacing[4], borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.text.primary },
  btnTxt: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.bg.primary },
}));
