import { goBack } from '@/services/nav';
import { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, ScrollView } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StickyNote, Search, Plus, FolderPlus, Folder, Pencil, X } from 'lucide-react-native';
import EmptyState from '@/components/design/EmptyState';
import FolderSheet, { type FolderSheetMode } from '@/components/notes/FolderSheet';
import ScreenHeader from '@/components/design/ScreenHeader';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { useNotesStore } from '@/store/notesStore';
import type { Note } from '@/types/notes';
import { sortNotes, searchNotes, inFolder, folderCounts, type FolderFilter } from '@/utils/notes';
import { spot } from '@/services/spots';
import { RawText } from '@/i18n/rn';
import NoteCard from '@/components/notes/NoteCard';
import { twoColumns } from '@/utils/noteBlocks';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';
import { haptic } from '@/utils/haptics';
import { openNewNote, openNote } from '@/services/notesNav';

// Notatki — karty w dwóch kolumnach (2026-12-31, wcześniej lista): przypięta na całą szerokość u góry, szukanie i „+” na dole
// pod kciukiem. „+” otwiera jedną notatkę na wszystko (app/note.tsx). Kart rysuje się tyle, ile przewinięto — miniatury rysunków kosztują.
const PAGE = 24;

export default function NotesScreen() {
  const s = makeS();
  const insets = useSafeAreaInsets();
  const notes = useNotesStore((st) => st.notes);
  const toggleItem = useNotesStore((st) => st.toggleItem);
  const folders = useNotesStore((st) => st.folders);
  const [q, setQ] = useState('');
  // Katalogi (2026-11-14): filtr listy; nowa notatka trafia do wybranego katalogu.
  const [folder, setFolder] = useState<FolderFilter>('all');
  const [sheet, setSheet] = useState<FolderSheetMode | null>(null);
  const activeFolder = folders.find((f) => f.id === folder) ?? null;
  const filter: FolderFilter = folder !== 'all' && folder !== 'none' && !activeFolder ? 'all' : folder;
  const counts = useMemo(() => folderCounts(notes, folders), [notes, folders]);
  // Szukanie przeszukuje wszystkie katalogi.
  const shown = useMemo(() => searchNotes(sortNotes(q.trim() ? notes : inFolder(notes, folders, filter)), q), [notes, folders, filter, q]);

  const [limit, setLimit] = useState(PAGE);
  const kb = useKeyboardHeight();
  const top = shown[0]?.pinned ? shown[0] : null;
  const [left, right] = useMemo(() => twoColumns((top ? shown.slice(1) : shown).slice(0, limit)), [shown, top, limit]);
  const card = (n: Note, wide?: boolean) => (
    <NoteCard key={n.id} note={n} wide={wide} folderColor={filter === 'all' ? folders.find((f) => f.id === n.folderId)?.color : undefined}
      onPress={() => { haptic.tap(); openNote(n.id); }} onToggle={(itemId) => { haptic.select(); toggleItem(n.id, itemId); }} />
  );

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <ScreenHeader title="Notatki" onBack={goBack} />

      <View ref={spot('note-dirs')} collapsable={false}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.folderScroll} contentContainerStyle={s.folderRow} keyboardShouldPersistTaps="handled">
        {([['all', 'Wszystkie'], ...(folders.length ? [['none', 'Bez katalogu']] : [])] as [FolderFilter, string][]).map(([k, label]) => (
          <TouchableOpacity key={k} style={[s.fChip, filter === k && s.fChipOn]} onPress={() => { haptic.tap(); setFolder(k); }}>
            <Text style={[s.fLabel, filter === k && s.fLabelOn]}>{label}</Text>
            <Text style={[s.fCount, filter === k && s.fLabelOn]}>{counts[k] ?? 0}</Text>
          </TouchableOpacity>
        ))}
        {folders.map((f) => {
          const on = filter === f.id;
          return (
            <TouchableOpacity key={f.id} style={[s.fChip, on && s.fChipOn]}
              onPress={() => { haptic.tap(); if (on) setSheet({ kind: 'edit', folder: f, onDeleted: () => setFolder('all') }); else setFolder(f.id); }}
              onLongPress={() => { haptic.longPress(); setSheet({ kind: 'edit', folder: f, onDeleted: () => setFolder('all') }); }}
              accessibilityLabel={`Katalog ${f.name}`}>
              <Folder size={13} color={f.color} />
              <RawText style={[s.fLabel, on && s.fLabelOn]} numberOfLines={1}>{f.name}</RawText>
              <Text style={[s.fCount, on && s.fLabelOn]}>{counts[f.id] ?? 0}</Text>
              {on && <Pencil size={11} color={colors.bg.primary} />}
            </TouchableOpacity>
          );
        })}
        <TouchableOpacity style={s.fChip} onPress={() => { haptic.tap(); setSheet({ kind: 'new', onCreated: (f) => setFolder(f.id) }); }} accessibilityLabel="Nowy katalog">
          <FolderPlus size={14} color={colors.text.secondary} />
          {folders.length === 0 && <Text style={s.fLabel}>Katalog</Text>}
        </TouchableOpacity>
      </ScrollView>
      </View>

      <ScrollView contentContainerStyle={s.list} keyboardShouldPersistTaps="handled" scrollEventThrottle={64}
        onScroll={(e) => { const { contentOffset: o, layoutMeasurement: m, contentSize: c } = e.nativeEvent; if (limit < shown.length && o.y + m.height > c.height - 800) setLimit((x) => x + PAGE); }}>
        {!shown.length && (notes.length
          ? <Text style={s.empty}>{q.trim() ? `Nic nie pasuje do „${q.trim()}”.` : 'Pusty katalog. Nowa notatka trafi tutaj.'}</Text>
          : <EmptyState compact icon={StickyNote} title="Brak notatek" text="Tekst, listy i rysunek w jednej notatce. Pinezka przypina ją w Daily." />)}
        <View ref={spot('note-card')} collapsable={false}>{top && card(top, true)}</View>
        <View style={s.cols}>
          <View style={s.col}>{left.map((n) => card(n))}</View>
          <View style={s.col}>{right.map((n) => card(n))}</View>
        </View>
      </ScrollView>
      <View style={[s.dock, { paddingBottom: (kb || insets.bottom) + spacing[2] }]}>
        <View style={s.search}>
          <Search size={16} color={colors.text.muted} />
          <TextInput value={q} onChangeText={setQ} placeholder="Szukaj w notatkach…" placeholderTextColor={colors.text.muted} style={s.searchInput} />
          {!!q && <TouchableOpacity onPress={() => setQ('')} hitSlop={12} accessibilityLabel="Wyczyść szukanie"><X size={16} color={colors.text.muted} /></TouchableOpacity>}
        </View>
        <TouchableOpacity ref={spot('note-new') as any} style={s.plus} onPress={() => { haptic.tap(); openNewNote(false, activeFolder?.id ?? null); }} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel="Nowa notatka">
          <Plus size={24} strokeWidth={2.6} color={colors.bg.primary} />
        </TouchableOpacity>
      </View>
      <FolderSheet mode={sheet} onClose={() => setSheet(null)} />
    </SafeAreaView>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.bg.primary },
  dock: { flexDirection: 'row', gap: spacing[2], paddingHorizontal: spacing[4], paddingTop: spacing[2] },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing[2], height: 52, paddingHorizontal: spacing[4], borderRadius: 26, backgroundColor: c.bg.card },
  plus: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: c.text.bright },
  folderScroll: { flexGrow: 0, flexShrink: 0, marginBottom: spacing[2] },
  folderRow: { paddingHorizontal: spacing[4], gap: 6, alignItems: 'center' },
  fChip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 14, borderRadius: radius.full, backgroundColor: c.bg.card, maxWidth: 200 },
  fChipOn: { backgroundColor: c.text.bright },
  fLabel: { flexShrink: 1, fontSize: 12, lineHeight: 15, fontFamily: 'Inter_700Bold', color: c.text.secondary, includeFontPadding: false },
  fLabelOn: { color: c.bg.primary },
  fCount: { fontSize: 12, lineHeight: 15, fontFamily: 'Inter_700Bold', color: c.text.muted, includeFontPadding: false },
  searchInput: { flex: 1, fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.primary, paddingVertical: 0 },
  list: { paddingHorizontal: spacing[4], paddingBottom: 24, gap: spacing[2] },
  cols: { flexDirection: 'row', gap: spacing[2] },
  col: { flex: 1, minWidth: 0, gap: spacing[2] },
  empty: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.muted, lineHeight: 18, paddingVertical: spacing[4] },
}));

export { ErrorBoundary } from '@/components/ScreenError';
