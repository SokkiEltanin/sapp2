import { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { Minus, Plus } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { haptic } from '@/utils/haptics';
import { lockSwipe } from '@/utils/swipeLock';

// Liczba "przesuwana palcem" (2026-12-06, user: "zamiast wpisywać ręcznie, to pokazuje ostatnie
// i jak w zegarze możemy po prostu zeslajdować więcej, żeby trafić w tę liczbę"). Start od
// ostatniej znanej wartości (`base`), przeciąganie w bok zmienia ją: wolno = po jednym kroku,
// szybko = duże skoki (jak kółko przewijania). Każdy krok tyka (jak zegar). − / + = jeden krok,
// stuknięcie w liczbę = wpisanie z klawiatury. `value == null` = jeszcze nie ruszone (pokazuje
// `base` przygaszone).
const fmt = (n: number, d: number) => n.toLocaleString('pl-PL', { minimumFractionDigits: d, maximumFractionDigits: d });
const TICKS = 36, GAP = 9;

export default function ScrubNumber({
  label, value, base, onChange, step, decimals = 0, unit, pxPerStep = 5, maxBoost = 30, min = 0, sub, hint, accessibilityLabel,
}: {
  label: string;
  value: number | null;
  base: number;
  onChange: (n: number) => void;
  step: number;
  decimals?: number;
  unit?: string;
  pxPerStep?: number; // ile px wolnego przeciągnięcia = 1 krok
  maxBoost?: number;  // mnożnik przy szybkim ruchu
  min?: number;
  sub?: string | null;  // linijka pod liczbą (np. "+433 km od ostatniego")
  hint?: string;        // gdy nieruszone
  accessibilityLabel?: string;
}) {
  const s = makeS();
  const shown = value ?? base;
  const touched = value != null;
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const cur = useRef(shown);
  cur.current = shown;
  const acc = useRef(0), lastX = useRef(0), lastHap = useRef(0);
  const round = (n: number) => Math.max(min, Math.round(n / step) * step);

  const nudge = (steps: number, fast: boolean) => {
    const next = round(cur.current + steps * step);
    if (next === cur.current) return;
    cur.current = next;
    onChange(Number(next.toFixed(decimals)));
    const now = Date.now();
    if (now - lastHap.current > 32) { lastHap.current = now; if (fast) haptic.fineTick(); else haptic.tick(); }
  };
  const nudgeRef = useRef(nudge);
  nudgeRef.current = nudge; // gest (useMemo) woła zawsze świeżą wersję (aktualny onChange)

  const pan = useMemo(() => Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-6, 6])
    .failOffsetY([-14, 14])
    .onBegin(() => { acc.current = 0; lastX.current = 0; })
    .onStart(() => haptic.dragStart())
    .onUpdate((e) => {
      const dx = e.translationX - lastX.current;
      lastX.current = e.translationX;
      const v = Math.abs(e.velocityX);
      // Wolno → 1×, szybciej → rośnie do maxBoost (kwadratowo, żeby środek był jeszcze kontrolowalny).
      const boost = 1 + Math.min(maxBoost - 1, (Math.max(0, v - 250) / 900) ** 2 * maxBoost);
      acc.current += (dx / pxPerStep) * boost;
      const steps = acc.current > 0 ? Math.floor(acc.current) : Math.ceil(acc.current);
      if (steps !== 0) { acc.current -= steps; nudgeRef.current(steps, boost > 4); }
    })
    .onEnd(() => haptic.gestureEnd()),
  [pxPerStep, maxBoost]);

  // Linijka przesuwa się razem z wartością (wrażenie kręcenia kółkiem).
  const offset = ((((shown / step) * 3) % GAP) + GAP) % GAP;

  // Nieruszona: stuknięcie = "zgadza się" (przyjmij podpowiedź). Ruszona: stuknięcie = wpisz z klawiatury.
  const startEdit = () => {
    if (!touched) { haptic.key(); onChange(Number(base.toFixed(decimals))); return; }
    haptic.tap(); setText(fmt(shown, decimals).replace(/\s/g, '')); setEditing(true);
  };
  const commit = () => {
    const n = parseFloat(text.replace(/\s/g, '').replace(',', '.'));
    if (Number.isFinite(n) && n >= min) { haptic.key(); onChange(Number(n.toFixed(decimals))); }
    setEditing(false);
  };
  useEffect(() => { if (!editing) setText(''); }, [editing]);

  return (
    <View style={s.row}>
      <TouchableOpacity style={s.btn} onPress={() => { haptic.tick(); nudge(-1, false); }} hitSlop={6} accessibilityLabel={`${label} mniej`}>
        <Minus size={16} color={colors.text.secondary} />
      </TouchableOpacity>
      <GestureDetector gesture={pan}>
        <View style={s.mid} onTouchStart={lockSwipe} accessibilityLabel={accessibilityLabel ?? label}>
          <Text style={s.label}>{label}</Text>
          {editing ? (
            <TextInput
              value={text} onChangeText={setText} onSubmitEditing={commit} onBlur={commit} autoFocus
              keyboardType="decimal-pad" style={[s.val, s.input]} placeholder={fmt(base, decimals)} placeholderTextColor={colors.text.muted}
              accessibilityLabel={`${label} — wpisz`}
            />
          ) : (
            <TouchableOpacity onPress={startEdit} activeOpacity={0.7} accessibilityLabel={`${label}: ${fmt(shown, decimals)} — ${touched ? 'stuknij, żeby wpisać' : 'stuknij, żeby przyjąć'}`}>
              <Text style={[s.val, !touched && s.valIdle]} numberOfLines={1}>
                {fmt(shown, decimals)}{unit ? <Text style={s.unit}> {unit}</Text> : null}
              </Text>
            </TouchableOpacity>
          )}
          <Text style={s.sub} numberOfLines={1}>{touched ? (sub ?? ' ') : (hint ?? 'przeciągnij w bok · stuknij = zgadza się')}</Text>
          <View style={s.ruler} pointerEvents="none">
            {Array.from({ length: TICKS }, (_, i) => (
              <View key={i} style={[s.tick, { left: i * GAP - offset }, i % 5 === 0 && s.tickBig]} />
            ))}
          </View>
        </View>
      </GestureDetector>
      <TouchableOpacity style={s.btn} onPress={() => { haptic.tick(); nudge(1, false); }} hitSlop={6} accessibilityLabel={`${label} więcej`}>
        <Plus size={16} color={colors.text.secondary} />
      </TouchableOpacity>
    </View>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'stretch', gap: spacing[2], marginTop: spacing[2] },
  btn: { width: 40, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: c.ui.in },
  mid: { flex: 1, alignItems: 'center', paddingTop: 8, paddingBottom: 12, borderRadius: radius.md, backgroundColor: c.ui.in, overflow: 'hidden' },
  label: { fontSize: 10, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.6 },
  val: { fontSize: 24, fontFamily: 'Inter_900Black', color: c.text.primary, fontVariant: ['tabular-nums'], marginTop: 1 },
  valIdle: { color: c.text.muted },
  unit: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.muted },
  input: { minWidth: 120, textAlign: 'center', paddingVertical: 0 },
  sub: { fontSize: 10.5, fontFamily: 'Inter_700Bold', color: c.text.secondary, marginTop: 1 },
  ruler: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 9 },
  tick: { position: 'absolute', bottom: 0, width: 1, height: 4, backgroundColor: c.ui.dim },
  tickBig: { height: 8 },
}));
