import { useEffect, useImperativeHandle, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import ColorPicker from './ColorPicker';
import WebRichField from './WebRichField';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, Platform, ScrollView } from 'react-native';
import { runTextStyle } from './richStyle';
import { Bold, Italic, Underline, Type, Palette, Highlighter, RemoveFormatting, Minus, Plus } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import {
  applyStyle, onTextEdit, styleAt, allHave, segments, fitRuns, clean, SIZE_PX, sizePx, SIZE_MIN, SIZE_MAX,
  type TextRun, type RunStyle, type TextSize,
} from '@/utils/richText';
import { RawText } from '@/i18n/rn';
import { haptic } from '@/utils/haptics';
import { inkOn } from '@/utils/notePage';

// Edytor tekstu z formatowaniem (2026-11-14): pogrubienie, kursywa, podkreślenie,
// wielkość, kolor tekstu i zakreślacz (paleta + własny kolor #hex). Przybornik na
// dole — na Androidzie ekran kurczy się nad klawiaturą (adjustResize), więc pasek
// siedzi tuż nad nią. Bez zaznaczenia: styl dotyczy tego, co zaraz napiszesz.
// Logika odcinków: utils/richText.ts. Komputer (web): od 2026-11-16 pole
// `WebRichField` (contentEditable) — formatowanie widać od razu, Ctrl+B/I/U.
const PALETTE = [
  '#F2F2F2', '#A3A3A3', '#F87171', '#FB923C', '#FBBF24', '#A3E635', '#4ADE80', '#2DD4BF',
  '#38BDF8', '#60A5FA', '#818CF8', '#A78BFA', '#E879F9', '#F472B6', '#D6A15E', '#EF4444',
];
const HIGHLIGHTS = ['#FDE04766', '#4ADE8055', '#60A5FA55', '#F472B655', '#FB923C55', '#A78BFA55'];
const SIZES: [TextSize, string][] = [['s', 'Mały'], ['m', 'Normalny'], ['l', 'Duży'], ['xl', 'Nagłówek']];

type Panel = 'size' | 'color' | 'highlight' | null;

/** Miejsce kursora i ustawianie go z zewnątrz (app/note.tsx: „wstaw listę tutaj”, przycisk Tekst). */
export interface RichControl { cursor: () => { part: number; at: number }; focus: (part: number) => void }

// Od 2026-12-31 notatka ma kilka pól tekstu (nad i pod listami, utils/noteBlocks.ts). Pasek i style dotyczą tego, w którym
// stoi kursor (`active`); układ strony składa rodzic w `children(field, bar)`.
export default function RichTextEditor({ parts, active, onActive, onChange, autoFocus, control, ink, editable = true, placeholder, accent, children }: {
  parts: { id: string; text: string; runs: TextRun[] }[];
  active: number; onActive: (part: number) => void;
  onChange: (part: number, text: string, runs: TextRun[]) => void;
  autoFocus?: boolean;
  control?: MutableRefObject<RichControl | null>;
  // `ink` (2026-11-22, kolor strony notatki): tekst/placeholder w kolorach strony; na jasnej
  // stronie prawie-białe kolory liter rysują się jako czarne (utils/notePage.ts's inkOn).
  ink?: { text: string; muted: string; light: boolean };
  editable?: boolean;
  placeholder: (part: number) => string;
  accent: string; // kolor trybu: kursor i włączone narzędzia
  children: (field: (part: number) => ReactNode, bar: ReactNode) => ReactNode;
}) {
  const s = makeS();
  const act = useRef(active);
  act.current = Math.min(active, parts.length - 1);
  const { text, runs } = parts[act.current];
  const fitted = useMemo(() => fitRuns(runs, text.length), [runs, text.length]);
  const fields = useRef(new Map<string, TextInput | null>());
  const sel = useRef({ start: text.length, end: text.length });
  const [selState, setSelState] = useState(sel.current);
  // Styl "na zapas" (bez zaznaczenia) — obowiązuje, dopóki kursor stoi w tym miejscu.
  const [pending, setPending] = useState<{ at: number; st: RunStyle } | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const trackW = useRef(1);
  const [dragPx, setDragPx] = useState<number | null>(null);
  const pxAt = (x: number) => Math.round(SIZE_MIN + Math.min(1, Math.max(0, x / trackW.current)) * (SIZE_MAX - SIZE_MIN));

  const hasSel = selState.end > selState.start;
  const cur: RunStyle = hasSel ? styleAt(fitted, selState.start + 1) : pending && pending.at === selState.start ? pending.st : styleAt(fitted, selState.start);

  const curPx = sizePx(cur.z);
  const shownPx = dragPx ?? curPx;
  // Komputer: po akcji z paska fokus i zaznaczenie wracają do pola (WebRichField).
  const [focusTick, setFocusTick] = useState(0);
  const apply = (patch: Partial<RunStyle>) => {
    haptic.tap();
    if (Platform.OS === 'web') setFocusTick((t) => t + 1);
    const { start, end } = sel.current;
    if (end > start) { remember(text, true); onChange(act.current, text, applyStyle(fitted, start, end, patch)); relayout(); }
    else setPending({ at: start, st: clean({ ...cur, ...patch }) });
  };
  const toggle = (k: 'b' | 'i' | 'u') => {
    const { start, end } = sel.current;
    const on = end > start ? allHave(fitted, start, end, k) : !!cur[k];
    apply({ [k]: !on });
  };

  // Miejsce edycji liczone z RÓŻNICY tekstów, nie z kursora (2026-11-16, user: "jak
  // zaznaczone np. podkreślenie, to ponowne kliknięcie ma wyłączać"): na Androidzie
  // zmiana zaznaczenia przychodzi PRZED zmianą tekstu, więc kursor był już dalej,
  // styl "na zapas" (np. wyłączone podkreślenie) się gubił i litery wracały podkreślone.
  // Znikające linie (2026-11-22, user: "dodałem jedną literkę i zniknął tekst"): Android po
  // podmianie odcinków (spany) w polu potrafi nie przerysować części linii — tekst jest
  // zapisany (widget pokazywał całość), ale w polu pusto. Chwilę po pisaniu wymuszamy
  // ponowne ułożenie tekstu: szerokość pola na moment o 1 px mniejsza i z powrotem.
  const [nudge, setNudge] = useState(0);
  const nudgeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (nudgeTimer.current) clearTimeout(nudgeTimer.current); }, []);
  const relayout = () => {
    if (Platform.OS !== 'android') return;
    if (nudgeTimer.current) clearTimeout(nudgeTimer.current);
    nudgeTimer.current = setTimeout(() => {
      setNudge(1);
      nudgeTimer.current = setTimeout(() => setNudge(0), 32);
    }, 120);
  };

  // Cofanie tekstu na komputerze (2026-12-27): pole przepisuje HTML po każdej literze, a to kasuje historię
  // przeglądarki — Ctrl+Z nic nie robiło. Nowy krok po pauzie 0,5 s, wklejeniu, skasowaniu zaznaczenia albo stylu.
  type Snap = { text: string; runs: TextRun[] };
  type Hist = { past: Snap[]; future: Snap[]; at: number; last: string | null };
  const hists = useRef(new Map<string, Hist>());
  const histOf = (): Hist => {
    const id = parts[act.current].id;
    let h = hists.current.get(id);
    if (!h) { h = { past: [], future: [], at: 0, last: null }; hists.current.set(id, h); }
    return h;
  };
  const remember = (next: string, force = false) => {
    if (Platform.OS !== 'web') return;
    const u = histOf(), now = Date.now();
    if (u.last != null && u.last !== text) { u.past = []; u.future = []; u.at = 0; } // zmiana z innego urządzenia
    if (force || now - u.at > 500 || Math.abs(next.length - text.length) > 1) u.past = [...u.past, { text, runs: fitted }].slice(-200);
    u.future = []; u.at = now; u.last = next;
  };
  const stepUndo = (redo: boolean) => {
    const u = histOf();
    if (u.last != null && u.last !== text) { u.past = []; u.future = []; return; } // tekst przyszedł z innego urządzenia — nie kasuj go
    const from = redo ? u.future : u.past, to = redo ? u.past : u.future;
    const snap = from.pop();
    if (!snap) return;
    to.push({ text, runs: fitted });
    u.at = 0; u.last = snap.text;
    onChange(act.current, snap.text, snap.runs);
  };

  const lastSel = useRef(new Map<string, { start: number; end: number }>()); // Android zgłasza kursor przed fokusem
  const pick = (i: number) => {
    if (act.current === i) return;
    act.current = i;
    const end = parts[i].text.length;
    sel.current = lastSel.current.get(parts[i].id) ?? { start: end, end };
    setSelState(sel.current);
    setPending(null);
  };
  useImperativeHandle(control, () => ({
    cursor: () => ({ part: act.current, at: sel.current.start }),
    focus: (i) => {
      pick(i); onActive(i);
      if (Platform.OS === 'web') setFocusTick((t) => t + 1);
      else setTimeout(() => fields.current.get(parts[i]?.id ?? '')?.focus(), 30);
    },
  }));

  const handleText = (i: number, t: string) => {
    if (i !== act.current) { // pisanie w polu, które jeszcze nie zgłosiło kursora
      pick(i); onActive(i);
      const p = parts[i];
      onChange(i, t, onTextEdit(p.text, t, fitRuns(p.runs, p.text.length), styleAt(fitRuns(p.runs, p.text.length), t.length)));
      return;
    }
    relayout();
    let at = 0;
    const max = Math.min(text.length, t.length);
    while (at < max && text[at] === t[at]) at++;
    const { start } = sel.current;
    // Znak taki sam jak następny („a” przed „auto”): miejsce wstawienia z kursora, nie z porównania tekstów (2026-12-31).
    const ins = t.length - text.length;
    const spot = ins > 0 ? [start, start - ins].find((p) => p >= 0 && p <= at && text.slice(p) === t.slice(p + ins)) : undefined;
    if (spot != null) at = spot;
    const live = pending && (pending.at === at || pending.at === start) ? pending : null;
    const typing = live ? live.st : styleAt(fitted, at);
    const next = onTextEdit(text, t, fitted, typing, spot ?? Infinity);
    if (live) setPending({ at: at + Math.max(0, t.length - text.length), st: live.st });
    else if (pending) setPending(null);
    remember(t);
    onChange(i, t, next);
  };

  const web = Platform.OS === 'web';
  const field = (i: number) => {
    const p = parts[i];
    const segs0 = segments(p.text, p.runs);
    const segs = ink?.light ? segs0.map((g) => (g.st.c ? { ...g, st: { ...g.st, c: inkOn(g.st.c, true) } } : g)) : segs0;
    const onSel = (x: { start: number; end: number }) => { if (act.current !== i) { pick(i); onActive(i); } sel.current = x; setSelState(x); };
    return web ? (
      <WebRichField
        key={p.id}
        segs={segs}
        text={p.text}
        onInput={(t) => handleText(i, t)}
        onSelect={onSel}
        onFocus={() => { pick(i); onActive(i); }}
        onKey={(k) => toggle(k)}
        onUndo={stepUndo}
        editable={editable}
        minHeight={22}
        autoFocus={autoFocus && i === 0}
        focusTick={i === act.current ? focusTick : 0}
        placeholder={placeholder(i)}
        ink={ink}
        caret={accent}
      />
    ) : (
      <TextInput
        key={p.id}
        ref={(x) => { if (x) fields.current.set(p.id, x); else fields.current.delete(p.id); }}
        onFocus={() => { pick(i); onActive(i); }}
        onChangeText={(t) => handleText(i, t)}
        onSelectionChange={(e) => { lastSel.current.set(p.id, e.nativeEvent.selection); if (i === act.current) onSel(e.nativeEvent.selection); }}
        placeholder={placeholder(i)}
        placeholderTextColor={ink?.muted ?? colors.text.muted}
        style={[s.body, nudge && i === act.current ? { paddingRight: spacing[4] + 1 } : null, ink ? { color: ink.text } : null]}
        multiline
        textAlignVertical="top"
        autoFocus={autoFocus && i === 0}
        editable={editable}
        scrollEnabled={false}
        cursorColor={accent}
        selectionColor={`${accent}66`}
      >
        {segs.map((g, k) => <RawText key={k} style={runTextStyle(g.st)}>{g.t}</RawText>)}
      </TextInput>
    );
  };

  const tint = { backgroundColor: `${accent}2E` };
  const bar = (
    <View>
      {panel === 'size' && (
        <View style={s.panelCol}>
          {/* Płynny rozmiar (2026-11-16): suwak 10–48 px + −/+ co 1 px, presety niżej. */}
          <View style={s.sizeRow}>
            <TouchableOpacity style={s.stepBtn} onPress={() => apply({ z: Math.max(SIZE_MIN, curPx - 1) })} accessibilityLabel="Mniejszy tekst">
              <Minus size={15} color={colors.text.primary} />
            </TouchableOpacity>
            <View
              style={s.sizeTrack}
              onLayout={(e) => { trackW.current = e.nativeEvent.layout.width; }}
              onStartShouldSetResponder={() => true}
              onMoveShouldSetResponder={() => true}
              onResponderTerminationRequest={() => false}
              onResponderGrant={(e) => setDragPx(pxAt(e.nativeEvent.locationX))}
              onResponderMove={(e) => setDragPx(pxAt(e.nativeEvent.locationX))}
              onResponderRelease={(e) => { const z = pxAt(e.nativeEvent.locationX); setDragPx(null); apply({ z }); }}
            >
              <View style={s.sizeRail} pointerEvents="none" />
              <View style={[s.sizeFill, { width: `${((shownPx - SIZE_MIN) / (SIZE_MAX - SIZE_MIN)) * 100}%` }]} pointerEvents="none" />
              <View style={[s.sizeKnob, { left: `${((shownPx - SIZE_MIN) / (SIZE_MAX - SIZE_MIN)) * 100}%` }]} pointerEvents="none" />
            </View>
            <TouchableOpacity style={s.stepBtn} onPress={() => apply({ z: Math.min(SIZE_MAX, curPx + 1) })} accessibilityLabel="Większy tekst">
              <Plus size={15} color={colors.text.primary} />
            </TouchableOpacity>
            <Text style={s.sizeVal}>{shownPx}</Text>
          </View>
          <View style={s.presetRow}>
            {SIZES.map(([z, label]) => {
              const on = curPx === SIZE_PX[z as 's'];
              return (
                <TouchableOpacity key={String(z)} style={[s.sizeBtn, on && s.on]} onPress={() => apply({ z })}>
                  <Text style={[s.sizeLabel, { fontSize: Math.min(SIZE_PX[z as 's'], 20) }, on && s.onLabel]}>{label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}
      {panel === 'color' && (
        <View style={s.panelCol}>
          <ColorPicker base={PALETTE} value={cur.c ?? '#F2F2F2'} onPick={(c) => apply({ c: c.toUpperCase() === '#F2F2F2' ? undefined : c })} />
        </View>
      )}
      {panel === 'highlight' && (
        <View style={s.panel}>
          <TouchableOpacity style={[s.swatch, s.noHl, !cur.h && s.swatchOn]} onPress={() => apply({ h: undefined })} accessibilityLabel="Bez zakreślenia" hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }} />
          {HIGHLIGHTS.map((c) => (
            <TouchableOpacity key={c} onPress={() => apply({ h: c })} style={[s.swatch, { backgroundColor: c }, cur.h === c && s.swatchOn]} accessibilityLabel={`Zakreślacz ${c}`} hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }} />
          ))}
        </View>
      )}

      {/* Przybornik nad klawiaturą */}
      <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} style={s.barScroll} contentContainerStyle={s.bar}>
        <TouchableOpacity style={[s.tool, cur.b && tint]} onPress={() => { haptic.toggle(!cur.b); toggle('b'); }} accessibilityLabel="Pogrubienie"><Bold size={18} color={cur.b ? accent : colors.text.primary} /></TouchableOpacity>
        <TouchableOpacity style={[s.tool, cur.i && tint]} onPress={() => { haptic.toggle(!cur.i); toggle('i'); }} accessibilityLabel="Kursywa"><Italic size={18} color={cur.i ? accent : colors.text.primary} /></TouchableOpacity>
        <TouchableOpacity style={[s.tool, cur.u && tint]} onPress={() => { haptic.toggle(!cur.u); toggle('u'); }} accessibilityLabel="Podkreślenie"><Underline size={18} color={cur.u ? accent : colors.text.primary} /></TouchableOpacity>
        <View style={s.sep} />
        <TouchableOpacity style={[s.tool, panel === 'size' && tint]} onPress={() => { haptic.tap(); setPanel(panel === 'size' ? null : 'size'); }} accessibilityLabel="Wielkość tekstu">
          <Type size={18} color={panel === 'size' ? accent : colors.text.primary} />
          {curPx !== SIZE_PX.m ? <Text style={s.badge}>{curPx}</Text> : null}
        </TouchableOpacity>
        <TouchableOpacity style={[s.tool, panel === 'color' && tint]} onPress={() => { haptic.tap(); setPanel(panel === 'color' ? null : 'color'); }} accessibilityLabel="Kolor tekstu">
          <Palette size={17} color={cur.c ?? colors.text.primary} />
        </TouchableOpacity>
        <TouchableOpacity style={[s.tool, panel === 'highlight' && tint]} onPress={() => { haptic.tap(); setPanel(panel === 'highlight' ? null : 'highlight'); }} accessibilityLabel="Zakreślacz">
          <Highlighter size={17} color={colors.text.primary} />
          {cur.h ? <View style={[s.hlDot, { backgroundColor: cur.h }]} /> : null}
        </TouchableOpacity>
        <View style={s.sep} />
        <TouchableOpacity style={s.tool} onPress={() => apply({ b: false, i: false, u: false, c: undefined, h: undefined, z: undefined })} accessibilityLabel="Wyczyść formatowanie">
          <RemoveFormatting size={17} color={colors.text.muted} />
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
  return <>{children(field, bar)}</>;
}

const makeS = themedStyles((c) => StyleSheet.create({
  body: { minHeight: 32, fontSize: 15, lineHeight: 22, fontFamily: 'Inter_500Medium', color: c.text.primary, paddingHorizontal: 16, paddingTop: 5, paddingBottom: 5 },
  barScroll: { flexGrow: 0, height: 50, borderRadius: radius.lg, backgroundColor: c.bg.card },
  bar: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 2, paddingHorizontal: 6 },
  tool: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  on: { backgroundColor: c.text.bright },
  onLabel: { color: c.bg.primary },
  sep: { width: 1, height: 22, backgroundColor: c.ui.line, marginHorizontal: 2 },
  badge: { position: 'absolute', bottom: 3, right: 4, fontSize: 11, fontFamily: 'Inter_900Black', color: c.text.secondary },
  hlDot: { position: 'absolute', bottom: 6, width: 16, height: 3, borderRadius: 2 },
  panel: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, padding: spacing[3], marginBottom: spacing[2], borderRadius: radius.lg, backgroundColor: c.bg.card },
  panelCol: { padding: spacing[3], marginBottom: spacing[2], gap: spacing[2], borderRadius: radius.lg, backgroundColor: c.bg.card },
  sizeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  stepBtn: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: c.border.default, alignItems: 'center', justifyContent: 'center' },
  sizeTrack: { flex: 1, height: 34, justifyContent: 'center' },
  sizeRail: { position: 'absolute', left: 0, right: 0, height: 6, borderRadius: 3, backgroundColor: c.ui.in2 },
  sizeFill: { position: 'absolute', left: 0, height: 6, borderRadius: 3, backgroundColor: c.text.secondary },
  sizeKnob: { position: 'absolute', width: 22, height: 22, marginLeft: -11, borderRadius: 11, backgroundColor: c.text.bright },
  sizeVal: { width: 28, textAlign: 'right', fontSize: 14, fontFamily: 'Inter_900Black', color: c.text.bright, fontVariant: ['tabular-nums'] },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  sizeBtn: { paddingHorizontal: spacing[3], height: 36, borderRadius: radius.md, borderWidth: 1, borderColor: c.border.default, justifyContent: 'center' },
  sizeLabel: { fontFamily: 'Inter_700Bold', color: c.text.primary },
  swatch: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: 'transparent' },
  swatchOn: { borderColor: c.text.bright },
  noHl: { borderColor: c.border.default, borderStyle: 'dashed' },
}));
