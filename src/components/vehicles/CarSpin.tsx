import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { View, Image, PanResponder, StyleSheet, type LayoutChangeEvent } from 'react-native';
import { useActive } from '@/components/design/pixelAnim';
import { DEFAULT_CAR_PAINT } from '@/types/vehicles';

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
export default memo(function CarSpin({ onTap, paint, gloss = 0 }: { onTap?: () => void; paint?: string; gloss?: number }) {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const [frame, setFrame] = useState(CAR_HERO_FRAME);
  const frameRef = useRef(CAR_HERO_FRAME);
  const active = useActive();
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
  return (
    <View style={StyleSheet.absoluteFill} onLayout={onLayout} {...pan.panHandlers}>
      {box && dispW > 0 && (
        <View style={{ position: 'absolute', left: (box.w - dispW) / 2, top: (box.h - dispH) / 2, width: dispW, height: dispH, overflow: 'hidden' }} pointerEvents="none">
          {(gloss > 0.01 ? [REST, MASK, SHADE, SPEC] : [REST, MASK, SHADE]).map((src, i) => (
            <Image
              key={i}
              source={src}
              style={[
                { position: 'absolute', width: dispW * COLS, height: dispH * ROWS, left: -col * dispW, top: -row * dispH },
                src === MASK && { tintColor: paint || DEFAULT_CAR_PAINT },
                src === SPEC && { opacity: Math.min(1, gloss) },
              ]}
              fadeDuration={0}
            />
          ))}
        </View>
      )}
    </View>
  );
});
