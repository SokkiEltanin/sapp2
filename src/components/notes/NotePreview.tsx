import { useState } from 'react';
import { View, Text, StyleSheet, Pressable, type LayoutChangeEvent } from 'react-native';
import { Check } from 'lucide-react-native';
import type { Note } from '@/types/notes';
import { StrokesLayer } from './DrawingCanvas';
import { runTextStyle } from './richStyle';
import { segments, hasFormatting } from '@/utils/richText';
import { C, F } from '@/ui/theme';
import { pageInk } from '@/utils/notePage';

// Podgląd notatki (2026-11-14): kafel Dashboardu i karta w liście notatek.
// Lista — pozycje z kwadracikiem do odhaczenia (onToggle) bez otwierania notatki;
// rysunek — miniatura z tych samych kresek (bez obrazka); tekst — początek treści.
export default function NotePreview({ note, maxLines = 6, onToggle, compact, titleShown, roomy }: {
  note: Note; maxLines?: number; onToggle?: (itemId: string) => void; compact?: boolean;
  // Tytuł nad podglądem to pierwszy wiersz treści (notatka bez tytułu) — tu od drugiego, żeby nie był dwa razy.
  titleShown?: boolean;
  /** Lista notatek: wyższe wiersze i kwadraciki, żeby dało się trafić palcem (Dashboard zostaje gęsty). */
  roomy?: boolean;
}) {
  const [w, setW] = useState(0);
  // Kolor strony (2026-11-22): miniatura rysunku na tle strony, z tym samym tuszem co w edytorze.
  const ink = pageInk(note.page);
  // Rysunek — też w notatce tekstowej (tekst + rysunek w jednej, 2026-11-15): tekst na
  // górze, miniatura kresek pod nim.
  const drawing = note.strokes.length > 0 || note.kind === 'drawing' ? (() => {
    let maxY = 0;
    for (const st of note.strokes) for (let i = 1; i < st.p.length; i += 2) if (st.p[i] > maxY) maxY = st.p[i];
    const ratio = Math.max(0.2, maxY + 0.04);
    return (
      <View style={styles.drawBox} onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}>
        {w > 0 && note.strokes.length > 0 && (
          // Cały rysunek pomniejszony do wysokości podglądu (2026-11-22) — wcześniej ucinany od
          // góry, więc kreski niżej na stronie dawały pusty prostokąt.
          (() => {
            const h = Math.min(w * ratio, maxLines * 22);
            const dw = Math.min(w, h / ratio);
            return (
              <View style={{ width: w, height: h, overflow: 'hidden', borderRadius: 6, backgroundColor: note.page?.bg, alignItems: 'center' }}>
                <View style={{ width: dw, height: h }}>
                  <StrokesLayer strokes={note.strokes} width={dw} height={h} light={ink.light} />
                </View>
              </View>
            );
          })()
        )}
        {note.strokes.length === 0 && !note.text.trim() && <Text style={styles.muted}>Pusty rysunek</Text>}
      </View>
    );
  })() : null;
  if (note.kind !== 'list' && drawing && !note.text.trim()) return drawing;
  if (note.kind === 'list') {
    const visible = note.items.filter((i) => i.text.trim()).slice(0, maxLines);
    const more = note.items.filter((i) => i.text.trim()).length - visible.length;
    return (
      <View style={{ gap: compact ? 3 : 5 }}>
        {visible.map((it) => (
          <Pressable key={it.id} style={[styles.item, roomy && styles.itemRoomy]} onPress={onToggle ? () => onToggle(it.id) : undefined} hitSlop={4} disabled={!onToggle}>
            <View style={[styles.box, roomy && styles.boxRoomy, it.done && styles.boxOn]}>{it.done && <Check size={roomy ? 13 : 10} color={C.bg} />}</View>
            <Text style={[styles.itemText, it.done && styles.done]} numberOfLines={1}>{it.text}</Text>
          </Pressable>
        ))}
        {more > 0 && <Text style={styles.muted}>+{more} więcej</Text>}
        {visible.length === 0 && <Text style={styles.muted}>Pusta lista</Text>}
      </View>
    );
  }
  if (!note.text.trim()) return <Text style={styles.text}>Pusta notatka</Text>;
  const cut = titleShown && !note.title.trim() ? (() => {
    const start = note.text.length - note.text.trimStart().length;
    const nl = note.text.indexOf('\n', start);
    const end = nl < 0 ? note.text.length : nl;
    return end - start > 60 ? 0 : nl < 0 ? end : nl + 1;
  })() : 0;
  const body = note.text.slice(cut).trim();
  if (cut && !body) return drawing;
  // Formatowanie (2026-11-14) — te same odcinki co w edytorze, mniejsze rozmiary.
  const textEl = !hasFormatting(note.runs)
    ? <Text style={styles.text} numberOfLines={drawing ? Math.max(2, Math.ceil(maxLines / 2)) : maxLines}>{body}</Text>
    : (
      <Text style={styles.text} numberOfLines={drawing ? Math.max(2, Math.ceil(maxLines / 2)) : maxLines}>
        {(() => {
          let skip = cut;
          return segments(note.text, note.runs).map((g, i) => {
            const t = skip >= g.t.length ? '' : g.t.slice(skip);
            skip = Math.max(0, skip - g.t.length);
            return t ? <Text key={i} style={runTextStyle(g.st, 0.75)}>{t}</Text> : null;
          });
        })()}
      </Text>
    );
  if (!drawing) return textEl;
  return <View style={{ gap: 6 }}>{textEl}{drawing}</View>;
}

const styles = StyleSheet.create({
  text: { fontFamily: F.sb, fontSize: 13, lineHeight: 17, color: C.txt },
  muted: { fontFamily: F.b, fontSize: 12, color: C.mut },
  item: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  box: { width: 14, height: 14, borderRadius: 4, borderWidth: 1.5, borderColor: C.mut, alignItems: 'center', justifyContent: 'center' },
  itemRoomy: { minHeight: 32, gap: 10 },
  boxRoomy: { width: 20, height: 20, borderRadius: 6 },
  boxOn: { backgroundColor: C.ok, borderColor: C.ok },
  itemText: { flex: 1, fontFamily: F.sb, fontSize: 13, color: C.txt },
  done: { color: C.mut, textDecorationLine: 'line-through' },
  drawBox: { width: '100%' },
});
