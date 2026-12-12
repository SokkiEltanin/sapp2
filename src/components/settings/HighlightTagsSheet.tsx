import { useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { useCalendarStore } from '@/store/calendarStore';
import { useTagPrefsStore, allKnownTags, seedHighlightTags } from '@/store/tagPrefsStore';
import { Tag } from '@/ui/layout';
import { haptic } from '@/utils/haptics';

// Wyróżnione tagi (2026-12-11, pod sprzedaż — wcześniej na sztywno UR/PUR): wybrane tagi dostają niebieski chip
// na Dashboardzie (Teraz, Najbliższe eventy) i w szczegółach wydarzenia.
export default function HighlightTagsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const s = makeS();
  const tasks = useCalendarStore((st) => st.tasks);
  const events = useCalendarStore((st) => st.events);
  const gcal = useCalendarStore((st) => st.gcalEvents);
  const hl = useTagPrefsStore((st) => st.highlight);
  const known = useMemo(() => (visible ? allKnownTags(tasks, [...events, ...gcal]) : []), [visible, tasks, events, gcal]);
  useEffect(() => { if (visible) seedHighlightTags(known); }, [visible, known]);
  const list = [...new Set([...hl, ...known])];
  return (
    <AppBottomSheet visible={visible} onClose={onClose} header={
      <View>
        <Text style={s.title}>Wyróżnione tagi</Text>
        <Text style={s.sub}>Stuknij tag, żeby na Dashboardzie i w wydarzeniach miał kolorowy chip (np. studia albo praca). Tagi biorą się z zadań i z [TAG] w tytułach wydarzeń.</Text>
      </View>
    }>
      {list.length === 0 && <Text style={s.empty}>Brak tagów — dodaj tag w zadaniu albo zacznij tytuł wydarzenia od [TAG].</Text>}
      <View style={s.wrap}>
        {list.map((t) => (
          <TouchableOpacity key={t} style={[s.item, hl.includes(t) && s.itemOn]} onPress={() => { haptic.select(); useTagPrefsStore.getState().toggle(t); }} activeOpacity={0.75}>
            <Tag label={t} kind={hl.includes(t) ? 'ur' : 'default'} />
          </TouchableOpacity>
        ))}
      </View>
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  title: { fontSize: 17, fontFamily: 'Inter_900Black', color: c.text.primary },
  sub: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: 2, paddingBottom: spacing[2], lineHeight: 16 },
  empty: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.muted, paddingVertical: spacing[3] },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2], paddingVertical: spacing[2] },
  item: { padding: 6, borderRadius: radius.md, borderWidth: 1, borderColor: c.ui.line },
  itemOn: { borderColor: c.text.secondary },
}));
