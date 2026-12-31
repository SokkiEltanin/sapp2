import { useState } from 'react';
import { View, Text, StyleSheet, Pressable, type LayoutChangeEvent } from 'react-native';
import type { Note } from '@/types/notes';
import { StrokesLayer } from './DrawingCanvas';
import { runTextStyle } from './richStyle';
import { segments, hasFormatting } from '@/utils/richText';
import { useNoteViewStore } from '@/store/noteViewStore';
import { C } from '@/ui/theme';
import { RawText } from '@/i18n/rn';
import PagePattern from './PagePattern';
import { Check } from 'lucide-react-native';
import { LIST_GEO as G } from './ListBlock';
import { itemsIn, splitNote } from '@/utils/noteBlocks';
import { pageInk, inkOn } from '@/utils/notePage';

// Notatka na kaflu Dashboardu jako POMNIEJSZONA STRONA 1:1 (2026-11-15) — tekst i kreski
// w tych samych proporcjach co w edytorze (app/note.tsx, RichTextEditor `page`), więc
// linia "widoczne na Dashboardzie" w edytorze wypada dokładnie tam, gdzie kafel ucina.
// Stałe = styl pola w RichTextEditor (s.body) i listy (ListBlock's LIST_GEO); wiersz „Dodaj” zostaje pustym odstępem.
const FONT = 15, LINE = 22, PAD_X = 16, PAD_TOP = 5;

export default function NotePage({ note, onToggle }: { note: Note; onToggle?: (itemId: string) => void }) {
  const pageW = useNoteViewStore((st) => st.pageW);
  const setTile = useNoteViewStore((st) => st.setTile);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setBox({ w: width, h: height });
    setTile(width, height);
  };
  // Szerokość strony z edytora (gdy jeszcze nieznana — przybliżenie: ~1,4× kafla).
  const k = box.w > 0 ? box.w / (pageW ?? box.w * 1.4) : 0;
  const body = splitNote(note);
  const empty = !note.text.trim() && !note.items.some((i) => i.text.trim()) && note.strokes.length === 0;
  // Strona notatki (kolor + wzór, 2026-11-22) — ta sama co w edytorze, pomniejszona ×k.
  const pg = note.page;
  const ink = pageInk(pg);
  return (
    <View style={[styles.box, pg?.bg ? { backgroundColor: pg.bg, borderRadius: 10 } : null]} onLayout={onLayout}>
      {k > 0 && (
        <>
          {!!pg?.pattern && (
            <PagePattern pattern={pg.pattern} width={box.w} height={box.h} step={LINE * k} top={(pg.pattern === 'lines' ? PAD_TOP + LINE : PAD_TOP) * k} color={ink.pattern ?? C.line} />
          )}
          {!empty && body.parts.map((p, i) => {
            const text = i === body.parts.length - 1 ? p.text.replace(/\s+$/, '') : p.text;
            const l = body.lists[i];
            return [
              text || l ? (
                <RawText key={`p${p.id}`} style={{ fontSize: FONT * k, lineHeight: LINE * k, minHeight: (LINE + 2 * PAD_TOP) * k, paddingHorizontal: PAD_X * k, paddingVertical: PAD_TOP * k, color: ink.text ?? C.txt, fontFamily: 'Inter_500Medium' }}>
                  {hasFormatting(p.runs)
                    ? segments(text, p.runs).map((g, j) => <RawText key={j} style={runTextStyle(ink.light && g.st.c ? { ...g.st, c: inkOn(g.st.c, true) } : g.st, k)}>{g.t}</RawText>)
                    : text}
                </RawText>
              ) : null,
              l ? (
                <View key={`l${l}`} style={{ marginVertical: G.my * k, paddingBottom: G.row * k }}>
                  {itemsIn(note.items, body.lists, l).map((it) => (
                    <Pressable key={it.id} disabled={!onToggle} onPress={() => onToggle?.(it.id)} hitSlop={2}
                      style={{ flexDirection: 'row', alignItems: 'center', minHeight: G.row * k, gap: G.gap * k, paddingHorizontal: G.pad * k }}
                      accessibilityRole="checkbox" accessibilityState={{ checked: it.done }} accessibilityLabel={`Odhacz ${it.text || 'pozycję'}`}>
                      <View style={[styles.tick, { width: G.box * k, height: G.box * k, borderColor: ink.muted ?? C.mut }, it.done && styles.tickOn]}>{it.done && <Check size={13 * k} strokeWidth={3} color={C.bg} />}</View>
                      <RawText style={{ flex: 1, fontSize: G.font * k, lineHeight: G.line * k, paddingVertical: 8 * k, fontFamily: 'Inter_600SemiBold', color: it.done ? ink.muted ?? C.mut : ink.text ?? C.txt, textDecorationLine: it.done ? 'line-through' : 'none' }}>{it.text}</RawText>
                    </Pressable>
                  ))}
                </View>
              ) : null,
            ];
          })}
          {note.strokes.length > 0 && (
            <View style={StyleSheet.absoluteFill} pointerEvents="none">
              <StrokesLayer strokes={note.strokes} width={box.w} height={Math.max(box.h, box.w * 3)} light={ink.light} />
            </View>
          )}
          {empty && <Text style={styles.muted}>Pusta notatka</Text>}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, overflow: 'hidden' },
  tick: { borderRadius: 4, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  tickOn: { backgroundColor: C.ok, borderColor: C.ok },
  muted: { fontSize: 12, fontFamily: 'Inter_700Bold', color: C.mut },
});
