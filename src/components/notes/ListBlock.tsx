import { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, Platform } from 'react-native';
import { Check, Plus, X } from 'lucide-react-native';
import type { NoteItem } from '@/types/notes';
import { colors } from '@/theme/colors';
import { themedStyles } from '@/theme';
import { haptic } from '@/utils/haptics';

// Lista wewnątrz notatki (2026-12-31). Wysokość NIE zależy od trybu (wiersz „Dodaj” i X są zawsze, tylko widać je inaczej) —
// inaczej przełączenie narzędzia przesuwałoby treść względem rysunku. Kafel Daily (NotePage) rysuje te same wymiary.
export const LIST_GEO = { row: 38, box: 20, gap: 10, pad: 16, my: 4, font: 15, line: 20 };

export default function ListBlock({ items, on, drawing, accent, ink, focusId, onFocus, onText, onToggle, onAdd, onRemove, onLeave }: {
  items: NoteItem[];
  on: boolean;        // tryb Lista na tej liście
  drawing: boolean;   // tryb Rysuj: bez „Dodaj” i X
  accent: string;
  ink?: { text: string; muted: string };
  focusId: string | null;
  onFocus: (itemId: string) => void;
  onText: (id: string, text: string) => void;
  onToggle: (it: NoteItem) => void;
  onAdd: (afterId: string | null) => void;
  onRemove: (it: NoteItem, focusPrev?: boolean) => void;
  onLeave: (it: NoteItem) => void; // Enter w pustej pozycji = koniec listy, piszesz dalej pod nią
}) {
  const s = makeS();
  const refs = useRef(new Map<string, TextInput | null>());
  useEffect(() => { if (focusId) refs.current.get(focusId)?.focus(); }, [focusId]);
  const muted = ink?.muted ?? colors.text.muted;
  return (
    <View style={s.wrap}>
      {on && <View style={[StyleSheet.absoluteFill, s.frame, { borderColor: `${accent}66`, backgroundColor: `${accent}14` }]} pointerEvents="none" />}
      {items.map((it) => (
        <View key={it.id} style={s.row}>
          <TouchableOpacity style={[s.box, { borderColor: muted }, it.done && { backgroundColor: colors.accent.green, borderColor: colors.accent.green }]}
            onPress={() => { haptic.toggle(!it.done); onToggle(it); }} hitSlop={9}
            accessibilityLabel={`Odhacz ${it.text || 'pozycję'}`} accessibilityRole="checkbox" accessibilityState={{ checked: it.done }}>
            {it.done && <Check size={13} strokeWidth={3} color={colors.bg.primary} />}
          </TouchableOpacity>
          <TextInput
            ref={(x) => { if (x) refs.current.set(it.id, x); else refs.current.delete(it.id); }}
            value={it.text}
            onFocus={() => onFocus(it.id)}
            onChangeText={(t) => onText(it.id, t)}
            onSubmitEditing={() => (it.text.trim() ? onAdd(it.id) : onLeave(it))}
            onKeyPress={(e) => { if (e.nativeEvent.key === 'Backspace' && !it.text) { (e as any).preventDefault?.(); onRemove(it, true); } }}
            multiline={Platform.OS !== 'web'} // web: multiline = Enter łamie wiersz i pole jest dwa razy za wysokie
            submitBehavior="submit"
            autoFocus={focusId === it.id}
            editable={!drawing}
            placeholder="Pozycja"
            placeholderTextColor={muted}
            cursorColor={accent}
            selectionColor={`${accent}66`}
            style={[s.input, ink && { color: ink.text }, it.done && { color: muted, textDecorationLine: 'line-through' }]}
            returnKeyType="next"
          />
          <TouchableOpacity onPress={() => { haptic.tap(); onRemove(it); }} hitSlop={10} disabled={!on} style={{ opacity: on ? 1 : 0 }}
            accessibilityElementsHidden={!on} importantForAccessibility={on ? 'auto' : 'no-hide-descendants'} accessibilityLabel={`Usuń pozycję ${it.text}`}>
            <X size={15} color={muted} />
          </TouchableOpacity>
        </View>
      ))}
      <TouchableOpacity style={[s.row, { opacity: drawing ? 0 : 1 }]} disabled={drawing} onPress={() => { haptic.tap(); onAdd(null); }} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel="Dodaj pozycję">
        <View style={s.plus}><Plus size={18} strokeWidth={2.4} color={on ? accent : muted} /></View>
        <Text style={[s.add, { color: on ? accent : muted }]}>Dodaj</Text>
      </TouchableOpacity>
    </View>
  );
}

const G = LIST_GEO;
const makeS = themedStyles((c) => StyleSheet.create({
  wrap: { marginVertical: G.my },
  frame: { left: 6, right: 6, borderRadius: 16, borderWidth: 1.5 },
  row: { minHeight: G.row, flexDirection: 'row', alignItems: 'center', gap: G.gap, paddingHorizontal: G.pad },
  box: { width: G.box, height: G.box, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  plus: { width: G.box, alignItems: 'center' },
  input: { flex: 1, minWidth: 0, fontSize: G.font, lineHeight: G.line, fontFamily: 'Inter_600SemiBold', color: c.text.primary, paddingVertical: 8 },
  add: { fontSize: 13, fontFamily: 'Inter_700Bold' },
}));
