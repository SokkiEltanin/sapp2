import { useCallback, useRef, useState } from 'react';
import { create } from 'zustand';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Platform } from 'react-native';
import { Brush, Eraser, Hand, Highlighter, Pencil, PenLine, Plus, Undo2 } from 'lucide-react-native';
import ColorPicker from './ColorPicker';
import type { DrawTool, PenKind, PressureInfo } from './DrawingCanvas';
import { colors } from '@/theme/colors';
import { radius, spacing, themedStyles } from '@/theme';
import { usePenStore } from '@/store/penStore';
import { haptic } from '@/utils/haptics';

// Narzędzia rysowania (z app/note.tsx, 2026-12-31): jeden rząd — pióro, gumka, kolory, cofnij; panele nad nim.
export const PEN_COLORS = ['#F2F2F2', '#EF4444', '#FBBF24', '#22C55E', '#60A5FA', '#A78BFA'];
// Grubości (2026-11-18): 5 do wyboru w panelu pióra — kółko w podglądzie ma realny rozmiar kreski.
export const PEN_WIDTHS = [2, 4, 6, 9, 14];
// Narzędzia (2026-11-22, user: "więcej pędzli / ołówków"): rysowanie w DrawingCanvas's strokeEl.
const PEN_KINDS: [PenKind, string, string, typeof PenLine][] = [
  ['pen', 'Pióro', 'stała grubość', PenLine],
  ['brush', 'Pędzel', 'nacisk = grubość', Brush],
  ['pencil', 'Ołówek', 'cienki, jak grafit', Pencil],
  ['marker', 'Zakreślacz', 'przezroczysty', Highlighter],
];

// Odczyt nacisku (2026-11-18, user: "rysowanie laguje"): stan w małym store poza ekranem — wcześniej useState
// w ekranie przerysowywał CAŁĄ notatkę 10×/s w trakcie rysowania. Ostatni odczyt zostaje 2 s.
const usePressureLive = create<{ p: PressureInfo | null }>(() => ({ p: null }));
export function usePressure() {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  return useCallback((p: PressureInfo | null) => {
    if (timer.current) clearTimeout(timer.current);
    if (p) usePressureLive.setState({ p });
    else timer.current = setTimeout(() => usePressureLive.setState({ p: null }), 2000);
  }, []);
}
function PressureLabel({ brush, style }: { brush: boolean; style: any }) {
  const pressure = usePressureLive((st) => st.p);
  return (
    <Text style={style} numberOfLines={1}>
      {pressure
        ? (pressure.stylus ? `Nacisk rysika ${Math.round((pressure.pressure ?? 0) * 100)}% · ×${pressure.factor.toFixed(2).replace('.', ',')}` : `Palec · grubość z szybkości ×${pressure.factor.toFixed(2).replace('.', ',')}`)
        : brush ? 'Rysuj S-Penem — mocniej = grubiej' : ''}
    </Text>
  );
}

export type DrawPanel = 'pen' | 'color' | null;
export default function DrawTools({ tool, setTool, panel, setPanel, canUndo, onUndo }: {
  tool: DrawTool; setTool: (f: (t: DrawTool) => DrawTool) => void;
  panel: DrawPanel; setPanel: (p: DrawPanel) => void; // otwarty panel zamyka też nowa kreska
  canUndo: boolean; onUndo: () => void;
}) {
  const s = makeS();
  const penFinger = usePenStore((st) => st.fingerScroll);
  const penSeen = usePenStore((st) => st.stylusSeen);
  const [quick] = useState(() => PEN_COLORS.slice(0, 4));
  const own = !quick.includes(tool.color);
  const KIcon = (PEN_KINDS.find((x) => x[0] === tool.kind) ?? PEN_KINDS[0])[3];
  return (
    <View>
      {panel === 'color' && (
        <View style={s.panel}>
          <ColorPicker base={PEN_COLORS} value={tool.color} onPick={(c) => setTool((t) => ({ ...t, color: c, eraser: false }))} size={28} />
        </View>
      )}
      {/* Panel narzędzia (2026-11-18, user: "pędzel/pióro jako jedno, po kliknięciu wybór i
          wielkość kółeczka z wizualizacją"): rodzaj + grubość z podglądem w bieżącym kolorze. */}
      {panel === 'pen' && (
        <View style={s.panel}>
          <View style={s.kinds}>
            {PEN_KINDS.map(([k, label, desc, Icon]) => {
              const on = tool.kind === k;
              return (
                <TouchableOpacity key={k} onPress={() => { haptic.tap(); setTool((t) => ({ ...t, kind: k, eraser: false })); setPanel(null); }} style={[s.kind, on && s.kindOn]} accessibilityLabel={label}>
                  <Icon size={16} color={on ? colors.bg.primary : colors.text.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={[s.kindTxt, on && { color: colors.bg.primary }]}>{label}</Text>
                    <Text style={[s.kindDesc, on && { color: colors.bg.primary, opacity: 0.7 }]} numberOfLines={1}>{desc}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
          <View style={s.widths}>
            {PEN_WIDTHS.map((w) => {
              const d = Math.max(4, w * 1.6);
              return (
                <TouchableOpacity key={w} onPress={() => { haptic.tap(); setTool((t) => ({ ...t, width: w, eraser: false })); setPanel(null); }} style={[s.width, tool.width === w && s.widthOn]} accessibilityLabel={`Grubość ${w}`}>
                  <View style={{ width: d, height: d, borderRadius: d / 2, backgroundColor: tool.color }} />
                </TouchableOpacity>
              );
            })}
          </View>
          <PressureLabel brush={tool.kind === 'brush'} style={s.pressure} />
        </View>
      )}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.barScroll} contentContainerStyle={s.bar} keyboardShouldPersistTaps="always">
        {/* Jedno narzędzie: ikona pióra/pędzla + kropka w kolorze i grubości; stuknięcie = panel. */}
        <TouchableOpacity onPress={() => { haptic.tap(); if (tool.eraser) setTool((t) => ({ ...t, eraser: false })); else setPanel(panel === 'pen' ? null : 'pen'); }}
          style={[s.tool, s.pen, !tool.eraser && s.toolOn]} accessibilityLabel={`${PEN_KINDS.find((x) => x[0] === tool.kind)?.[1] ?? 'Pióro'} — zmień narzędzie i grubość`}>
          <KIcon size={18} color={colors.text.primary} />
          <View style={{ width: Math.max(5, tool.width * 0.9), height: Math.max(5, tool.width * 0.9), borderRadius: 8, backgroundColor: tool.color }} />
        </TouchableOpacity>
        <TouchableOpacity onPress={() => { haptic.tap(); setPanel(null); setTool((t) => ({ ...t, eraser: !t.eraser })); }} style={[s.tool, tool.eraser && s.toolOn]} accessibilityLabel="Gumka">
          <Eraser size={18} color={tool.eraser ? colors.text.bright : colors.text.secondary} />
        </TouchableOpacity>
        {quick.map((c) => (
          <TouchableOpacity key={c} onPress={() => { haptic.tap(); setTool((t) => ({ ...t, color: c, eraser: false })); }} style={s.swBtn} accessibilityLabel={`Kolor ${c}`}>
            <View style={[s.ring, !tool.eraser && tool.color === c && s.ringOn]}><View style={[s.sw, { backgroundColor: c }]} /></View>
          </TouchableOpacity>
        ))}
        <TouchableOpacity onPress={() => { haptic.tap(); setPanel(panel === 'color' ? null : 'color'); }} style={s.swBtn} accessibilityLabel="Więcej kolorów i moja paleta">
          <View style={[s.ring, own && !tool.eraser && s.ringOn]}>
            <View style={[s.sw, s.more, own && { backgroundColor: tool.color }]}>{own ? null : <Plus size={13} color={colors.text.primary} />}</View>
          </View>
        </TouchableOpacity>
        {/* Palec rysuje / przewija — gdy appka wykryła S-Pena (inaczej palec zawsze rysuje). */}
        {penSeen && (
          <TouchableOpacity onPress={() => { haptic.tap(); usePenStore.getState().set({ fingerScroll: !penFinger }); }}
            style={[s.tool, !penFinger && s.toolOn]} accessibilityLabel={penFinger ? 'Palec przewija — stuknij, żeby rysował' : 'Palec rysuje — stuknij, żeby przewijał'}>
            <Hand size={18} color={!penFinger ? colors.text.bright : colors.text.secondary} />
          </TouchableOpacity>
        )}
        <TouchableOpacity onPress={() => { haptic.tap(); onUndo(); }} style={s.tool} accessibilityLabel={Platform.OS === 'web' ? 'Cofnij (Ctrl+Z)' : 'Cofnij'}>
          <Undo2 size={18} color={canUndo ? colors.text.primary : colors.text.muted} />
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  barScroll: { flexGrow: 0, height: 50, borderRadius: radius.lg, backgroundColor: c.bg.card },
  bar: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 1, paddingHorizontal: 5 },
  tool: { width: 38, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  pen: { width: 48, flexDirection: 'row', gap: 4 },
  toolOn: { backgroundColor: c.ui.dim },
  swBtn: { width: 34, height: 40, alignItems: 'center', justifyContent: 'center' },
  ring: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  ringOn: { borderColor: c.text.bright },
  sw: { width: 21, height: 21, borderRadius: 11 },
  more: { backgroundColor: c.ui.in2, alignItems: 'center', justifyContent: 'center' },
  panel: { padding: spacing[3], marginBottom: spacing[2], gap: spacing[3], borderRadius: radius.lg, backgroundColor: c.bg.card },
  kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  kind: { flexGrow: 1, flexBasis: '46%', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 8, borderRadius: radius.md, backgroundColor: c.ui.in },
  kindOn: { backgroundColor: c.text.bright },
  kindTxt: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  kindDesc: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  widths: { flexDirection: 'row', justifyContent: 'space-between' },
  width: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  widthOn: { backgroundColor: c.ui.dim },
  pressure: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, textAlign: 'center', marginTop: -4 },
}));
