import { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Bell, ChevronRight, Landmark, Undo2 } from 'lucide-react-native';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import EmptyState from '@/components/design/EmptyState';
import { spacing, radius, themedStyles } from '@/theme';
import { colors } from '@/theme/colors';
import { freshEntries, useHistoryOpen, useHistoryStore, type HistoryEntry } from '@/store/historyStore';
import { pruneHistory, undoFromHistory } from '@/services/history';
import { openNotification } from '@/services/notifRoute';
import { useShallow } from 'zustand/react/shallow';
import { useBankQueue } from '@/store/bankQueueStore';
import { useExpensesStore } from '@/store/expensesStore';
import { bankEntry } from '@/utils/bankEntry';
import { agoLabel } from '@/utils/syncInfo';
import { haptic } from '@/utils/haptics';

const DONE: Record<NonNullable<HistoryEntry['done']>, string> = {
  all: 'Cofnięte',
  part: 'Cofnięte częściowo: reszta zmieniła się później',
  none: 'Nie ma już czego cofać',
};

/** Dzwoneczek: powiadomienia appki (stuknięcie otwiera) i zmiany z „Cofnij” z ostatnich 24 h. Dane: services/history.ts. */
export default function HistorySheet() {
  const s = makeS();
  const open = useHistoryOpen((x) => x.open);
  const entries = useHistoryStore((x) => x.entries);
  const queue = useBankQueue(useShallow((x) => ({ pending: x.pending, history: x.history })));
  const [seen, setSeen] = useState(0); // co było nowe w chwili otwarcia, zostaje z kropką do zamknięcia
  useEffect(() => {
    if (!open) return;
    setSeen(useHistoryStore.getState().seenAt);
    pruneHistory();
    useHistoryStore.setState({ seenAt: Date.now() });
  }, [open]);
  const close = () => useHistoryOpen.setState({ open: false });
  const now = Date.now();
  const list = open ? freshEntries(entries, now) : entries;
  const go = (e: HistoryEntry) => { haptic.tap(); close(); setTimeout(() => openNotification(e.data), 280); };
  const back = (e: HistoryEntry) => { haptic.tap(); undoFromHistory(e.id).then((r) => { if (r === 'none') haptic.warn(); else if (r) haptic.success(); }).catch(() => { haptic.warn(); }); };

  return (
    <AppBottomSheet visible={open} onClose={close} maxHeightRatio={0.85} header={<Text style={s.title}>Ostatnie 24 godziny</Text>}>
      {list.length === 0 ? (
        <EmptyState compact icon={Bell} title="Na razie pusto" text="Tu trafiają powiadomienia i rzeczy, które usuniesz albo zmienisz. Zmiany można cofnąć przez dobę." />
      ) : (
        <View style={s.card}>
          {list.map((e, i) => {
            const bank = e.data?.route === 'bank';
            const body = e.done ? DONE[e.done] : bank ? bankEntry(e.data?.bankId, queue, (id) => useExpensesStore.getState().expenses.some((x) => x.id === id)).status : e.body;
            const Icon = bank || e.data?.route === 'bank-missed' ? Landmark : e.kind === 'notif' ? Bell : Undo2;
            const inner = (
              <>
                <Icon size={16} color={colors.text.muted} />
                <View style={s.mid}>
                  <Text style={[s.name, e.done && s.off]} numberOfLines={2}>{e.title}</Text>
                  {!!body && <Text style={s.body} numberOfLines={3}>{body}</Text>}
                  <Text style={s.when}>{agoLabel(e.at, now)}</Text>
                </View>
                {e.kind === 'notif' && e.at > seen ? <View style={s.dot} /> : null}
              </>
            );
            if (e.kind !== 'undo') {
              return (
                <TouchableOpacity key={e.id} style={[s.row, i > 0 && s.line]} onPress={() => go(e)} activeOpacity={0.7} accessibilityRole="button">
                  {inner}
                  <ChevronRight size={16} color={colors.text.muted} />
                </TouchableOpacity>
              );
            }
            return (
              <View key={e.id} style={[s.row, i > 0 && s.line]}>
                {inner}
                {!e.done && (
                  <TouchableOpacity style={s.btn} onPress={() => back(e)} hitSlop={6} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={`Cofnij: ${e.title}`}>
                    <Text style={s.btnTxt}>Cofnij</Text>
                  </TouchableOpacity>
                )}
              </View>
            );
          })}
        </View>
      )}
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.primary, marginBottom: spacing[2] },
  card: { backgroundColor: c.ui.in, borderRadius: radius.lg, paddingHorizontal: spacing[3] },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], paddingVertical: spacing[3], minHeight: 56 },
  line: { borderTopWidth: 1, borderTopColor: c.ui.in2 },
  mid: { flex: 1, gap: 2 },
  name: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  off: { color: c.text.muted },
  body: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.secondary },
  when: { fontSize: 11, fontFamily: 'Inter_500Medium', color: c.text.muted },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: c.text.primary },
  btn: { backgroundColor: c.ui.in2, borderRadius: radius.md, paddingHorizontal: spacing[3], minHeight: 36, justifyContent: 'center' },
  btnTxt: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
}));
