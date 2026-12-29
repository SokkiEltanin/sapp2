import { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { colors } from '@/theme/colors';
import { ChevronDown, ChevronUp, Search } from 'lucide-react-native';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import RangeCalendar from '@/components/design/RangeCalendar';
import { useCalendarStore } from '@/store/calendarStore';
import { filterTasks, EMPTY_TASK_FILTER, taskFilterCount, type TaskFilter, type TaskDueFilter } from '@/utils/taskFilter';
import { toDisplayDate } from '@/utils/dateInput';
import { todayISO } from '@/utils/date';
import { plural } from '@/utils/plural';
import { haptic } from '@/utils/haptics';

// Filtry listy zadań (2026-12-06, user: "Wszystkie / Teraz / Bez terminu wywalamy, zamiast tego
// przycisk filtry jak w finansach — po tagu, dacie itd."). Działa na żywo na liście Zadań
// (tylko do zrobienia); szukanie z ukończonymi zostaje w TaskSearchSheet.
const DUE: [TaskDueFilter, string][] = [['any', 'Każdy'], ['now', 'Dziś i zaległe'], ['overdue', 'Zaległe'], ['today', 'Dziś'], ['week', '7 dni'], ['none', 'Bez terminu']];

export default function TaskFilterSheet({ visible, onClose, value, onChange, knownTags, onSearch }: {
  visible: boolean; onClose: () => void; onSearch?: () => void; value: TaskFilter; onChange: (f: TaskFilter) => void; knownTags: string[];
}) {
  const s = makeS();
  const [cal, setCal] = useState(!!value.from || !!value.to); // kalendarz zwinięty, dopóki nie ma zakresu
  const tasks = useCalendarStore((st) => st.tasks);
  const pending = useMemo(() => tasks.filter((t) => t.status === 'pending'), [tasks]);
  // Kolory, których user faktycznie użył w zadaniach (krawędź / tekst).
  const usedColors = useMemo(() => [...new Set(pending.flatMap((t) => [t.edgeColor, t.textColor]).filter((c): c is string => !!c).map((c) => c.toUpperCase()))], [pending]);
  const count = useMemo(() => (visible ? filterTasks(pending, value, todayISO()).length : 0), [visible, pending, value]);
  const set = (p: Partial<TaskFilter>) => { haptic.select(); onChange({ ...value, ...p }); };
  const chip = (on: boolean, label: string, onPress: () => void, key: string, dot?: string) => (
    <TouchableOpacity key={key} style={[s.chip, on && s.chipOn]} onPress={onPress} activeOpacity={0.75}>
      {dot ? <View style={[s.dot, { backgroundColor: dot }]} /> : null}
      <Text style={[s.chipLabel, on && s.chipLabelOn]}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <AppBottomSheet visible={visible} onClose={onClose} maxHeightRatio={0.92} footer={
      <TouchableOpacity style={s.done} onPress={() => { haptic.tap(); onClose(); }} activeOpacity={0.85}>
        <Text style={s.doneTxt}>Pokaż {count} {plural(count, 'zadanie', 'zadania', 'zadań')}</Text>
      </TouchableOpacity>
    } header={
      <View style={s.head}>
        <Text style={s.title}>Filtry zadań</Text>
        <Text style={s.count}>{count} {plural(count, 'zadanie', 'zadania', 'zadań')}</Text>
        {taskFilterCount(value) > 0 && (
          <TouchableOpacity onPress={() => { haptic.tap(); onChange(EMPTY_TASK_FILTER); }} hitSlop={8}><Text style={s.reset}>wyczyść</Text></TouchableOpacity>
        )}
      </View>
    }>
      {/* Szukanie (2026-12-11): przeniesione tu z paska Zadań — otwiera TaskSearchSheet (też ukończone). */}
      {onSearch && (
        <TouchableOpacity style={s.search} onPress={() => { haptic.tap(); onSearch(); }} activeOpacity={0.75} accessibilityLabel="Szukaj zadań">
          <Search size={16} color={colors.text.muted} />
          <Text style={s.searchTxt}>Szukaj zadań, też ukończonych…</Text>
        </TouchableOpacity>
      )}
      <Text style={s.label}>Termin</Text>
      <View style={s.chips}>{DUE.map(([k, l]) => chip(value.due === k, l, () => set({ due: k }), k))}</View>

      {knownTags.length > 0 && (
        <>
          <Text style={s.label}>Tag</Text>
          <View style={s.chips}>{knownTags.map((t) => chip(value.tag === t, `#${t}`, () => set({ tag: value.tag === t ? null : t }), t))}</View>
        </>
      )}

      {usedColors.length > 0 && (
        <>
          <Text style={s.label}>Kolor</Text>
          <View style={s.chips}>{usedColors.map((c) => chip(value.color?.toUpperCase() === c, '', () => set({ color: value.color?.toUpperCase() === c ? null : c }), c, c))}</View>
        </>
      )}

      <View style={s.rangeRow}>
        <TouchableOpacity style={s.rangeBtn} onPress={() => { haptic.tap(); setCal((x) => !x); }} activeOpacity={0.7} accessibilityRole="button" accessibilityState={{ expanded: cal }}>
          <Text style={s.rangeTitle}>Data terminu</Text>
          <Text style={s.rangeTxt} numberOfLines={1}>{value.from ? (value.to && value.to !== value.from ? `${toDisplayDate(value.from)} – ${toDisplayDate(value.to)}` : toDisplayDate(value.from)) : 'dowolna'}</Text>
          {cal ? <ChevronUp size={16} color={colors.text.muted} /> : <ChevronDown size={16} color={colors.text.muted} />}
        </TouchableOpacity>
        {(value.from || value.to) && (
          <TouchableOpacity onPress={() => set({ from: undefined, to: undefined })} hitSlop={12}><Text style={s.reset}>wyczyść</Text></TouchableOpacity>
        )}
      </View>
      {cal && (
        <View style={s.cal}>
          <RangeCalendar key={value.to ?? ''} from={value.from} to={value.to} onChange={(from, to) => set({ from, to })} />
        </View>
      )}
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], height: 44, borderRadius: radius.md, paddingHorizontal: spacing[3], backgroundColor: c.ui.in, marginBottom: spacing[2] },
  searchTxt: { flex: 1, fontSize: 14, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: spacing[2], paddingBottom: spacing[2] },
  title: { flex: 1, fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.bright },
  count: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted },
  reset: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary },
  label: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, letterSpacing: 0.5, textTransform: 'uppercase', marginTop: spacing[2], marginBottom: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: spacing[3], paddingVertical: 6, borderRadius: radius.full, backgroundColor: c.ui.in },
  chipOn: { backgroundColor: c.text.bright },
  chipLabel: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  chipLabelOn: { color: c.bg.primary },
  dot: { width: 14, height: 14, borderRadius: 7 },
  rangeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], marginTop: spacing[3] },
  rangeBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing[2], minHeight: 48, paddingHorizontal: spacing[3], borderRadius: radius.md, backgroundColor: c.ui.in },
  rangeTitle: { flex: 1, fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  rangeTxt: { flexShrink: 1, fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.secondary },
  cal: { backgroundColor: c.ui.in, borderRadius: radius.lg, padding: spacing[2], marginTop: spacing[2] },
  done: { height: 48, borderRadius: radius.md, backgroundColor: c.text.bright, alignItems: 'center', justifyContent: 'center' },
  doneTxt: { fontSize: 14, fontFamily: 'Inter_900Black', color: c.bg.primary },
}));
