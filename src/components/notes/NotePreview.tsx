import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Check } from 'lucide-react-native';
import type { Note } from '@/types/notes';
import { C, F } from '@/ui/theme';
import { RawText } from '@/i18n/rn';

// Sama lista na kaflu Daily: gęste wiersze do odhaczania bez otwierania notatki. Notatkę z tekstem albo rysunkiem
// pokazuje NotePage, kartę na liście notatek NoteCard.
export default function NotePreview({ note, maxLines, onToggle }: { note: Note; maxLines: number; onToggle: (itemId: string) => void }) {
  const items = note.items.filter((i) => i.text.trim());
  return (
    <View style={{ gap: 3 }}>
      {items.slice(0, maxLines).map((it) => (
        <Pressable key={it.id} style={styles.item} onPress={() => onToggle(it.id)} hitSlop={4}>
          <View style={[styles.box, it.done && styles.boxOn]}>{it.done && <Check size={10} color={C.bg} />}</View>
          <RawText style={[styles.itemText, it.done && styles.done]} numberOfLines={1}>{it.text}</RawText>
        </Pressable>
      ))}
      {items.length > maxLines && <Text style={styles.muted}>+{items.length - maxLines} więcej</Text>}
      {items.length === 0 && <Text style={styles.muted}>Pusta lista</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  muted: { fontFamily: F.b, fontSize: 12, color: C.mut },
  item: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  box: { width: 14, height: 14, borderRadius: 4, borderWidth: 1.5, borderColor: C.mut, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: C.ok, borderColor: C.ok },
  itemText: { flex: 1, fontFamily: F.sb, fontSize: 13, color: C.txt },
  done: { color: C.mut, textDecorationLine: 'line-through' },
});
