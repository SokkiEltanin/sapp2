import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { View, Image, PanResponder, StyleSheet, type LayoutChangeEvent, type GestureResponderEvent } from 'react-native';
import Svg, { ClipPath, Defs, Ellipse, G, Path, RadialGradient, Stop } from 'react-native-svg';
import { C } from '@/ui/theme';
import { sheetKeys, sheetOf, partAt, regionSpots, outlinePath, type Level, type Spot } from '@/utils/body3d';

// Ludzik 3D (2026-12-21): klatki co 22,5° wyrenderowane z modelu (scripts/body-render), jak auto w CarSpin — bez silnika
// 3D w appce. Przeciągnięcie w poziomie obraca, stuknięcie = część spod palca (mapa stukania z tego samego renderu).
// Zęby: dwie klatki (górna szczęka nad dolną, widok z góry/z dołu), bez obrotu. Czerwone = boli (mocniej = wybrane teraz).
const IMG: Record<string, number> = {
  'armL-f': require('../../../assets/body/armL-f.webp'),
  'armL-f.2': require('../../../assets/body/armL-f.2.webp'),
  'armL-m': require('../../../assets/body/armL-m.webp'),
  'armL-m.2': require('../../../assets/body/armL-m.2.webp'),
  'armR-f': require('../../../assets/body/armR-f.webp'),
  'armR-f.2': require('../../../assets/body/armR-f.2.webp'),
  'armR-m': require('../../../assets/body/armR-m.webp'),
  'armR-m.2': require('../../../assets/body/armR-m.2.webp'),
  'body-f': require('../../../assets/body/body-f.webp'),
  'body-f.2': require('../../../assets/body/body-f.2.webp'),
  'body-m': require('../../../assets/body/body-m.webp'),
  'body-m.2': require('../../../assets/body/body-m.2.webp'),
  'footL-f': require('../../../assets/body/footL-f.webp'),
  'footL-f.2': require('../../../assets/body/footL-f.2.webp'),
  'footL-m': require('../../../assets/body/footL-m.webp'),
  'footL-m.2': require('../../../assets/body/footL-m.2.webp'),
  'footR-f': require('../../../assets/body/footR-f.webp'),
  'footR-f.2': require('../../../assets/body/footR-f.2.webp'),
  'footR-m': require('../../../assets/body/footR-m.webp'),
  'footR-m.2': require('../../../assets/body/footR-m.2.webp'),
  'handL-f': require('../../../assets/body/handL-f.webp'),
  'handL-f.2': require('../../../assets/body/handL-f.2.webp'),
  'handL-m': require('../../../assets/body/handL-m.webp'),
  'handL-m.2': require('../../../assets/body/handL-m.2.webp'),
  'handR-f': require('../../../assets/body/handR-f.webp'),
  'handR-f.2': require('../../../assets/body/handR-f.2.webp'),
  'handR-m': require('../../../assets/body/handR-m.webp'),
  'handR-m.2': require('../../../assets/body/handR-m.2.webp'),
  head: require('../../../assets/body/head.webp'),
  'head.2': require('../../../assets/body/head.2.webp'),
  'legL-f': require('../../../assets/body/legL-f.webp'),
  'legL-f.2': require('../../../assets/body/legL-f.2.webp'),
  'legL-m': require('../../../assets/body/legL-m.webp'),
  'legL-m.2': require('../../../assets/body/legL-m.2.webp'),
  'legR-f': require('../../../assets/body/legR-f.webp'),
  'legR-f.2': require('../../../assets/body/legR-f.2.webp'),
  'legR-m': require('../../../assets/body/legR-m.webp'),
  'legR-m.2': require('../../../assets/body/legR-m.2.webp'),
  'muscles-f': require('../../../assets/body/muscles-f.webp'),
  'muscles-f.2': require('../../../assets/body/muscles-f.2.webp'),
  'muscles-m': require('../../../assets/body/muscles-m.webp'),
  'muscles-m.2': require('../../../assets/body/muscles-m.2.webp'),
  'musclesTorso-f': require('../../../assets/body/musclesTorso-f.webp'),
  'musclesTorso-f.2': require('../../../assets/body/musclesTorso-f.2.webp'),
  'musclesTorso-m': require('../../../assets/body/musclesTorso-m.webp'),
  'musclesTorso-m.2': require('../../../assets/body/musclesTorso-m.2.webp'),
  'organs-f': require('../../../assets/body/organs-f.webp'),
  'organs-f.2': require('../../../assets/body/organs-f.2.webp'),
  'organs-m': require('../../../assets/body/organs-m.webp'),
  'organs-m.2': require('../../../assets/body/organs-m.2.webp'),
  teethL: require('../../../assets/body/teethL.webp'),
  teethU: require('../../../assets/body/teethU.webp'),
  'torso-f': require('../../../assets/body/torso-f.webp'),
  'torso-f.2': require('../../../assets/body/torso-f.2.webp'),
  'torso-m': require('../../../assets/body/torso-m.webp'),
  'torso-m.2': require('../../../assets/body/torso-m.2.webp'),
};
const N = 16;
/** Swędzenie, drętwienie… — chłodny niebieski: widać na jasnym modelu i nie myli się z bólem (czerwień). */
export const SOFT = '#60A5FA';

type Fit = { key: string; x: number; y: number; w: number; h: number; s: number };

export default memo(function Body3D({ level, sex, height, marks, softMarks, selected, onTap, autoTurn }: {
  level: Level; sex: 'f' | 'm'; height: number;
  marks: Record<string, number>; softMarks?: Record<string, number>; selected: string[]; onTap: (id: string) => void;
  /** Historia: obróć przodem albo tyłem — tam, gdzie widać więcej zaznaczeń (ból pleców z przodu był niewidoczny). */
  autoTurn?: boolean;
}) {
  const [boxW, setBoxW] = useState(0);
  const [frame, setFrame] = useState(0);
  const frameRef = useRef(0);
  const keys = sheetKeys(level.view, sex);
  const spin = keys.length === 1 && (sheetOf(keys[0])?.frames.length ?? 1) > 1;

  useEffect(() => {
    if (!autoTurn || !spin) return;
    const f = betterSide(keys[0], marks, softMarks);
    if (f != null && f !== frameRef.current) { frameRef.current = f; setFrame(f); }
  }, [autoTurn, spin, keys[0], marks, softMarks]); // eslint-disable-line react-hooks/exhaustive-deps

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
  const per = sh.per ?? sh.frames.length;
  const file = Math.floor(frame / per), local = frame % per;
  const col = local % sh.cols, row = Math.floor(local / sh.cols);
  const rowsN = Math.ceil(per / sh.cols);
  const files = Math.ceil(sh.frames.length / per);
  const markIds = Object.keys(marks);
  const byLevel = [1, 2, 3, 4, 5].map((l) => regionSpots(sheetKey, frame, markIds.filter((id) => marks[id] === l)));
  const soft = regionSpots(sheetKey, frame, Object.keys(softMarks ?? {}).filter((id) => !marks[id]));
  const sel = regionSpots(sheetKey, frame, selected);
  const any = soft.length + sel.length + byLevel.reduce((a, l) => a + l.length, 0) > 0;
  const clipId = `body-${sheetKey}-${frame}`;   // w wersji web id są wspólne dla strony
  return (
    <View style={{ width: w, height: h, overflow: 'hidden' }}>
      {/* wszystkie pliki arkusza zamontowane (zdekodowane), widać tylko ten z bieżącą klatką — obrót bez mrugania */}
      {Array.from({ length: files }, (_, k) => (
        <Image key={k} source={IMG[k ? `${sheetKey}.${k + 1}` : sheetKey]} fadeDuration={0}
          style={{ position: 'absolute', width: sh.w * sh.cols * scale, height: sh.h * rowsN * scale, left: -col * w, top: -row * h, opacity: k === file ? 1 : 0 }} />
      ))}
      {any && <Svg style={StyleSheet.absoluteFill} viewBox={`0 0 ${sh.w} ${sh.h}`}>
        <Defs>
          <ClipPath id={clipId}><Path d={outlinePath(sheetKey, frame)} /></ClipPath>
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
        <G clipPath={`url(#${clipId})`}>
          {soft.map((p, k) => <SpotE key={`o${k}`} p={p} opacity={0.75} fill="url(#softSpot)" />)}
          {byLevel.map((sp, i) => sp.map((p, k) => <SpotE key={`${i}-${k}`} p={p} opacity={0.3 + i * 0.1} />))}
          {sel.map((p, k) => <SpotE key={`s${k}`} p={p} opacity={0.9} />)}
        </G>
      </Svg>}
    </View>
  );
}

/** Klatka przodem (0) albo tyłem (8) — ta, na której plamy zajmują więcej (siła × pole; liczba
 *  plam myliła: brzuch z tyłu to dwa wąskie boki); bez zaznaczeń null. */
function betterSide(key: string, marks: Record<string, number>, softMarks?: Record<string, number>): number | null {
  const all = { ...softMarks, ...marks };
  const ids = Object.keys(all);
  if (!ids.length) return null;
  const seen = (f: number) => ids.reduce((a, id) => a + all[id] * regionSpots(key, f, [id]).reduce((x, p) => x + p.rx * p.ry, 0), 0);
  return seen(8) > seen(0) ? 8 : 0;
}

/** Nieruchomy ludzik z plamami (kafel Ciało w Daily, 2026-12-21, user: „podgląd, co boli, na szybko”): przód albo
 *  tył — ten, na którym widać więcej zaznaczeń. */
export function BodyStill({ sex, height, marks, softMarks }: { sex: 'f' | 'm'; height: number; marks: Record<string, number>; softMarks?: Record<string, number> }) {
  const key = `body-${sex}`;
  const sh = sheetOf(key);
  if (!sh) return null;
  const frame = betterSide(key, marks, softMarks) ?? 0;
  return <Frame sheetKey={key} frame={frame} scale={height / sh.h} marks={marks} softMarks={softMarks} selected={[]} />;
}

/** Plama bólu: miękki gradient od środka części, lekko poza jej krawędzie (bez obrysu), ale nigdy poza sylwetkę (`outlinePath`). */
function SpotE({ p, opacity, fill = 'url(#painSpot)' }: { p: Spot; opacity: number; fill?: string }) {
  return <Ellipse cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} fill={fill} opacity={opacity} transform={`rotate(${p.deg.toFixed(1)} ${p.cx.toFixed(1)} ${p.cy.toFixed(1)})`} />;
}
