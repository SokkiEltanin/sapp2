import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { X, Plus, Repeat } from 'lucide-react-native';
import { openEventEditor, openNewEvent, isReadOnlyEvent } from '@/services/eventEditor';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import type { CalendarEvent, Task } from '@/types/calendar';
import { haptic } from '@/utils/haptics';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { repeatLabel } from '@/utils/taskRepeat';
import { deadlineHasTime } from '@/utils/taskDeadline';
import EventCard from './EventCard';
import TaskRow from './TaskRow';

// Szczegóły dnia — na żądanie (2026-10-30, user podesłał Samsung Calendar jako
// referencję: "dopiero po kliknięciu w dzień niech się otwiera jak tam"). Wcześniej
// kafelki wydarzeń wybranego dnia siedziały NA STAŁE pod kalendarzem w tasks.tsx —
// user to odrzucił ("za dużo miejsca... zadania pod spodem tylko bo one są ważne").
// Otwierany tylko tapnięciem dnia w WeekMonthCalendar. Kafelki = ten sam
// `EventCard` co poprzednio (sama lokalizacja się zmieniła, nie wygląd).
//
// Przebudowany na `AppBottomSheet` (2026-11-02, kontynuacja migracji popupów z
// Faza 3.6/MoodModal — user: "dawaj" po "miało być 1do1... wszystko ten sam styl").
// Prosty przypadek: `header` = tytuł dnia + X, `children` = scrollowalna lista
// `EventCard`ów, bez `footer` (nic tu nie da się "zapisać").
const DAY_FULL = ['Niedziela', 'Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota'];
const MONTH_SHORT = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];

export default function DayDetailModal({
  visible,
  dateYMD,
  events,
  tasks,
  repeats,
  tagColors,
  onTask,
  onTaskDone,
  onTaskDelete,
  onAddTask,
  onClose,
}: {
  visible: boolean;
  dateYMD: string;
  events: CalendarEvent[];
  // Zadania z terminem tego dnia (2026-12-26) — bez nich dzień z samymi zadaniami mówił „Brak wydarzeń”.
  tasks: Task[];
  /** Przyszłe powtórzenia zadań wypadające tego dnia (2026-12-28): podgląd, odhacza się bieżące. */
  repeats: Task[];
  tagColors?: Map<string, string>;
  onTask: (t: Task) => void;
  onTaskDone: (id: string) => void;
  onTaskDelete: (t: Task) => void;
  onAddTask: (day: string) => void;
  onClose: () => void;
}) {
  const s = makeS();
  const d = new Date(`${dateYMD}T00:00:00`);

  const header = (
    <View style={s.header}>
      <Text style={s.headerTitle}>{DAY_FULL[d.getDay()]}, {d.getDate()} {MONTH_SHORT[d.getMonth()]}</Text>
      <TouchableOpacity onPress={() => { haptic.tap(); onClose(); }} hitSlop={8} accessibilityLabel="Zamknij">
        <X size={18} color={colors.text.muted} />
      </TouchableOpacity>
    </View>
  );

  return (
    <AppBottomSheet visible={visible} onClose={onClose} header={header}>
      {events.length === 0 && tasks.length === 0 && repeats.length === 0 ? (
        <Text style={s.empty}>Nic zaplanowanego na ten dzień.</Text>
      ) : (
        // Stuknięcie = formularz wydarzenia (edycja, też Google — 2026-11-15).
        events.map((ev) => <EventCard key={ev.id} event={ev} day={dateYMD} onPress={isReadOnlyEvent(ev) ? undefined : () => { haptic.tap(); onClose(); setTimeout(() => openEventEditor(ev), 250); }} />)
      )}
      {tasks.length > 0 && (
        <>
          <Text style={s.section}>Zadania</Text>
          <View style={{ gap: spacing[2] }}>
            {tasks.map((t) => (
              <View key={t.id} style={s.taskRow}><TaskRow task={t} tagColors={tagColors} onEdit={onTask} onToggleDone={onTaskDone} onRequestDelete={onTaskDelete} /></View>
            ))}
          </View>
        </>
      )}
      {repeats.length > 0 && (
        <>
          <Text style={s.section}>Powtórzenia</Text>
          <View style={s.repeats}>
            {repeats.map((t) => (
              <TouchableOpacity key={t.id} style={s.repeatRow} onPress={() => { haptic.tap(); onTask(t); }} activeOpacity={0.7}>
                <Repeat size={14} color={colors.text.muted} />
                <Text style={s.repeatTitle} numberOfLines={1}>{t.title}</Text>
                <Text style={s.repeatWhen} numberOfLines={1}>{`${repeatLabel(t.repeat!, t.deadline)}${deadlineHasTime(t.deadline!) ? ` · ${t.deadline!.slice(11, 16)}` : ''}`}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      )}
      <View style={s.addRow}>
        <TouchableOpacity style={s.addBtn} onPress={() => { haptic.tap(); onClose(); setTimeout(() => openNewEvent(dateYMD), 250); }} activeOpacity={0.8} accessibilityLabel="Dodaj wydarzenie">
          <Plus size={15} color={colors.text.primary} />
          <Text style={s.addLabel} numberOfLines={1}>Wydarzenie</Text>
        </TouchableOpacity>
        <TouchableOpacity style={s.addBtn} onPress={() => { haptic.tap(); onAddTask(dateYMD); }} activeOpacity={0.8} accessibilityLabel="Dodaj zadanie">
          <Plus size={15} color={colors.text.primary} />
          <Text style={s.addLabel} numberOfLines={1}>Zadanie</Text>
        </TouchableOpacity>
      </View>
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingBottom: spacing[3], borderBottomWidth: 1, borderBottomColor: c.border.default,
  },
  headerTitle: { fontSize: 15, fontFamily: 'Inter_900Black', color: c.text.primary },
  taskRow: { height: 64 },
  repeats: { gap: 6 },
  repeatRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], minHeight: 44, paddingHorizontal: spacing[3], borderRadius: radius.md, backgroundColor: c.ui.in },
  repeatTitle: { flex: 1, fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  repeatWhen: { flexShrink: 0, maxWidth: '55%', fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  addRow: { flexDirection: 'row', gap: spacing[2], marginTop: spacing[3] },
  section: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, letterSpacing: 0.5, textTransform: 'uppercase', marginTop: spacing[2], marginBottom: spacing[2] },
  addBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 46, borderRadius: radius.md, backgroundColor: c.ui.in },
  addLabel: { fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  empty: { fontSize: 13, fontFamily: 'Inter_500Medium', color: c.text.muted, textAlign: 'center', paddingVertical: spacing[4] },
}));
