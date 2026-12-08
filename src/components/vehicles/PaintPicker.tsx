import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, PanResponder, StyleSheet, type LayoutChangeEvent } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Plus } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { haptic } from '@/utils/haptics';
import { CAR_PAINTS } from '@/types/vehicles';
import { hexToHsl, hslToHex, normalizeHex, type Hsl } from '@/utils/paintColor';

// Wybór lakieru (2026-11-29): 12 gotowych kolorów + własny (user: "dodaj customowy kolor"). Własny = trzy
// suwaki (odcień, nasycenie, jasność) przeciągane palcem + pole na kod #rrggbb. Zmiana idzie od razu do
// `onChange`, więc podgląd auta nad listą zmienia kolor na żywo.

/** Pasek z gradientem; przeciągnięcie/stuknięcie ustawia wartość 0..1. */
function Bar({ value, stops, onChange }: { value: number; stops: string[]; onChange: (v: number) => void }) {
  const s = makeS();
  const width = useRef(1);
  const cb = useRef(onChange);
  cb.current = onChange;
  const pan = useMemo(() => {
    const at = (x: number) => cb.current(Math.min(1, Math.max(0, x / width.current)));
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => at(e.nativeEvent.locationX),
      onPanResponderMove: (e) => at(e.nativeEvent.locationX),
    });
  }, []);
  return (
    <View style={s.bar} onLayout={(e: LayoutChangeEvent) => { width.current = Math.max(1, e.nativeEvent.layout.width); }} {...pan.panHandlers}>
      <LinearGradient colors={stops as [string, string, ...string[]]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={[StyleSheet.absoluteFill, s.barFill]} pointerEvents="none" />
      <View style={[s.knob, { left: `${value * 100}%` }]} pointerEvents="none" />
    </View>
  );
}

export default memo(function PaintPicker({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const s = makeS();
  const preset = CAR_PAINTS.some((p) => p.c === value);
  const [open, setOpen] = useState(!preset);
  const [hsl, setHsl] = useState<Hsl>(() => hexToHsl(value));
  const [hexText, setHexText] = useState(value);
  // zmiana z zewnątrz (gotowy kolor) → suwaki i pole idą za nią
  useEffect(() => { setHexText(value); if (hslToHex(hsl) !== value) setHsl(hexToHsl(value)); }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const setPart = (part: Partial<Hsl>) => {
    const next = { ...hsl, ...part };
    setHsl(next);
    onChange(hslToHex(next));
  };
  const hueStops = ['#ff0000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#ff00ff', '#ff0000'];
  const satStops = [hslToHex({ ...hsl, s: 0 }), hslToHex({ ...hsl, s: 1 })];
  const lightStops = [hslToHex({ ...hsl, l: 0 }), hslToHex({ ...hsl, l: 0.5 }), hslToHex({ ...hsl, l: 1 })];

  return (
    <>
      <View style={s.row}>
        {CAR_PAINTS.map((p) => {
          const on = value === p.c;
          return (
            <TouchableOpacity key={p.c} style={[s.swatch, on && s.swatchOn]} onPress={() => { haptic.tap(); onChange(p.c); }}
              activeOpacity={0.8} accessibilityLabel={`Lakier ${p.l}`}>
              <View style={[s.dot, { backgroundColor: p.c }]} />
            </TouchableOpacity>
          );
        })}
        {/* własny: kropka w wybranym kolorze (gdy spoza listy) albo plus */}
        <TouchableOpacity style={[s.swatch, (!preset || open) && s.swatchOn]} onPress={() => { haptic.tap(); setOpen((o) => !o); }}
          activeOpacity={0.8} accessibilityLabel="Własny kolor lakieru">
          <View style={[s.dot, s.customDot, !preset && { backgroundColor: value }]}>
            {preset && <Plus size={14} color={colors.text.secondary} />}
          </View>
        </TouchableOpacity>
      </View>

      {open && (
        <View style={s.panel}>
          <Text style={s.lab}>Odcień</Text>
          <Bar value={hsl.h / 360} stops={hueStops} onChange={(v) => setPart({ h: Math.min(359.9, v * 360) })} />
          <Text style={s.lab}>Nasycenie</Text>
          <Bar value={hsl.s} stops={satStops} onChange={(v) => setPart({ s: v })} />
          <Text style={s.lab}>Jasność</Text>
          <Bar value={hsl.l} stops={lightStops} onChange={(v) => setPart({ l: v })} />
          <View style={s.hexRow}>
            <View style={[s.hexDot, { backgroundColor: value }]} />
            <TextInput
              value={hexText}
              onChangeText={(t) => { setHexText(t); const n = normalizeHex(t); if (n) { setHsl(hexToHsl(n)); onChange(n); } }}
              style={s.hexInput}
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={7}
              placeholder="#364151"
              placeholderTextColor={colors.text.muted}
              accessibilityLabel="Kod koloru"
            />
            <Text style={s.hint}>wpisz kod koloru albo przesuń suwaki</Text>
          </View>
        </View>
      )}
    </>
  );
});

const makeS = themedStyles((c) => StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2], marginTop: spacing[2] },
  swatch: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  swatchOn: { borderColor: c.text.primary },
  dot: { width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  customDot: { alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg.primary, borderStyle: 'dashed', borderColor: c.border.default },
  panel: { marginTop: spacing[2], padding: spacing[3], borderRadius: radius.md, backgroundColor: c.bg.primary, gap: 6 },
  lab: { fontSize: 10.5, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 2 },
  bar: { height: 28, borderRadius: 14, justifyContent: 'center' },
  barFill: { borderRadius: 14 },
  knob: { position: 'absolute', width: 22, height: 22, marginLeft: -11, borderRadius: 11, borderWidth: 3, borderColor: '#fff', backgroundColor: 'rgba(0,0,0,0.25)' },
  hexRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], marginTop: spacing[2] },
  hexDot: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  hexInput: {
    width: 96, fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary, fontVariant: ['tabular-nums'],
    borderWidth: 1, borderColor: c.border.default, borderRadius: radius.sm, paddingHorizontal: spacing[2], paddingVertical: 6,
  },
  glossRow: { flexDirection: 'row', gap: spacing[2], marginBottom: 4 },
  glossChip: { flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: radius.full, borderWidth: 1, borderColor: c.border.default, backgroundColor: c.bg.elevated },
  glossChipOn: { backgroundColor: c.text.bright, borderColor: c.text.bright },
  glossTxt: { fontSize: 11.5, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  glossTxtOn: { color: c.bg.primary },
  hint: { flex: 1, fontSize: 11, fontFamily: 'Inter_500Medium', color: c.text.muted },
}));

// Połysk (2026-11-29, user: "przy wyborze koloru poziom matowienia / metaliku"): 3 gotowe + suwak.
const GLOSS_PRESETS: { v: number; l: string }[] = [{ v: 0, l: 'Mat' }, { v: 0.5, l: 'Satyna' }, { v: 1, l: 'Metalik' }];
export const glossLabel = (g: number) => (g < 0.15 ? 'mat' : g < 0.75 ? 'satyna' : 'metalik');

/** Rząd chipów wyboru (felgi, kolor felg, światła, migacze — 2026-12-08), styl jak presety połysku. */
export function OptionChips<T extends string>({ value, options, onChange }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  const s = makeS();
  return (
    <View style={[s.glossRow, { flexWrap: 'wrap' }]}>
      {options.map(([v, l]) => (
        <TouchableOpacity key={v} style={[s.glossChip, value === v && s.glossChipOn]} onPress={() => { haptic.tap(); onChange(v); }} activeOpacity={0.8} accessibilityLabel={l}>
          <Text style={[s.glossTxt, value === v && s.glossTxtOn]} numberOfLines={1}>{l}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

export function GlossPicker({ value, onChange }: { value: number; onChange: (g: number) => void }) {
  const s = makeS();
  return (
    <View style={s.panel}>
      <View style={s.glossRow}>
        {GLOSS_PRESETS.map((p) => {
          const on = Math.abs(value - p.v) < 0.05;
          return (
            <TouchableOpacity key={p.l} style={[s.glossChip, on && s.glossChipOn]} onPress={() => { haptic.tap(); onChange(p.v); }} activeOpacity={0.8} accessibilityLabel={`Połysk: ${p.l}`}>
              <Text style={[s.glossTxt, on && s.glossTxtOn]}>{p.l}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <Bar value={value} stops={['#2a2a2a', '#8a8a8a', '#f2f2f2']} onChange={(v) => onChange(Math.round(v * 20) / 20)} />
    </View>
  );
}
