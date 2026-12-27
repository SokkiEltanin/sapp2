import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { View, Image, PanResponder, StyleSheet, type LayoutChangeEvent } from 'react-native';
import { useActive } from '@/components/design/pixelAnim';
import { DEFAULT_CAR_PAINT, rimColorOf, type CarLook, type CarBody } from '@/types/vehicles';
import { HERO, type HeroSet } from './carHero';
import { isLight } from '@/theme/mode';
import { useWeatherStore } from '@/store/weatherStore';
import { isDarkAt, resolveCarLights } from '@/utils/carAuto';
import { renderPaint } from '@/utils/carPaint';

// Auto na Dashboardzie (2026-11-29, user: "zamiast kafelka notatek prosty model 3D mojego auta —
// Skoda Octavia II — lekki i dobrze wyglądający"). Bez silnika 3D w appce: 24 widoki co 15°
// wyrenderowane z modelu .glb do arkuszy (jak odtworzyć: scripts/car-render/README.md). Kolor lakieru
// wybiera user (Pojazdy → Edytuj, 2026-11-29: "szary, matowy, wybór koloru z podglądem"), więc auto jest
// złożone z 3 warstw: REST (szyby, koła, światła, grill, tablica, cień), MASK (kształt lakieru, barwiony
// `tintColor` na kolor usera) i SHADE (matowe cieniowanie: czarny z przezroczystością) — dowolny kolor
// bez osobnych obrazków. Przeciągnięcie palcem w poziomie obraca auto; przy
// pierwszym pokazaniu w sesji jeden spokojny obrót (bez obrotu, gdy "Animacje kafli" wyłączone).
const REST = require('../../../assets/car/octavia-rest.webp');
const MASK = require('../../../assets/car/octavia-mask.webp');
const SHADE = require('../../../assets/car/octavia-shade.webp');
// Odblaski lakieru (2026-11-29, user: "poziom matowienia / metaliku") — biały z alfą, opacity = `gloss`.
const SPEC = require('../../../assets/car/octavia-spec.webp');
// Felgi i światła (2026-12-08): REST już bez kół; koła = osobny arkusz wariantu (wzór × kolor), światła =
// świecące części z wpieczoną poświatą — moc = opacity, migacz = miganie opacity co 400 ms (tylko gdy kafel aktywny).
const WHEELS: Record<string, number> = {
  'hub-silver': require('../../../assets/car/octavia-wheel-hub-silver.webp'),
  'hub-graphite': require('../../../assets/car/octavia-wheel-hub-graphite.webp'),
  'hub-black': require('../../../assets/car/octavia-wheel-hub-black.webp'),
  'alu-silver': require('../../../assets/car/octavia-wheel-alu-silver.webp'),
  'alu-graphite': require('../../../assets/car/octavia-wheel-alu-graphite.webp'),
  'alu-black': require('../../../assets/car/octavia-wheel-alu-black.webp'),
};
const L_FRONT = require('../../../assets/car/octavia-light-front.webp');
const L_REAR = require('../../../assets/car/octavia-light-rear.webp');
const L_LEFT = require('../../../assets/car/octavia-light-left.webp');
const L_RIGHT = require('../../../assets/car/octavia-light-right.webp');
// Typy nadwozia (2026-12-12): te same warstwy co Klasyk (scripts/car-render/body.html) — REST bez felg, felgi w 3 kolorach,
// światła przód/tył/migacze. Wzór felgi (kołpak/alu) tylko w Klasyku — w bryłach felga jest z modelu.
// Jednoślady (2026-12-13): felgi/światła tylko tam, gdzie model je ma (motocykl: wszystko, hulajnoga: felgi + przód/tył,
// skuter: felgi wycięte strefą z tekstury, rower/motorower: sam lakier) — brak warstwy = brak opcji w edytorze (CarLookEditor, `bodyHas`).
type BodySet = { rest: number; mask: number; shade: number; spec: number; wheel?: Record<string, number>; front?: number; rear?: number; left?: number; right?: number; beamLow?: number; beamHigh?: number };
const BODY: Record<Exclude<CarBody, 'octavia'>, BodySet> = {
  hatchback: {
    rest: require('../../../assets/car/hatchback-rest.webp'), mask: require('../../../assets/car/hatchback-mask.webp'), shade: require('../../../assets/car/hatchback-shade.webp'), spec: require('../../../assets/car/hatchback-spec.webp'),
    wheel: { silver: require('../../../assets/car/hatchback-wheel-silver.webp'), graphite: require('../../../assets/car/hatchback-wheel-graphite.webp'), black: require('../../../assets/car/hatchback-wheel-black.webp') },
    front: require('../../../assets/car/hatchback-light-front.webp'), rear: require('../../../assets/car/hatchback-light-rear.webp'),
    beamLow: require('../../../assets/car/hatchback-beam-low.webp'), beamHigh: require('../../../assets/car/hatchback-beam-high.webp'), left: require('../../../assets/car/hatchback-light-left.webp'), right: require('../../../assets/car/hatchback-light-right.webp'),
  },
  sedan: {
    rest: require('../../../assets/car/sedan-rest.webp'), mask: require('../../../assets/car/sedan-mask.webp'), shade: require('../../../assets/car/sedan-shade.webp'), spec: require('../../../assets/car/sedan-spec.webp'),
    wheel: { silver: require('../../../assets/car/sedan-wheel-silver.webp'), graphite: require('../../../assets/car/sedan-wheel-graphite.webp'), black: require('../../../assets/car/sedan-wheel-black.webp') },
    front: require('../../../assets/car/sedan-light-front.webp'), rear: require('../../../assets/car/sedan-light-rear.webp'),
    beamLow: require('../../../assets/car/sedan-beam-low.webp'), beamHigh: require('../../../assets/car/sedan-beam-high.webp'), left: require('../../../assets/car/sedan-light-left.webp'), right: require('../../../assets/car/sedan-light-right.webp'),
  },
  kombi: {
    rest: require('../../../assets/car/kombi-rest.webp'), mask: require('../../../assets/car/kombi-mask.webp'), shade: require('../../../assets/car/kombi-shade.webp'), spec: require('../../../assets/car/kombi-spec.webp'),
    wheel: { silver: require('../../../assets/car/kombi-wheel-silver.webp'), graphite: require('../../../assets/car/kombi-wheel-graphite.webp'), black: require('../../../assets/car/kombi-wheel-black.webp') },
    front: require('../../../assets/car/kombi-light-front.webp'), rear: require('../../../assets/car/kombi-light-rear.webp'),
    beamLow: require('../../../assets/car/kombi-beam-low.webp'), beamHigh: require('../../../assets/car/kombi-beam-high.webp'), left: require('../../../assets/car/kombi-light-left.webp'), right: require('../../../assets/car/kombi-light-right.webp'),
  },
  liftback: {
    rest: require('../../../assets/car/liftback-rest.webp'), mask: require('../../../assets/car/liftback-mask.webp'), shade: require('../../../assets/car/liftback-shade.webp'), spec: require('../../../assets/car/liftback-spec.webp'),
    wheel: { silver: require('../../../assets/car/liftback-wheel-silver.webp'), graphite: require('../../../assets/car/liftback-wheel-graphite.webp'), black: require('../../../assets/car/liftback-wheel-black.webp') },
    front: require('../../../assets/car/liftback-light-front.webp'), rear: require('../../../assets/car/liftback-light-rear.webp'),
    beamLow: require('../../../assets/car/liftback-beam-low.webp'), beamHigh: require('../../../assets/car/liftback-beam-high.webp'), left: require('../../../assets/car/liftback-light-left.webp'), right: require('../../../assets/car/liftback-light-right.webp'),
  },
  suv: {
    rest: require('../../../assets/car/suv-rest.webp'), mask: require('../../../assets/car/suv-mask.webp'), shade: require('../../../assets/car/suv-shade.webp'), spec: require('../../../assets/car/suv-spec.webp'),
    wheel: { silver: require('../../../assets/car/suv-wheel-silver.webp'), graphite: require('../../../assets/car/suv-wheel-graphite.webp'), black: require('../../../assets/car/suv-wheel-black.webp') },
    front: require('../../../assets/car/suv-light-front.webp'), rear: require('../../../assets/car/suv-light-rear.webp'),
    beamLow: require('../../../assets/car/suv-beam-low.webp'), beamHigh: require('../../../assets/car/suv-beam-high.webp'), left: require('../../../assets/car/suv-light-left.webp'), right: require('../../../assets/car/suv-light-right.webp'),
  },
  pickup: {
    rest: require('../../../assets/car/pickup-rest.webp'), mask: require('../../../assets/car/pickup-mask.webp'), shade: require('../../../assets/car/pickup-shade.webp'), spec: require('../../../assets/car/pickup-spec.webp'),
    wheel: { silver: require('../../../assets/car/pickup-wheel-silver.webp'), graphite: require('../../../assets/car/pickup-wheel-graphite.webp'), black: require('../../../assets/car/pickup-wheel-black.webp') },
    front: require('../../../assets/car/pickup-light-front.webp'), rear: require('../../../assets/car/pickup-light-rear.webp'),
    beamLow: require('../../../assets/car/pickup-beam-low.webp'), beamHigh: require('../../../assets/car/pickup-beam-high.webp'), left: require('../../../assets/car/pickup-light-left.webp'), right: require('../../../assets/car/pickup-light-right.webp'),
  },
  van: {
    rest: require('../../../assets/car/van-rest.webp'), mask: require('../../../assets/car/van-mask.webp'), shade: require('../../../assets/car/van-shade.webp'), spec: require('../../../assets/car/van-spec.webp'),
    wheel: { silver: require('../../../assets/car/van-wheel-silver.webp'), graphite: require('../../../assets/car/van-wheel-graphite.webp'), black: require('../../../assets/car/van-wheel-black.webp') },
    front: require('../../../assets/car/van-light-front.webp'), rear: require('../../../assets/car/van-light-rear.webp'),
    beamLow: require('../../../assets/car/van-beam-low.webp'), beamHigh: require('../../../assets/car/van-beam-high.webp'), left: require('../../../assets/car/van-light-left.webp'), right: require('../../../assets/car/van-light-right.webp'),
  },
  motocykl: {
    rest: require('../../../assets/car/motocykl-rest.webp'), mask: require('../../../assets/car/motocykl-mask.webp'), shade: require('../../../assets/car/motocykl-shade.webp'), spec: require('../../../assets/car/motocykl-spec.webp'),
    wheel: { silver: require('../../../assets/car/motocykl-wheel-silver.webp'), graphite: require('../../../assets/car/motocykl-wheel-graphite.webp'), black: require('../../../assets/car/motocykl-wheel-black.webp') },
    front: require('../../../assets/car/motocykl-light-front.webp'), rear: require('../../../assets/car/motocykl-light-rear.webp'),
    beamLow: require('../../../assets/car/motocykl-beam-low.webp'), beamHigh: require('../../../assets/car/motocykl-beam-high.webp'), left: require('../../../assets/car/motocykl-light-left.webp'), right: require('../../../assets/car/motocykl-light-right.webp'),
  },
  hulajnoga: {
    rest: require('../../../assets/car/hulajnoga-rest.webp'), mask: require('../../../assets/car/hulajnoga-mask.webp'), shade: require('../../../assets/car/hulajnoga-shade.webp'), spec: require('../../../assets/car/hulajnoga-spec.webp'),
    wheel: { silver: require('../../../assets/car/hulajnoga-wheel-silver.webp'), graphite: require('../../../assets/car/hulajnoga-wheel-graphite.webp'), black: require('../../../assets/car/hulajnoga-wheel-black.webp') },
    front: require('../../../assets/car/hulajnoga-light-front.webp'), rear: require('../../../assets/car/hulajnoga-light-rear.webp'),
    beamLow: require('../../../assets/car/hulajnoga-beam-low.webp'), beamHigh: require('../../../assets/car/hulajnoga-beam-high.webp'),
  },
  skuter: {
    rest: require('../../../assets/car/skuter-rest.webp'), mask: require('../../../assets/car/skuter-mask.webp'), shade: require('../../../assets/car/skuter-shade.webp'), spec: require('../../../assets/car/skuter-spec.webp'),
    wheel: { silver: require('../../../assets/car/skuter-wheel-silver.webp'), graphite: require('../../../assets/car/skuter-wheel-graphite.webp'), black: require('../../../assets/car/skuter-wheel-black.webp') },
  },
  rower: {
    rest: require('../../../assets/car/rower-rest.webp'), mask: require('../../../assets/car/rower-mask.webp'), shade: require('../../../assets/car/rower-shade.webp'), spec: require('../../../assets/car/rower-spec.webp'),
  },
  motorower: {
    rest: require('../../../assets/car/motorower-rest.webp'), mask: require('../../../assets/car/motorower-mask.webp'), shade: require('../../../assets/car/motorower-shade.webp'), spec: require('../../../assets/car/motorower-spec.webp'),
  },
};
/** Arkusze obrotu z dziennego studia pod jasny motyw (2026-12-21, user: „pod jednym kątem jest taki, a pod innymi ciemny
 *  i mniej wyraźny”): klatka spoczynkowa była dzienna, a obrót z nocnego garażu → inne światło i kolor. Teraz obie dzienne;
 *  lakier/odblaski/koła/lampy wspólne z nocnym (`body-sheet.js` z DAY=1, tylko rest i shade). */
const DAY_SHEET: Record<Exclude<CarBody, 'octavia'>, { rest: number; shade: number }> = {
  hatchback: { rest: require('../../../assets/car/hatchback-day-rest.webp'), shade: require('../../../assets/car/hatchback-day-shade.webp') },
  sedan: { rest: require('../../../assets/car/sedan-day-rest.webp'), shade: require('../../../assets/car/sedan-day-shade.webp') },
  kombi: { rest: require('../../../assets/car/kombi-day-rest.webp'), shade: require('../../../assets/car/kombi-day-shade.webp') },
  liftback: { rest: require('../../../assets/car/liftback-day-rest.webp'), shade: require('../../../assets/car/liftback-day-shade.webp') },
  suv: { rest: require('../../../assets/car/suv-day-rest.webp'), shade: require('../../../assets/car/suv-day-shade.webp') },
  pickup: { rest: require('../../../assets/car/pickup-day-rest.webp'), shade: require('../../../assets/car/pickup-day-shade.webp') },
  van: { rest: require('../../../assets/car/van-day-rest.webp'), shade: require('../../../assets/car/van-day-shade.webp') },
  rower: { rest: require('../../../assets/car/rower-day-rest.webp'), shade: require('../../../assets/car/rower-day-shade.webp') },
  skuter: { rest: require('../../../assets/car/skuter-day-rest.webp'), shade: require('../../../assets/car/skuter-day-shade.webp') },
  hulajnoga: { rest: require('../../../assets/car/hulajnoga-day-rest.webp'), shade: require('../../../assets/car/hulajnoga-day-shade.webp') },
  motocykl: { rest: require('../../../assets/car/motocykl-day-rest.webp'), shade: require('../../../assets/car/motocykl-day-shade.webp') },
  motorower: { rest: require('../../../assets/car/motorower-day-rest.webp'), shade: require('../../../assets/car/motorower-day-shade.webp') },
};
/** Co da się zmienić w danej bryle (edytor pokazuje tylko te opcje). */
export function bodyHas(body: CarBody | null) {
  if (!body) return { rims: false, lights: false, blinkers: false };
  if (body === 'octavia') return { rims: true, lights: true, blinkers: true };
  const b = BODY[body];
  return { rims: !!b.wheel, lights: !!b.front, blinkers: !!b.left };
}
const POWER = { off: [0, 0], parking: [0.35, 0.55], low: [0.8, 0.8], high: [1, 0.85] } as const; // [przód, tył]
// Arkusz obrotu 4×6 klatek po 720×360 (2026-12-21, user: „ostrzejsze klatki auta”; wcześniej 6×4 po 480×240) —
// 2880×2160, szerokość ≤ 4096 (limit tekstury części telefonów). Wszystkie warstwy i nadwozia w tym samym układzie.
const N = 24, COLS = 4, ROWS = 6;
const FRAME_RATIO = 2;   // klatka 720×360
/** Siła odblasku lakieru przy połysku 1 (2026-12-13, user: „metalik o 5–8% mniej”, potem „suwak idzie za daleko,
 *  metalik odbija dosłownie wszystko” — z garażowym światłem odblaski są ostrzejsze, więc max ~połowa). */
const SPEC_MAX = 0.55;
/** Jasny motyw (2026-12-13, user: „na jasnym tle auta ledwo widać, co jest czym”): render jest w ciemnym garażu, więc
 *  ciemny lakier na białym robi się plamą — lżejsze cieniowanie i zawsze trochę odblasków (jak zdjęcie w studiu). */
const SHADE_O = isLight ? 0.7 : 1;
/** Cieniowanie dziennego renderu (klatka spoczynkowa) w jasnym motywie — 2026-12-20 lżej, ciemne lakiery były plamą. */
const DAY_SHADE_O = 0.85;
/** Po puszczeniu auto wraca do ostrej klatki spoczynkowej (arkusz obrotu ma 3/4 rozdzielczości HERO). */
const BACK_AFTER_MS = 1200, BACK_STEP_MS = 45;
const SPEC_MIN = isLight ? 0.3 : 0;
/** Klatka spoczynkowa w jasnym motywie: render dzienny (studio, `<typ>-hero-day-*`) — już jasny, więc pełne
 *  cieniowanie i mniej odblasków; przy obracaniu dzienny arkusz (`DAY_SHEET`). Klasyk nie ma dziennego renderu. */
const dayOf = <T extends HeroSet>(h: T): T | null => (isLight && h.dayRest != null && h.dayShade != null ? { ...h, rest: h.dayRest, shade: h.dayShade } : null);
/** Snop świateł renderowany w kadrze 2× szerszym (beams.py WIDE) — rysowany poza ramką auta, przycina go dopiero kafel
 *  (2026-12-13, user: „światła wylatują kwadratem — czy może być na cały kafelek?”). */
const BEAM_WIDE = 2;
export const CAR_HERO_FRAME = 3; // 45°: przód z lewej, jak na zdjęciu katalogowym
let introDone = false;   // raz na uruchomienie appki
let lastDragAt = 0;
/** true tuż po obracaniu palcem/myszą — kafel ignoruje wtedy "stuknięcie" (web wysyła click po przeciągnięciu). */
export function carRecentlyDragged(): boolean {
  return Date.now() - lastDragAt < 450;
}

/** `onTap` = krótkie stuknięcie w auto (bez przeciągania) — np. otwórz Pojazdy; `paint` = kolor lakieru;
 *  `gloss` = połysk 0 (mat) … 1 (metalik). */
/** Ciemno za oknem (wschód/zachód z pogody), przeliczane co minutę, gdy ekran aktywny. */
function useDark(active: boolean): boolean {
  const daily = useWeatherStore((s) => s.data?.daily);
  const [dark, setDark] = useState(() => isDarkAt(daily));
  useEffect(() => {
    setDark(isDarkAt(daily));
    if (!active) return;
    const id = setInterval(() => setDark(isDarkAt(daily)), 60_000);
    return () => clearInterval(id);
  }, [daily, active]);
  return dark;
}

export default memo(function CarSpin({ onTap, paint, gloss = 0, look: rawLook }: { onTap?: () => void; paint?: string; gloss?: number; look?: CarLook }) {
  const active = useActive();
  const dark = useDark(active);
  const auto = resolveCarLights(rawLook?.lights, rawLook?.blinker, dark, !!rawLook?.urgent);
  const look = rawLook ? { ...rawLook, lights: auto.lights, blinker: auto.blinker } : rawLook;
  const blinker = auto.blinker;
  const [blinkOn, setBlinkOn] = useState(true);
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const [frame, setFrame] = useState(CAR_HERO_FRAME);
  const frameRef = useRef(CAR_HERO_FRAME);
  useEffect(() => {
    if (blinker === 'off' || !active) { setBlinkOn(true); return; }
    const id = setInterval(() => setBlinkOn((b) => !b), 400);
    return () => clearInterval(id);
  }, [blinker, active]);
  const set = (f: number) => { const v = ((Math.round(f) % N) + N) % N; frameRef.current = v; setFrame(v); };

  // jeden obrót na start (≈1,7 s), potem spoczynek w widoku startowym
  useEffect(() => {
    if (introDone || !active || !box) return;
    introDone = true;
    let i = 0;
    const id = setInterval(() => {
      i += 1;
      set(CAR_HERO_FRAME + i);
      if (i >= N) clearInterval(id);
    }, 70);
    return () => clearInterval(id);
  }, [active, box]);

  // Powrót do ostrej klatki spoczynkowej po puszczeniu (najkrótszą drogą, klatka po klatce).
  const backRef = useRef<{ t?: ReturnType<typeof setTimeout>; i?: ReturnType<typeof setInterval> }>({});
  const stopBack = () => { clearTimeout(backRef.current.t); clearInterval(backRef.current.i); backRef.current = {}; };
  const scheduleBack = () => {
    stopBack();
    backRef.current.t = setTimeout(() => {
      backRef.current.i = setInterval(() => {
        const cur = frameRef.current;
        let d = (CAR_HERO_FRAME - cur + N) % N;
        if (d === 0) { stopBack(); return; }
        if (d > N / 2) d -= N;
        set(cur + Math.sign(d));
      }, BACK_STEP_MS);
    }, BACK_AFTER_MS);
  };
  const backFns = useRef({ stopBack, scheduleBack });
  backFns.current = { stopBack, scheduleBack };
  useEffect(() => () => stopBack(), []);
  // Zasłonięte arkuszem w trakcie obrotu: od razu pozycja wyjściowa, bo powrót nie dokończy się pod spodem (2026-12-27).
  useEffect(() => { if (!active) { stopBack(); if (frameRef.current !== CAR_HERO_FRAME) set(CAR_HERO_FRAME); } }, [active]); // eslint-disable-line react-hooks/exhaustive-deps

  const dispW = box ? Math.min(box.w, box.h * FRAME_RATIO) : 0;
  const dispH = dispW / FRAME_RATIO;
  const tapRef = useRef(onTap);
  tapRef.current = onTap;
  const pan = useMemo(() => {
    let start = 0;
    let dragging = false;
    const step = Math.max(8, dispW / 12); // pełna szerokość kafla = pół obrotu
    // Auto samo obsługuje dotyk na swoim obszarze (web nie przekazuje dotyku z kafla do dziecka):
    // przeciągnięcie w poziomie = obrót, krótkie stuknięcie = onTap. Pionowy ruch oddaje przewijaniu.
    return PanResponder.create({
      onStartShouldSetPanResponder: () => !!tapRef.current,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
      onPanResponderTerminationRequest: () => !dragging,
      onPanResponderGrant: () => { backFns.current.stopBack(); start = frameRef.current; dragging = false; },
      onPanResponderMove: (_, g) => {
        if (!dragging && Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy)) dragging = true;
        if (dragging) { lastDragAt = Date.now(); set(start + g.dx / step); }
      },
      onPanResponderRelease: (_, g) => {
        if (dragging) { lastDragAt = Date.now(); backFns.current.scheduleBack(); }
        else if (Math.abs(g.dx) < 8 && Math.abs(g.dy) < 8) tapRef.current?.();
        dragging = false;
      },
      onPanResponderTerminate: () => { if (dragging) backFns.current.scheduleBack(); dragging = false; },
    });
  }, [dispW]);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (!box || Math.abs(box.w - width) > 1 || Math.abs(box.h - height) > 1) setBox({ w: width, h: height });
  };

  const col = frame % COLS, row = Math.floor(frame / COLS);
  const [pf, pr] = POWER[auto.lights];
  const blinkL = blinkOn && (blinker === 'left' || blinker === 'hazard');
  const blinkR = blinkOn && (blinker === 'right' || blinker === 'hazard');
  const bodySet = look?.body && look.body !== 'octavia' ? BODY[look.body] : null;
  const maskSrc = bodySet ? bodySet.mask : MASK;
  const lit: Partial<Record<'front' | 'rear' | 'left' | 'right', number>> = bodySet ?? { front: L_FRONT, rear: L_REAR, left: L_LEFT, right: L_RIGHT };
  const wheel = bodySet
    ? (bodySet.wheel ? bodySet.wheel[rimColorOf(look)] ?? bodySet.wheel.graphite : undefined)
    : WHEELS[`${look?.rims ?? 'hub'}-${rimColorOf(look)}`] ?? WHEELS['hub-silver'];
  const daySheet = isLight && look?.body && look.body !== 'octavia' ? DAY_SHEET[look.body] : undefined;
  const b = bodySet ? (daySheet ? { ...bodySet, ...daySheet } : bodySet) : { rest: REST, mask: MASK, shade: SHADE, spec: SPEC };
  const L = (src: number | undefined, o: number): [number, number][] => (src != null && o > 0 ? [[src, o]] : []);
  // Mijania / drogowe (2026-12-13, user: „fatalnie — jakby prawdziwe światła, smugi”): snop przed autem i smuga
  // z obiektywu (warstwy beam-*, beams.py) zamiast dokładania jasności lampie; Klasyk bez snopa — stara podwójna lampa.
  const beamOf = (src: { beamLow?: number; beamHigh?: number }) => (look?.lights === 'high' ? src.beamHigh : look?.lights === 'low' ? src.beamLow : undefined);
  const build = (b: { rest: number; mask: number; shade: number; spec: number; beamLow?: number; beamHigh?: number }, lit: Partial<Record<'front' | 'rear' | 'left' | 'right', number>>, wheel: number | undefined, day = false): [number, number][] => [
    [b.rest, 1], [b.mask, 1], [b.shade, day ? DAY_SHADE_O : SHADE_O],
    ...L(b.spec, Math.max(day ? 0.12 : SPEC_MIN, gloss > 0.01 ? Math.min(1, gloss) * SPEC_MAX : 0)),
    ...L(wheel, 1),
    ...L(lit.rear, pr),
    ...L(lit.front, pf),
    ...(b.beamLow != null ? [] : L(lit.front, look?.lights === 'high' ? 0.35 : 0)),
    ...L(lit.left, blinkL ? 1 : 0),
    ...L(lit.right, blinkR ? 1 : 0),
  ];
  // Auto stoi w widoku startowym → ostra klatka HERO 960×480 (carHero.ts) zamiast wycinka arkusza 720×360.
  const hero: HeroSet | undefined = HERO[(look?.body ?? 'octavia') as CarBody];
  const layers = build(b, lit, wheel, !!daySheet);
  const atRest = frame === CAR_HERO_FRAME && !!hero;
  const heroLayers = atRest && hero
    ? build(dayOf(hero) ?? hero, hero, hero.wheel ? (bodySet ? hero.wheel[rimColorOf(look)] ?? hero.wheel.graphite : hero.wheel[`${look?.rims ?? 'hub'}-${rimColorOf(look)}`] ?? hero.wheel['hub-silver']) : undefined, !!dayOf(hero))
    : [];
  // Snop świateł tylko w ciemnym motywie (2026-12-20): render garażowy dodaje światło, a na białej karcie wychodzi z tego
  // żółtawa mgła ucięta krawędzią karty. Same lampy dalej świecą.
  const beamSrc = isLight ? undefined : atRest && hero ? beamOf(hero) : bodySet ? beamOf(bodySet) : undefined;
  return (
    <View style={StyleSheet.absoluteFill} onLayout={onLayout} {...pan.panHandlers}>
      {box && dispW > 0 && (
        <View style={{ position: 'absolute', left: (box.w - dispW) / 2, top: (box.h - dispH) / 2, width: dispW, height: dispH, overflow: 'hidden' }} pointerEvents="none">
          {layers.map(([src, opacity], i) => (
            <Image
              key={i}
              source={src}
              style={[
                { position: 'absolute', width: dispW * COLS, height: dispH * ROWS, left: -col * dispW, top: -row * dispH },
                src === maskSrc && { tintColor: renderPaint(paint || DEFAULT_CAR_PAINT) },
                // pod klatką HERO arkusz zostaje zamontowany (płynny start obracania), ale niewidoczny
                { opacity: atRest ? 0 : opacity },
              ]}
              fadeDuration={0}
            />
          ))}
          {heroLayers.map(([src, opacity], i) => (
            <Image
              key={`h${i}`}
              source={src}
              style={[
                { position: 'absolute', width: dispW, height: dispH, left: 0, top: 0 },
                src === hero?.mask && { tintColor: renderPaint(paint || DEFAULT_CAR_PAINT) },
                opacity < 1 && { opacity },
              ]}
              fadeDuration={0}
            />
          ))}
        </View>
      )}
      {box && dispW > 0 && beamSrc != null && (
        <View style={{ position: 'absolute', left: (box.w - dispW * BEAM_WIDE) / 2, top: (box.h - dispH * BEAM_WIDE) / 2, width: dispW * BEAM_WIDE, height: dispH * BEAM_WIDE, overflow: 'hidden' }} pointerEvents="none">
          <Image
            source={beamSrc}
            fadeDuration={0}
            style={atRest
              ? { position: 'absolute', width: dispW * BEAM_WIDE, height: dispH * BEAM_WIDE, left: 0, top: 0 }
              : { position: 'absolute', width: dispW * BEAM_WIDE * COLS, height: dispH * BEAM_WIDE * ROWS, left: -col * dispW * BEAM_WIDE, top: -row * dispH * BEAM_WIDE }}
          />
        </View>
      )}
    </View>
  );
});

/** Statyczna miniatura (widok 45°) danego nadwozia w kolorze lakieru — do wyboru nadwozia (BodyPicker). */
export const CarThumb = memo(function CarThumb({ body, paint, w }: { body: CarBody; paint: string; w: number }) {
  const h = w / FRAME_RATIO;
  // Miniatury z klatki HERO (jeden mały obraz na warstwę) — wcześniej każda miniatura ładowała pełne arkusze 2880×960
  // (×4 warstwy × kilkanaście nadwozi = setki MB) i przebarwiała je przy każdym ruchu suwaka koloru (lag edytora).
  const hero = HERO[body];
  const set = body !== 'octavia' ? BODY[body] : null;
  if (hero) {
    const wheel = hero.wheel ? hero.wheel.graphite ?? hero.wheel['hub-silver'] : undefined;
    const day = dayOf(hero);
    const srcs = [(day ?? hero).rest, hero.mask, (day ?? hero).shade, ...(wheel ? [wheel] : [])];
    return (
      <View style={{ width: w, height: h, overflow: 'hidden' }} pointerEvents="none">
        {srcs.map((src, i) => (
          <Image key={i} source={src} fadeDuration={0} style={[{ position: 'absolute', width: w, height: h }, i === 1 && { tintColor: renderPaint(paint) }, i === 2 && { opacity: day ? DAY_SHADE_O : SHADE_O }]} />
        ))}
      </View>
    );
  }
  const srcs = set ? [set.rest, set.mask, set.shade, ...(set.wheel ? [set.wheel.graphite] : [])] : [REST, MASK, SHADE, WHEELS['hub-silver']];
  const col = CAR_HERO_FRAME % COLS, row = Math.floor(CAR_HERO_FRAME / COLS);
  return (
    <View style={{ width: w, height: h, overflow: 'hidden' }} pointerEvents="none">
      {srcs.map((src, i) => (
        <Image key={i} source={src} fadeDuration={0}
          style={[{ position: 'absolute', width: w * COLS, height: h * ROWS, left: -col * w, top: -row * h }, i === 1 && { tintColor: renderPaint(paint) }, i === 2 && SHADE_O < 1 && { opacity: SHADE_O }]} />
      ))}
    </View>
  );
});
