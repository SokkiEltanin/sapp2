import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { CalendarDays, CheckSquare, ChevronRight, Footprints, Receipt, Smile, Sparkles, StickyNote } from 'lucide-react-native';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import { RawText } from '@/i18n/rn';
import { DATE_LOCALE, tr } from '@/i18n';
import { openTab } from '@/services/nav';
import { openNote } from '@/services/notesNav';
import { colors } from '@/theme/colors';
import { radius, spacing, themedStyles } from '@/theme';
import { haptic } from '@/utils/haptics';
import { zl } from '@/utils/money';
import { fmtDur } from '@/utils/sleepStats';
import type { AgoDay, AgoItem, AgoKind } from '@/utils/yearAgo';

// „Rok temu” na kaflu ciekawostki (Daily) i w oknie po stuknięciu. Liczenie: utils/yearAgo.ts.
const ICON: Record<AgoKind, typeof Receipt> = { good: Sparkles, event: CalendarDays, spend: Receipt, note: StickyNote, task: CheckSquare, mood: Smile, health: Footprints };
const WHAT: Record<AgoKind, string> = { good: 'dobra rzecz', event: 'kalendarz', spend: 'wydatek', note: 'notatka', task: 'zrobione', mood: 'humor', health: 'zdrowie' };

export const agoDate = (iso: string, weekday = false): string =>
  new Date(`${iso}T12:00:00`).toLocaleDateString(DATE_LOCALE, { day: 'numeric', month: 'long', year: 'numeric', ...(weekday ? { weekday: 'long' as const } : {}) });

const line = (i: AgoItem): string => {
  if (i.kind === 'mood') return tr(i.text);
  if (i.kind !== 'health') return i.text;
  return [i.steps ? `${i.steps.toLocaleString(DATE_LOCALE)} ${tr('kroków')}` : '', i.sleep ? `${fmtDur(i.sleep)} ${tr('snu')}` : ''].filter(Boolean).join(' · ');
};

/** Wiersze na kaflu: tyle, ile się mieści (`max`). */
export function YearAgoRows({ day, max }: { day: AgoDay; max: number }) {
  const s = makeS();
  return (
    <View style={s.rows}>
      {day.items.slice(0, max).map((i) => {
        const Icon = ICON[i.kind];
        return (
          <View key={`${i.kind}-${i.id}`} style={s.tileRow}>
            <Icon size={15} color={colors.text.muted} />
            <RawText style={s.tileTxt} numberOfLines={1}>{line(i)}</RawText>
            {i.amount != null && <Text style={s.amount}>{zl(i.amount)}</Text>}
          </View>
        );
      })}
    </View>
  );
}

export default function YearAgoSheet({ visible, onClose, days, onMood, onGood, onExpense }: {
  visible: boolean; onClose: () => void; days: AgoDay[]; onMood: (date: string) => void; onGood: (date: string) => void;
  onExpense: (id: string) => void; // na miejscu, żeby „wstecz” wracało do Daily
}) {
  const s = makeS();
  const open = (i: AgoItem) => {
    haptic.tap();
    onClose();
    setTimeout(() => {
      if (i.kind === 'spend') onExpense(i.id);
      else if (i.kind === 'note') openNote(i.id);
      else if (i.kind === 'task') openTab('/tasks', { task: i.id });
      else if (i.kind === 'mood') onMood(i.id);
      else if (i.kind === 'good') onGood(i.id);
    }, 280);
  };
  const openDay = (date: string) => { haptic.tap(); onClose(); setTimeout(() => openTab('/tasks', { day: date }), 280); };
  return (
    <AppBottomSheet visible={visible} onClose={onClose} maxHeightRatio={0.92} header={<Text style={s.title}>Tego dnia</Text>}>
      {days.map((d) => (
        <View key={d.date} style={s.year}>
          <Text style={s.when}>{d.years === 1 ? 'Rok temu' : d.years < 5 ? `${d.years} lata temu` : `${d.years} lat temu`}</Text>
          <Text style={s.date}>{agoDate(d.date, true)}</Text>
          <View style={s.card}>
            {d.items.map((i, n) => {
              const Icon = ICON[i.kind];
              const go = i.kind === 'health' ? null : i.kind === 'event' ? () => openDay(d.date) : () => open(i);
              return (
                <TouchableOpacity key={`${i.kind}-${i.id}`} style={[s.row, n > 0 && s.line]} disabled={!go} activeOpacity={0.7} onPress={go ?? undefined}
                  accessibilityRole={go ? 'button' : undefined}>
                  <Icon size={17} color={colors.text.muted} />
                  <View style={s.mid}>
                    <RawText style={s.txt}>{line(i)}</RawText>
                    <Text style={s.sub}>{i.sub ? `${tr(WHAT[i.kind])} · ${i.sub}` : WHAT[i.kind]}</Text>
                  </View>
                  {i.amount != null && <Text style={s.amount}>{zl(i.amount)}</Text>}
                  {go && <ChevronRight size={15} color={colors.text.muted} />}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      ))}
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  rows: { flex: 1, justifyContent: 'center', gap: 8, overflow: 'hidden' },
  tileRow: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 20 },
  tileTxt: { flex: 1, minWidth: 0, fontSize: 15, lineHeight: 20, fontFamily: 'Inter_600SemiBold', color: c.text.primary },
  title: { fontSize: 18, fontFamily: 'Inter_900Black', color: c.text.bright },
  year: { marginTop: spacing[2], marginBottom: spacing[3] },
  when: { fontSize: 15, fontFamily: 'Inter_800ExtraBold', color: c.text.bright },
  date: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: 2, marginBottom: spacing[2] },
  card: { backgroundColor: c.ui.in, borderRadius: radius.lg, paddingHorizontal: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 10 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.ui.in2 },
  mid: { flex: 1, minWidth: 0 },
  txt: { fontSize: 15, lineHeight: 20, fontFamily: 'Inter_700Bold', color: c.text.primary },
  sub: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.text.muted, marginTop: 2 },
  amount: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.primary },
}));
