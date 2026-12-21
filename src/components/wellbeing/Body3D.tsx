import { memo, useMemo, useRef, useState } from 'react';
import { View, Image, PanResponder, StyleSheet, type LayoutChangeEvent, type GestureResponderEvent } from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { C } from '@/ui/theme';
import { sheetKeys, sheetOf, partAt, regionSpots, type Level, type Spot } from '@/utils/body3d';

// Ludzik 3D (2026-12-21): klatki co 22,5° wyrenderowane z modelu (scripts/body-render), jak auto w CarSpin — bez silnika
// 3D w appce. Przeciągnięcie w poziomie obraca, stuknięcie = część spod palca (mapa stukania z tego samego renderu).
// Zęby: dwie klatki (górna szczęka nad dolną, widok z góry/z dołu), bez obrotu. Czerwone = boli (mocniej = wybrane teraz).
const IMG: Record<string, number> = {
  'body-f': require('../../../assets/body/body-f.webp'),
  'body-m': require('../../../assets/body/body-m.webp'),
  'torso-f': require('../../../assets/body/torso-f.webp'),
  'torso-m': require('../../../assets/body/torso-m.webp'),
  'organs-f': require('../../../assets/body/organs-f.webp'),
  'organs-m': require('../../../assets/body/organs-m.webp'),
  'organsBody-f': require('../../../assets/body/organsBody-f.webp'),
  'organsBody-m': require('../../../assets/body/organsBody-m.webp'),
  'muscles-f': require('../../../assets/body/muscles-f.webp'),
  'muscles-m': require('../../../assets/body/muscles-m.webp'),
  'musclesTorso-f': require('../../../assets/body/musclesTorso-f.webp'),
  'musclesTorso-m': require('../../../assets/body/musclesTorso-m.webp'),
  head: require('../../../assets/body/head.webp'),
  armL: require('../../../assets/body/armL.webp'),
  armR: require('../../../assets/body/armR.webp'),
  legL: require('../../../assets/body/legL.webp'),
  legR: require('../../../assets/body/legR.webp'),
  handL: require('../../../assets/body/handL.webp'),
  handR: require('../../../assets/body/handR.webp'),
  teethU: require('../../../assets/body/teethU.webp'),
  teethL: require('../../../assets/body/teethL.webp'),
};
const N = 16;
/** Swędzenie, drętwienie… — chłodny niebieski: widać na jasnym modelu i nie myli się z bólem (czerwień). */
export const SOFT = '#60A5FA';

type Fit = { key: string; x: number; y: number; w: number; h: number; s: number };

export default memo(function Body3D({ level, sex, height, marks, softMarks, selected, onTap }: {
  level: Level; sex: 'f' | 'm'; height: number;
  marks: Record<string, number>; softMarks?: Record<string, number>; selected: string[]; onTap: (id: string) => void;
}) {
  const [boxW, setBoxW] = useState(0);
  const [frame, setFrame] = useState(0);
  const frameRef = useRef(0);
  const keys = sheetKeys(level.view, sex);
  const spin = keys.length === 1 && (sheetOf(keys[0])?.frames.length ?? 1) > 1;

  // Ułożenie: jeden arkusz na całą wysokość albo dwa (zęby) jeden nad drugim.
  const fits: Fit[] = useMemo(() => {
    if (!boxW) return [];
    const slot = height / keys.length;
    return keys.map((key, i) => {
      const sh = sheetOf(key);
      if (!sh) return null;
      const s = Math.min(boxW / sh.w, slot / sh.h);
      const w = sh.w * s, h = sh.h * s;
      return { key, x: (boxW - w) / 2, y: i * slot + (slot - h) / 2, w, h, s };
    }).filter((f): f is Fit => !!f);
  }, [boxW, height, keys.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  const fr = spin ? frame : 0;
  const tapRef = useRef(onTap);
  tapRef.current = onTap;
  const fitsRef = useRef(fits);
  fitsRef.current = fits;
  const pan = useMemo(() => {
    let start = 0, dragging = false, gx = 0, gy = 0;
    const step = Math.max(10, boxW / 10);
    const hit = (lx: number, ly: number) => {
      for (const f of fitsRef.current) {
        if (lx < f.x - 12 || lx > f.x + f.w + 12 || ly < f.y - 12 || ly > f.y + f.h + 12) continue;
        const id = partAt(f.key, spin ? frameRef.current : 0, (lx - f.x) / f.s, (ly - f.y) / f.s);
        if (id) return id;
      }
      return null;
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => spin && Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
      onPanResponderTerminationRequest: () => !dragging,
      onPanResponderGrant: (e: GestureResponderEvent) => { start = frameRef.current; dragging = false; gx = e.nativeEvent.locationX; gy = e.nativeEvent.locationY; },
      onPanResponderMove: (_, g) => {
        if (!spin) return;
        if (!dragging && Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy)) dragging = true;
        if (dragging) { const v = ((Math.round(start - g.dx / step) % N) + N) % N; frameRef.current = v; setFrame(v); }
      },
      onPanResponderRelease: (_, g) => {
        if (!dragging && Math.abs(g.dx) < 10 && Math.abs(g.dy) < 10) { const id = hit(gx, gy); if (id) tapRef.current(id); }
        dragging = false;
      },
      onPanResponderTerminate: () => { dragging = false; },
    });
  }, [boxW, spin]);

  const onLayout = (e: LayoutChangeEvent) => { const w = e.nativeEvent.layout.width; if (Math.abs(w - boxW) > 1) setBoxW(w); };

  return (
    <View style={{ height }} onLayout={onLayout} {...pan.panHandlers}>
      {fits.map((f) => {
        const sh = sheetOf(f.key)!;
        return (
          <View key={f.key} pointerEvents="none" style={{ position: 'absolute', left: f.x, top: f.y }}>
            <Frame sheetKey={f.key} frame={fr} scale={f.s} marks={marks} softMarks={softMarks} selected={selected} />
          </View>
        );
      })}
    </View>
  );
});

/** Jedna klatka arkusza z plamami (ból na czerwono, inne odczucia neutralnie, wybrane najmocniej). */
function Frame({ sheetKey, frame, scale, marks, softMarks, selected }: {
  sheetKey: string; frame: number; scale: number; marks: Record<string, number>; softMarks?: Record<string, number>; selected: string[];
}) {
  const sh = sheetOf(sheetKey)!;
  const w = sh.w * scale, h = sh.h * scale;
  const col = frame % sh.cols, row = Math.floor(frame / sh.cols);
  const rowsN = Math.ceil(sh.frames.length / sh.cols);
  const markIds = Object.keys(marks);
  const byLevel = [1, 2, 3, 4, 5].map((l) => regionSpots(sheetKey, frame, markIds.filter((id) => marks[id] === l)));
  const soft = regionSpots(sheetKey, frame, Object.keys(softMarks ?? {}).filter((id) => !marks[id]));
  const sel = regionSpots(sheetKey, frame, selected);
  return (
    <View style={{ width: w, height: h, overflow: 'hidden' }}>
      <Image source={IMG[sheetKey]} fadeDuration={0}
        style={{ position: 'absolute', width: sh.w * sh.cols * scale, height: sh.h * rowsN * scale, left: -col * w, top: -row * h }} />
      <Svg style={StyleSheet.absoluteFill} viewBox={`0 0 ${sh.w} ${sh.h}`}>
        <Defs>
          <RadialGradient id="painSpot" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0" stopColor={C.warn} stopOpacity={1} />
            <Stop offset="0.5" stopColor={C.warn} stopOpacity={0.75} />
            <Stop offset="0.8" stopColor={C.warn} stopOpacity={0.25} />
            <Stop offset="1" stopColor={C.warn} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="softSpot" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0" stopColor={SOFT} stopOpacity={0.9} />
            <Stop offset="0.6" stopColor={SOFT} stopOpacity={0.5} />
            <Stop offset="1" stopColor={SOFT} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        {soft.map((p, k) => <SpotE key={`o${k}`} p={p} opacity={0.75} fill="url(#softSpot)" />)}
        {byLevel.map((sp, i) => sp.map((p, k) => <SpotE key={`${i}-${k}`} p={p} opacity={0.3 + i * 0.1} />))}
        {sel.map((p, k) => <SpotE key={`s${k}`} p={p} opacity={0.9} />)}
      </Svg>
    </View>
  );
}

/** Nieruchomy ludzik z plamami (kafel Ciało w Daily, 2026-12-21, user: „podgląd, co boli, na szybko”): przód albo
 *  tył — ten, na którym widać więcej zaznaczeń. */
export function BodyStill({ sex, height, marks, softMarks }: { sex: 'f' | 'm'; height: number; marks: Record<string, number>; softMarks?: Record<string, number> }) {
  const key = `body-${sex}`;
  const sh = sheetOf(key);
  if (!sh) return null;
  const ids = [...Object.keys(marks), ...Object.keys(softMarks ?? {})];
  const seen = (f: number) => regionSpots(key, f, ids).length;
  const frame = ids.length && seen(8) > seen(0) ? 8 : 0;
  return <Frame sheetKey={key} frame={frame} scale={height / sh.h} marks={marks} softMarks={softMarks} selected={[]} />;
}

/** Plama bólu: miękki gradient od środka części, lekko poza jej krawędzie (bez obrysu). */
function SpotE({ p, opacity, fill = 'url(#painSpot)' }: { p: Spot; opacity: number; fill?: string }) {
  return <Ellipse cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} fill={fill} opacity={opacity} transform={`rotate(${p.deg.toFixed(1)} ${p.cx.toFixed(1)} ${p.cy.toFixed(1)})`} />;
}
