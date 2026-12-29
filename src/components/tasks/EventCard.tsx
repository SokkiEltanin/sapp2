import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import type { CalendarEvent } from '@/types/calendar';
import { eventDayTimes } from '@/utils/calChip';
import { splitTag } from '@/ui/layout';
import { haptic } from '@/utils/haptics';

// Kafelek wydarzenia — port wyglądu z `sapp` (src/app/(tabs)/calendar.tsx `eventRow`/
// `m.eventRow`, 1:1 layout), na wyraźną prośbę usera (2026-10-30: "pamiętasz jak był
// zrobiony kalendarz w sap... jak wyglądały kafelki eventów? To tak chce tutaj").
// Kolorowy pasek z lewej = `event.color` (z Google Calendar albo lokalnego eventu) —
// ŚWIADOMIE zostaje kolorowy mimo monochromatycznego redesignu Dashboardu: to
// funkcjonalny akcent per-wydarzenie (jak tag zadania), nie kategoria ekranu.
export default function EventCard({ event, day, onPress }: { event: CalendarEvent; day?: string; onPress?: () => void }) {
  const s = makeS();
  const at = eventDayTimes(event, day);
  const name = splitTag(event.title ?? ''), sub = [name.title ? name.tag : '', event.description].filter(Boolean).join(' · ');
  return (
    <TouchableOpacity style={s.row} onPress={() => { haptic.tap(); onPress?.(); }} disabled={!onPress} activeOpacity={0.75}>
      <View style={[s.colorBar, { backgroundColor: event.color ?? colors.text.secondary }]} />
      <View style={s.time}>
        {!at.allDay ? (
          <>
            {at.from ? <Text style={s.timeText} numberOfLines={1}>{at.to ? at.from : `od ${at.from}`}</Text> : null}
            {at.to ? <Text style={at.from ? s.timeSub : s.timeText} numberOfLines={1}>{at.from ? at.to : `do ${at.to}`}</Text> : null}
          </>
        ) : (
          <Text style={s.timeAllDay}>cały dzień</Text>
        )}
      </View>
      <View style={s.body}>
        <Text style={s.title} numberOfLines={2}>{name.title || event.title}</Text>
        {sub ? <Text style={s.desc} numberOfLines={1}>{sub}</Text> : null}
      </View>
    </TouchableOpacity>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  row: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: c.ui.in, borderRadius: radius.md, overflow: 'hidden', minHeight: 52, marginBottom: spacing[2],
  },
  colorBar: { width: 3, alignSelf: 'stretch' },
  time: { width: 72, alignItems: 'center', paddingVertical: spacing[3] },
  timeText: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  timeSub: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: 1 },
  timeAllDay: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, textAlign: 'center' },
  body: { flex: 1, paddingVertical: spacing[3], paddingRight: spacing[3] },
  title: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
  desc: { fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: 2 },
}));
