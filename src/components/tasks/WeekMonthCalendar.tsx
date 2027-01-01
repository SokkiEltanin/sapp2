import { byDayStart } from '@/utils/calChip';
import { useMemo, useRef, useState } from 'react';
import { bgForWhiteText } from '@/utils/readableColor';
import { View, Text, StyleSheet, TouchableOpacity, PanResponder } from 'react-native';
import FitText from '@/ui/FitText';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { isDayOffHoliday } from '@/utils/holidays';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { ymd, todayISO } from '@/utils/date';
import { weekLabel } from '@/utils/weekLabel';
import { haptic } from '@/utils/haptics';
import { eventCoversDay, type CalendarEvent } from '@/types/calendar';
import CalChipText from './CalChipText';
import MonthViewModal from './MonthViewModal';

// Kalendarz Zadań — dwa tryby: TYDZIEŃ (domyślny, start na bieżącym Pon-Nd; od 2026-12-26 przesuwany
// palcem i strzałkami, „Dziś” wraca) inline i MIESIĄC (bottom-sheet popup, patrz MonthViewModal.tsx). Przełącznik w
// nagłówku karty tylko OTWIERA popup miesiąca — tydzień zostaje jedynym inline
// widokiem w karcie, miesiąc nigdy nie renderuje się ściśnięty.
//
// Widok tygodnia PRZEROBIONY (2026-10-30, user podesłał screenshoty Samsung Calendar:
// "jak w samsung calendar taki tygodniowy... teraz za dużo miejsca jak kilka eventów
// będzie zajmować") — zamiast kółka z numerem dnia + jedna kropka "ma wydarzenie",
// każda kolumna dnia pokazuje WŁASNE wydarzenia jako małe kolorowe "chipy" (do
// `MAX_CHIPS_PER_DAY`, reszta jako "+N") — widać WSZYSTKIE 7 dni naraz na pierwszy
// rzut oka, bez wchodzenia w żaden dzień. Tap w kolumnę (gdziekolwiek, nie tylko w
// numer) → `onOpenDay` (rodzic otwiera modal ze szczegółami, patrz
// DayDetailModal.tsx — user: "dopiero po kliknięciu w dzień niech się otwiera jak
// tam [Samsung]") — kalendarz sam NIE renderuje już listy wydarzeń pod spodem, to
// zwalnia miejsce dla sekcji Zadań, które user explicite nazwał ważniejszymi
// ("a tak to zadania pod spodem tylko bo one są ważne").
//
// Widok miesiąca PRZENIESIONY do popupu, teraz `AppBottomSheet` (2026-11-01, user:
// "kalendarz w trybie rozłożonym niech też ma takie kafelki jak tygodniowy widok,
// może być nawet na cały ekran"; 2026-11-02: przebudowany z pełnoekranowego `Modal`
// na bottom-sheet, patrz MonthViewModal.tsx) — ciasna siatka 6×7 wewnątrz małej
// karty nie miała miejsca na chipy wydarzeń, tylko kropkę; sheet daje go
// wystarczająco (78% wysokości ekranu, scroll wewnątrz gdy trzeba).
const DAY_LABELS = ['Pon', 'Wt', 'Śr', 'Czw', 'Pt', 'Sob', 'Nd'];
const MAX_CHIPS_PER_DAY = 3;

function getWeekDays(base: Date): Date[] {
  const dow = base.getDay(); // 0=Nd..6=Sob
  const mondayOffset = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(base);
  monday.setDate(base.getDate() + mondayOffset);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });
}

export default function WeekMonthCalendar({
  events,
  selectedDate,
  onSelectDate,
  onOpenDay,
  taskDaysIn,
}: {
  events: CalendarEvent[];
  selectedDate: string;
  onSelectDate: (dateYMD: string) => void;
  onOpenDay: (dateYMD: string) => void;
  /** Dni z terminem zadania albo jego powtórzeniem → kropka przy numerze. */
  taskDaysIn: (from: string, to: string) => Set<string>;
}) {
  const s = makeS();
  const [monthOpen, setMonthOpen] = useState(false);
  const today = todayISO();

  const [offset, setOffset] = useState(0); // 0 = ten tydzień, 1 = następny…
  const shift = (d: number) => { haptic.tap(); setOffset((o) => o + d); };
  const pan = useRef(PanResponder.create({
    // Capture: kolumny dni są klikalne, bez tego przeciągnięcie kończyło się otwarciem dnia.
    onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderRelease: (_, g) => { if (Math.abs(g.dx) > 40) shift(g.dx < 0 ? 1 : -1); },
  })).current;
  const weekDays = useMemo(() => { const b = new Date(); b.setDate(b.getDate() + offset * 7); return getWeekDays(b); }, [today, offset]); // eslint-disable-line react-hooks/exhaustive-deps

  // Grupowanie wydarzeń tygodnia po dniu, JEDEN przebieg (nie 7× filter wewnątrz
  // renderu kolumn) — posortowane: bez godziny/all-day najpierw, potem rosnąco.
  const weekEventsByDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const d of weekDays) {
      const key = ymd(d);
      const dayEvents = events
        .filter((e) => eventCoversDay(e, key))
        .sort(byDayStart(key));
      map.set(key, dayEvents);
    }
    return map;
  }, [weekDays, events]);

  const taskDays = useMemo(() => taskDaysIn(ymd(weekDays[0]), ymd(weekDays[6])), [taskDaysIn, weekDays]);

  const selectDay = (dateYMD: string) => {
    haptic.tap();
    onSelectDate(dateYMD);
    onOpenDay(dateYMD);
  };

  return (
    <View style={s.card}>
      <View style={s.header}>
        <TouchableOpacity style={s.headerMain} onPress={() => { haptic.tap(); setMonthOpen(true); }} activeOpacity={0.7} accessibilityLabel="Pokaż miesiąc">
          <FitText style={s.headerLabel} minimumFontScale={0.75}>{weekLabel(offset, weekDays[0], weekDays[6])}</FitText>
          <ChevronDown size={16} color={colors.text.muted} />
        </TouchableOpacity>
        {offset !== 0 && (
          <TouchableOpacity style={s.todayBtn} onPress={() => { haptic.tap(); setOffset(0); }} activeOpacity={0.7}>
            <Text style={s.todayTxt}>Dziś</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={s.arrow} onPress={() => shift(-1)} accessibilityLabel="Poprzedni tydzień"><ChevronLeft size={18} color={colors.text.secondary} /></TouchableOpacity>
        <TouchableOpacity style={s.arrow} onPress={() => shift(1)} accessibilityLabel="Następny tydzień"><ChevronRight size={18} color={colors.text.secondary} /></TouchableOpacity>
      </View>

      <View style={s.weekGrid} {...pan.panHandlers}>
        {weekDays.map((d) => {
          const dateYMD = ymd(d);
          const isToday = dateYMD === today;
          const isSelected = !isToday && dateYMD === selectedDate;
          const dayEvents = weekEventsByDay.get(dateYMD) ?? [];
          const overflow = dayEvents.length - MAX_CHIPS_PER_DAY;
          return (
            <TouchableOpacity
              key={dateYMD}
              style={s.dayCol}
              onPress={() => selectDay(dateYMD)}
              activeOpacity={0.7}
            >
              <Text style={s.dayLabel}>{DAY_LABELS[(d.getDay() + 6) % 7]}</Text>
              <View style={[s.dayNumWrap, isToday && s.cellToday, isSelected && s.cellSelected]}>
                <Text style={[s.dayNum, s.weekDayNum, !isToday && dayEvents.some(isDayOffHoliday) && { color: colors.accent.redTxt }, isToday && s.dayNumToday]}>{d.getDate()}</Text>
                {taskDays.has(dateYMD) && <View style={s.dot} accessibilityLabel="Zadanie" />}
              </View>
              <View style={s.chips}>
                {dayEvents.slice(0, MAX_CHIPS_PER_DAY).map((ev) => (
                  <View key={ev.id} style={[s.chip, { backgroundColor: bgForWhiteText(ev.color ?? colors.chart.muted) }]}>
                    <CalChipText title={ev.title} roomy={dayEvents.length <= 2} />
                  </View>
                ))}
                {overflow > 0 && <Text style={s.moreLabel}>+{overflow}</Text>}
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      <MonthViewModal
        visible={monthOpen}
        events={events}
        selectedDate={selectedDate}
        onSelectDate={onSelectDate}
        onOpenDay={onOpenDay}
        taskDaysIn={taskDaysIn}
        onClose={() => setMonthOpen(false)}
      />
    </View>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  card: {
    // Bez własnej ramki i tła (2026-12-26) — kafel Zadań już jest kartą, wychodziła karta w karcie.
    padding: spacing[2],
  },
  header: { flexDirection: 'row', alignItems: 'center', height: 36, marginTop: -spacing[1], marginBottom: spacing[1] },
  headerMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4, height: 36 },
  todayBtn: { height: 28, paddingHorizontal: spacing[3], borderRadius: 14, justifyContent: 'center', backgroundColor: c.ui.in2, marginRight: 4 },
  todayTxt: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.primary },
  arrow: { width: 40, height: 36, alignItems: 'center', justifyContent: 'center' },
  headerLabel: { flexShrink: 1, fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.secondary, textTransform: 'uppercase', letterSpacing: 0.5 },

  // Kolumna na dzień: etykieta, numer (badge), stos chipów wydarzeń.
  weekGrid: { flexDirection: 'row', alignItems: 'flex-start', gap: 3 },
  dayCol: { flex: 1, alignItems: 'center', gap: 3 },
  dayLabel: { fontSize: 11, fontFamily: 'Inter_500Medium', color: c.text.muted, textTransform: 'uppercase' },
  dayNumWrap: { width: 24, height: 24, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', right: -7, top: 10, width: 5, height: 5, borderRadius: 3, backgroundColor: c.text.secondary },
  weekDayNum: { fontSize: 12 },
  chips: { width: '100%', gap: 2 },
  chip: { borderRadius: 4, paddingHorizontal: 3, paddingVertical: 3, minHeight: 26, justifyContent: 'center' },
  moreLabel: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.muted, textAlign: 'center' },

  cellToday: { backgroundColor: c.text.bright },
  cellSelected: { borderWidth: 1, borderColor: c.text.secondary },
  dayNum: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  dayNumToday: { color: c.bg.primary },
}));
