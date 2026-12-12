import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { View, Image, PanResponder, StyleSheet, type LayoutChangeEvent } from 'react-native';
import { useActive } from '@/components/design/pixelAnim';
import { DEFAULT_CAR_PAINT, type CarLook, type CarBody } from '@/types/vehicles';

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
// Typy nadwozia (2026-12-12): te same 4 warstwy, koła wpieczone w REST, bez świateł (scripts/car-render/body.html).
const BODY: Record<Exclude<CarBody, 'octavia'>, { rest: number; mask: number; shade: number; spec: number }> = {
  hatchback: { rest: require('../../../assets/car/hatchback-rest.webp'), mask: require('../../../assets/car/hatchback-mask.webp'), shade: require('../../../assets/car/hatchback-shade.webp'), spec: require('../../../assets/car/hatchback-spec.webp') },
  sedan: { rest: require('../../../assets/car/sedan-rest.webp'), mask: require('../../../assets/car/sedan-mask.webp'), shade: require('../../../assets/car/sedan-shade.webp'), spec: require('../../../assets/car/sedan-spec.webp') },
  kombi: { rest: require('../../../assets/car/kombi-rest.webp'), mask: require('../../../assets/car/kombi-mask.webp'), shade: require('../../../assets/car/kombi-shade.webp'), spec: require('../../../assets/car/kombi-spec.webp') },
  liftback: { rest: require('../../../assets/car/liftback-rest.webp'), mask: require('../../../assets/car/liftback-mask.webp'), shade: require('../../../assets/car/liftback-shade.webp'), spec: require('../../../assets/car/liftback-spec.webp') },
  suv: { rest: require('../../../assets/car/suv-rest.webp'), mask: require('../../../assets/car/suv-mask.webp'), shade: require('../../../assets/car/suv-shade.webp'), spec: require('../../../assets/car/suv-spec.webp') },
  pickup: { rest: require('../../../assets/car/pickup-rest.webp'), mask: require('../../../assets/car/pickup-mask.webp'), shade: require('../../../assets/car/pickup-shade.webp'), spec: require('../../../assets/car/pickup-spec.webp') },
  van: { rest: require('../../../assets/car/van-rest.webp'), mask: require('../../../assets/car/van-mask.webp'), shade: require('../../../assets/car/van-shade.webp'), spec: require('../../../assets/car/van-spec.webp') },
};
const POWER = { off: [0, 0], parking: [0.35, 0.55], low: [0.8, 0.8], high: [1, 0.85] } as const; // [przód, tył]
const N = 24, COLS = 6, ROWS = 4;
const FRAME_RATIO = 2;   // klatka 480×240
export const CAR_HERO_FRAME = 3; // 45°: przód z lewej, jak na zdjęciu katalogowym
let introDone = false;   // raz na uruchomienie appki
let lastDragAt = 0;
/** true tuż po obracaniu palcem/myszą — kafel ignoruje wtedy "stuknięcie" (web wysyła click po przeciągnięciu). */
export function carRecentlyDragged(): boolean {
  return Date.now() - lastDragAt < 450;
}

/** `onTap` = krótkie stuknięcie w auto (bez przeciągania) — np. otwórz Pojazdy; `paint` = kolor lakieru;
 *  `gloss` = połysk 0 (mat) … 1 (metalik). */
export default memo(function CarSpin({ onTap, paint, gloss = 0, look }: { onTap?: () => void; paint?: string; gloss?: number; look?: CarLook }) {
  const blinker = look?.blinker ?? 'off';
  const [blinkOn, setBlinkOn] = useState(true);
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const [frame, setFrame] = useState(CAR_HERO_FRAME);
  const frameRef = useRef(CAR_HERO_FRAME);
  const active = useActive();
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
      onPanResponderGrant: () => { start = frameRef.current; dragging = false; },
      onPanResponderMove: (_, g) => {
        if (!dragging && Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy)) dragging = true;
        if (dragging) { lastDragAt = Date.now(); set(start + g.dx / step); }
      },
      onPanResponderRelease: (_, g) => {
        if (dragging) lastDragAt = Date.now();
        else if (Math.abs(g.dx) < 8 && Math.abs(g.dy) < 8) tapRef.current?.();
        dragging = false;
      },
      onPanResponderTerminate: () => { dragging = false; },
    });
  }, [dispW]);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (!box || Math.abs(box.w - width) > 1 || Math.abs(box.h - height) > 1) setBox({ w: width, h: height });
  };

  const col = frame % COLS, row = Math.floor(frame / COLS);
  const [pf, pr] = POWER[look?.lights ?? 'off'];
  const blinkL = blinkOn && (blinker === 'left' || blinker === 'hazard');
  const blinkR = blinkOn && (blinker === 'right' || blinker === 'hazard');
  const bodySet = look?.body && look.body !== 'octavia' ? BODY[look.body] : null;
  const maskSrc = bodySet ? bodySet.mask : MASK;
  const layers: [number, number][] = bodySet ? [
    [bodySet.rest, 1], [bodySet.mask, 1], [bodySet.shade, 1],
    ...(gloss > 0.01 ? [[bodySet.spec, Math.min(1, gloss)] as [number, number]] : []),
  ] : [
    [REST, 1], [MASK, 1], [SHADE, 1],
    ...(gloss > 0.01 ? [[SPEC, Math.min(1, gloss)] as [number, number]] : []),
    [WHEELS[`${look?.rims ?? 'hub'}-${look?.rimColor ?? 'silver'}`] ?? WHEELS['hub-silver'], 1],
    ...(pr > 0 ? [[L_REAR, pr] as [number, number]] : []),
    ...(pf > 0 ? [[L_FRONT, pf] as [number, number]] : []),
    ...(look?.lights === 'high' ? [[L_FRONT, 0.6] as [number, number]] : []),
    ...(blinkL ? [[L_LEFT, 1] as [number, number]] : []),
    ...(blinkR ? [[L_RIGHT, 1] as [number, number]] : []),
  ];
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
                src === maskSrc && { tintColor: paint || DEFAULT_CAR_PAINT },
                opacity < 1 && { opacity },
              ]}
              fadeDuration={0}
            />
          ))}
        </View>
      )}
    </View>
  );
});
