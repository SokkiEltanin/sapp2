import { goBack } from '@/services/nav';
import { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, FlatList, ScrollView } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { StickyNote, Search, Pin, Plus, Type, ListChecks, PenTool, FolderPlus, Folder, Pencil } from 'lucide-react-native';
import EmptyState from '@/components/design/EmptyState';
import FolderSheet, { type FolderSheetMode } from '@/components/notes/FolderSheet';
import ScreenHeader from '@/components/design/ScreenHeader';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { useNotesStore } from '@/store/notesStore';
import type { NoteKind } from '@/types/notes';
import { noteTitle, sortNotes, searchNotes, inFolder, folderCounts, type FolderFilter } from '@/utils/notes';
import { DATE_LOCALE } from '@/i18n';
import { spot } from '@/services/spots';
import NotePreview from '@/components/notes/NotePreview';
import { haptic } from '@/utils/haptics';
import { openNewNote, openNote } from '@/services/notesNav';

// Notatki — lista (2026-11-14). Nowa: Tekst / Lista / Rysunek (rysik S-Pen).
// Przypięta (pinezka) = kafel na Dashboardzie. Lista odhaczana z podglądu.
const KINDS: { k: NoteKind; label: string; Icon: typeof Type }[] = [
  { k: 'text', label: 'Tekst', Icon: Type },
  { k: 'list', label: 'Lista', Icon: ListChecks },
  { k: 'drawing', label: 'Rysunek', Icon: PenTool },
];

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
              <Text style={[s.fLabel, on && s.fLabelOn]} numberOfLines={1}>{f.name}</Text>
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

      {(notes.length > 3 || !!q) && (
        <View style={s.searchRow}>
          <Search size={16} color={colors.text.muted} />
          <TextInput value={q} onChangeText={setQ} placeholder="Szukaj w notatkach…" placeholderTextColor={colors.text.muted} style={s.searchInput} />
        </View>
      )}

      <FlatList
        data={shown}
        keyExtractor={(n) => n.id}
        contentContainerStyle={s.list}
        ListEmptyComponent={notes.length
          ? <Text style={s.empty}>{q.trim() ? `Nic nie pasuje do „${q.trim()}”.` : 'Pusty katalog. Nowa notatka trafi tutaj.'}</Text>
          : <EmptyState compact icon={StickyNote} title="Brak notatek" text="Tekst, lista do odhaczania albo rysunek. Pinezka w notatce przypina ją na Dashboard."
              action={{ label: 'Nowa notatka', onPress: () => openNewNote('text', false, activeFolder?.id ?? null) }} />}
        renderItem={({ item: n, index }) => {
          const todo = n.kind === 'list' ? n.items.filter((i) => i.text.trim()) : [], done = todo.filter((i) => i.done).length;
          return (
          <TouchableOpacity ref={index ? undefined : spot('note-card') as any} style={s.card} onPress={() => { haptic.tap(); openNote(n.id); }} activeOpacity={0.8}>
            <View style={s.cardHead}>
              {filter === 'all' && n.folderId && folders.find((f) => f.id === n.folderId) && (
                <Folder size={12} color={folders.find((f) => f.id === n.folderId)!.color} />
              )}
              <Text style={s.cardTitle} numberOfLines={2}>{noteTitle(n)}</Text>
              {todo.length > 0 && <Text style={s.cardMeta}>{done}/{todo.length}</Text>}
              <Text style={s.cardMeta}>{new Date(n.updatedAt).toLocaleDateString(DATE_LOCALE, { day: 'numeric', month: 'short' })}</Text>
              {n.pinned && <Pin size={13} color={colors.accent.orange} />}
            </View>
            <NotePreview note={n} maxLines={4} compact roomy titleShown onToggle={(itemId) => { haptic.select(); toggleItem(n.id, itemId); }} />
          </TouchableOpacity>
          );
        }}
      />
      <View ref={spot('note-new')} collapsable={false} style={[s.newRow, { paddingBottom: insets.bottom + spacing[2] }]}>
        {KINDS.map(({ k, label, Icon }) => (
          <TouchableOpacity key={k} style={s.newBtn} onPress={() => { haptic.tap(); openNewNote(k, false, activeFolder?.id ?? null); }} activeOpacity={0.8}
            accessibilityRole="button" accessibilityLabel={`Nowa notatka: ${label}`}>
            <Plus size={14} color={colors.bg.primary} />
            <Text style={s.newLabel} numberOfLines={1}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <FolderSheet mode={sheet} onClose={() => setSheet(null)} />
    </SafeAreaView>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.bg.primary },
  newRow: { flexDirection: 'row', gap: spacing[2], paddingHorizontal: spacing[4], paddingTop: spacing[2] },
  newBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 50, borderRadius: radius.lg, backgroundColor: c.text.bright },
  newLabel: { flexShrink: 1, fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.bg.primary },
  folderScroll: { flexGrow: 0, flexShrink: 0, marginBottom: spacing[2] },
  folderRow: { paddingHorizontal: spacing[4], gap: 6, alignItems: 'center' },
  fChip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 14, borderRadius: radius.full, backgroundColor: c.bg.card, maxWidth: 200 },
  fChipOn: { backgroundColor: c.text.bright },
  fLabel: { flexShrink: 1, fontSize: 12, lineHeight: 15, fontFamily: 'Inter_700Bold', color: c.text.secondary, includeFontPadding: false },
  fLabelOn: { color: c.bg.primary },
  fCount: { fontSize: 12, lineHeight: 15, fontFamily: 'Inter_700Bold', color: c.text.muted, includeFontPadding: false },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], height: 46, marginHorizontal: spacing[4], marginBottom: spacing[2], paddingHorizontal: spacing[3], borderRadius: radius.lg, backgroundColor: c.bg.card },
  searchInput: { flex: 1, fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.primary, paddingVertical: 0 },
  list: { paddingHorizontal: spacing[4], paddingBottom: 40, gap: spacing[2] },
  empty: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.muted, lineHeight: 18, paddingVertical: spacing[4] },
  card: { backgroundColor: c.bg.card, borderRadius: radius.lg, padding: spacing[4], gap: spacing[2] },
  cardHead: { flexDirection: 'row', alignItems: 'baseline', gap: spacing[2] },
  cardTitle: { flex: 1, minWidth: 0, fontSize: 15, lineHeight: 19, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  cardMeta: { flexShrink: 0, fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
}));
