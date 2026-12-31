import { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Pressable, type LayoutChangeEvent } from 'react-native';
import { Check, Folder, ListChecks, PenLine, Pin, Type } from 'lucide-react-native';
import type { Note, NoteItem } from '@/types/notes';
import { StrokesLayer } from './DrawingCanvas';
import { runTextStyle } from './richStyle';
import { hasFormatting, segments, sliceRuns } from '@/utils/richText';
import { cardTitle, drawingCrop, noteHas, noteRows } from '@/utils/noteBlocks';
import { inkOn, pageInk } from '@/utils/notePage';
import { DATE_LOCALE, isEn } from '@/i18n';
import { RawText } from '@/i18n/rn';
import { colors } from '@/theme/colors';
import { radius, themedStyles } from '@/theme';

// Karta na liście notatek (2026-12-31, user: „tytuły zanikają, ciężko wiedzieć, która jest która”): duży tytuł, karta
// w kolorze strony notatki, rysunek wypełnia ją do krawędzi, a na dole kolorowe znaczki mówią, co jest w środku
// (te same kolory co tryby w app/note.tsx). Pozycje listy odhacza się bez otwierania.
export default function NoteCard({ note, wide, folderColor, onPress, onToggle }: {
  note: Note; wide?: boolean; folderColor?: string; onPress: () => void; onToggle: (itemId: string) => void;
}) {
  const s = makeS();
  const [w, setW] = useState(0);
  const has = noteHas(note), ink = pageInk(note.page);
  const txt = ink.text ?? colors.text.primary, muted = ink.muted ?? colors.text.muted;
  const { title, cut } = cardTitle(note);
  const todo = note.items.filter((i) => i.text.trim()), done = todo.filter((i) => i.done).length;
  const crop = has.draw ? drawingCrop(note.strokes) : null;
  const rows = noteRows(cut ? { ...note, text: note.text.slice(cut), runs: note.runs && sliceRuns(note.runs, cut, note.text.length), lists: note.lists?.map((l) => ({ ...l, at: Math.max(0, l.at - cut) })) } : note);
  const maxItems = wide ? 8 : has.text || has.draw ? 4 : 6;
  const item = (it: NoteItem) => (
    <Pressable key={it.id} style={[s.item, wide && s.half]} onPress={() => onToggle(it.id)} hitSlop={3} accessibilityRole="checkbox" accessibilityState={{ checked: it.done }} accessibilityLabel={`Odhacz ${it.text}`}>
      <View style={[s.box, { borderColor: muted }, it.done && s.boxOn]}>{it.done && <Check size={12} strokeWidth={3} color={colors.bg.primary} />}</View>
      <RawText style={[s.itemTxt, { color: it.done ? muted : txt }, it.done && s.strike]} numberOfLines={1}>{it.text}</RawText>
    </Pressable>
  );
  let left = maxItems, texts = 0;
  const shown = rows.filter((r) => ('item' in r ? left-- > 0 : texts++ < 2));
  // Pozycje obok siebie zbierane w grupy (szeroka karta układa je w dwie kolumny).
  const groups: (NoteItem[] | { t: string; runs: any })[] = [];
  for (const r of shown) {
    const last = groups[groups.length - 1];
    if (!('item' in r)) groups.push(r); else if (Array.isArray(last)) last.push(r.item); else groups.push([r.item]);
  }
  const dh = crop && w > 0 ? Math.min((w * crop.h) / crop.w, w * (wide ? 0.55 : 1.15)) : 0;
  const scale = crop && w > 0 ? Math.min(w / crop.w, dh / crop.h) : 0;
  const date = new Date(note.updatedAt).toLocaleDateString(DATE_LOCALE, { day: 'numeric', month: 'short' });
  const empty = !has.text && !has.list && !has.draw;
  return (
    <TouchableOpacity style={[s.card, note.page?.bg ? { backgroundColor: note.page.bg } : null, note.page?.bg === '#000000' && s.edge]} onPress={onPress} activeOpacity={0.85}
      onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)} accessibilityRole="button" accessibilityLabel={`${title || (has.list ? 'Lista' : has.draw ? 'Rysunek' : 'Notatka')}, ${date}`}>
      <View style={s.inner}>
        {(!!title || empty) && (
          <View style={s.head}>
            {title ? <RawText style={[s.title, { color: ink.text ?? colors.text.bright }]} numberOfLines={3}>{title}</RawText> : <Text style={[s.title, { color: muted }]}>Pusta notatka</Text>}
            {note.pinned && <Pin size={16} color={colors.accent.orange} fill={colors.accent.orange} />}
          </View>
        )}
        {groups.map((g, i) => (Array.isArray(g)
          ? <View key={i} style={wide ? s.cols : null}>{g.map(item)}</View>
          : (
            <RawText key={i} style={[s.text, { color: txt }]} numberOfLines={has.list || has.draw ? 3 : wide ? 5 : 7}>
              {hasFormatting(g.runs)
                ? segments(g.t.trimEnd(), g.runs).map((x, k) => <RawText key={k} style={runTextStyle(ink.light && x.st.c ? { ...x.st, c: inkOn(x.st.c, true) } : x.st, 0.8)}>{x.t}</RawText>)
                : g.t.trim()}
            </RawText>
          )))}
        {todo.length > maxItems && <Text style={[s.meta, { color: muted }]}>+{todo.length - maxItems} więcej</Text>}
      </View>
      {crop && scale > 0 && (
        <View style={{ height: dh, overflow: 'hidden' }} pointerEvents="none">
          <View style={{ position: 'absolute', left: (w - crop.w * scale) / 2 - crop.x * scale, top: (dh - crop.h * scale) / 2 - crop.y * scale, width: scale, height: (crop.y + crop.h) * scale + 20 }}>
            <StrokesLayer strokes={note.strokes} width={scale} height={(crop.y + crop.h) * scale + 20} light={ink.light} />
          </View>
        </View>
      )}
      <View style={s.foot}>
        {has.text && <Type size={14} strokeWidth={2.6} color={ink.text ? (ink.light ? '#2257CC' : '#6C9EFF') : colors.accent.blue} />}
        {has.list && <ListChecks size={15} strokeWidth={2.6} color={ink.text ? (ink.light ? '#14713A' : '#22C55E') : colors.accent.green} />}
        {has.draw && <PenLine size={14} strokeWidth={2.6} color={ink.text ?? colors.text.bright} />}
        {wide && todo.length > 0 ? <View style={s.track}><View style={[s.fill, { width: `${(done / todo.length) * 100}%` }]} /></View> : <View style={{ flex: 1 }} />}
        {folderColor && <Folder size={12} color={folderColor} />}
        <Text style={[s.meta, { color: muted }]} numberOfLines={1}>{todo.length > 0 ? `${done} ${isEn ? 'of' : 'z'} ${todo.length}` : date}</Text>
        {!title && !empty && note.pinned && <Pin size={13} color={colors.accent.orange} fill={colors.accent.orange} />}
      </View>
    </TouchableOpacity>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  card: { borderRadius: radius.lg, backgroundColor: c.bg.card, overflow: 'hidden' },
  edge: { borderWidth: 1, borderColor: c.ui.in2 }, // czarna strona na czarnym tle
  inner: { paddingHorizontal: 14, paddingTop: 13, gap: 7 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  title: { flex: 1, minWidth: 0, fontSize: 18, lineHeight: 22, fontFamily: 'Inter_900Black' },
  text: { fontSize: 13, lineHeight: 18, fontFamily: 'Inter_600SemiBold' },
  cols: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 },
  half: { width: '46%', flexGrow: 1 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 32 },
  itemTxt: { flex: 1, minWidth: 0, fontSize: 13, fontFamily: 'Inter_600SemiBold' },
  strike: { textDecorationLine: 'line-through' },
  box: { width: 19, height: 19, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: c.accent.green, borderColor: c.accent.green },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 20, marginHorizontal: 14, marginTop: 8, marginBottom: 12 },
  meta: { flexShrink: 0, fontSize: 12, fontFamily: 'Inter_700Bold' },
  track: { flex: 1, height: 6, borderRadius: 3, backgroundColor: c.ui.in2, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: c.accent.green },
}));
