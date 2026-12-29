import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { Check, Clock, AlertCircle, Flag, Repeat } from 'lucide-react-native';
import { tagColor } from '@/utils/taskTags';
import { tagInk } from '@/ui/layout';
import { isLight } from '@/theme/mode';
import { taskProgress } from '@/utils/taskProgress';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { haptic } from '@/utils/haptics';
import { deadlineLabel } from '@/utils/taskDeadline';
import { splitTag } from '@/ui/layout';
import { dueInGroup, type TaskGroupKey } from '@/utils/taskGroups';
import type { Task } from '@/types/calendar';

// Wiersz zadania — kosz z LEWEJ (tap = ZAPYTAJ o potwierdzenie, patrz
// `onRequestDelete`/tasks.tsx's confirm sheet — 2026-11-08, user: "dodac...
// potwierdzenie usunięcia taskow"; PRZED tą zmianą usuwało od razu, bez
// potwierdzenia, co dla przypadkowego stuknięcia jest nieodwracalne), tytuł +
// opcjonalne tagi (neutralne szare chipy — brak koloru w modelu `Task.tags`,
// kolorowe tagi z Dashboardu to mock-dane z osobnym polem `color`, nie port
// tego samego typu) — TAP na całą treść otwiera edycję (`onEdit`, też
// 2026-11-08, user: "dodac edycje... taskow" — wcześniej jedyną akcją na
// istniejącym zadaniu było usuń/odznacz, zero sposobu poprawić literówkę czy
// zmienić termin), checkbox z PRAWEJ (tap = oznacz ukończone, znika z listy,
// patrz app/(tabs)/tasks.tsx: sekcje filtrują `status === 'pending'`).
// Kolejność kosz/checkbox odwrócona 2026-10-30 na wyraźną prośbę usera:
// "odznaczenie po prawej a usuń po lewej" (wcześniej było odwrotnie).
// 2026-11-16 (user: "tag #UR dziwnie wygląda... wizualne kafelki, bardziej
// wyróżniające się"): każde zadanie to osobny kafelek — pasek z lewej w kolorze
// tagu (kolor z kalendarza, utils/taskTags.ts), tytuł, pod nim termin z ikoną
// (zaległy czerwony, dziś pomarańczowy) i tagi jako kolorowe pigułki.
// 2026-12-27 (user: „popraw kosz”): bez kosza w wierszu — zabierał miejsce tytułowi. Usuwanie: przytrzymaj wiersz
// albo szczegóły zadania; w obu miejscach z potwierdzeniem.
export default function TaskRow({
  task,
  onToggleDone,
  onRequestDelete,
  onEdit,
  tagColors,
  group,
}: {
  task: Task;
  isLast?: boolean;
  onToggleDone: (id: string) => void;
  onRequestDelete: (task: Task) => void;
  onEdit: (task: Task) => void;
  tagColors?: Map<string, string>;
  /** Wiersz pod nagłówkiem grupy (utils/taskGroups.ts): wysokość z treści, termin bez powtarzania nagłówka. */
  group?: TaskGroupKey;
}) {
  const s = makeS();
  const due = task.deadline ? deadlineLabel(task.deadline) : null;
  const today = !!due && !due.overdue && due.text.startsWith('Dziś');
  // Własny kolor krawędzi (2026-12-06) wygrywa z kolorem tagu. Zaległe: czerwona tylko plakietka terminu (2026-12-27, jeden czerwony element na kartę).
  const accent = task.edgeColor ? task.edgeColor : task.tags.length ? tagColor(task.tags[0], tagColors) : colors.border.default;
  const done = task.status === 'done';
  // Kamienie milowe (2026-11-16): "2/5", następny krok zamiast tagów; postęp = pierścień przy kółku.
  const p = taskProgress(task);
  // 2026-11-22, user (przykład z Figmy): "krawędzie, żeby nie wyglądało jakby były niedopasowane" —
  // prosty pasek z lewej i pasek postępu na dole kłóciły się z zaokrąglonymi rogami. Teraz kolor
  // tagu to grubsza lewa ramka karty (od 2026-12-15; wcześniej tło pod przesuniętą kartą wystawało w rogach).
  // Postęp kroków = pierścień wokół kółka odhaczania (droga do ukończenia).
  const hasAccent = !!task.edgeColor || task.tags.length > 0;
  const dueText = due ? (group ? dueInGroup(due.text, group) : due.text) : '';
  const showDue = !!due && (!!dueText || !!task.repeat);
  const over = !!due?.overdue && !group; // w grupie czerwony jest sam nagłówek „Zaległe”
  const hasMeta = showDue || task.tags.length > 0 || p.total > 0; // bez chipów pod spodem tytuł ma dwie linie
  // „[DOM] Wymienić filtr”: tag jest już plakietką pod spodem, w tytule tylko zabierał miejsce (2026-12-27).
  const cut = splitTag(task.title);
  const shown = cut.tag && cut.title && task.tags.some((t) => t.toLowerCase() === cut.tag!.toLowerCase()) ? cut.title : task.title;
  return (
    <View style={[group ? s.outerAuto : s.outer, done && { opacity: 0.5 }]}>
    <View style={[s.card, group ? s.cardAuto : s.cardFill, hasAccent && [s.cardAccent, { borderLeftColor: accent }]]}>
      {task.edgeColor && task.edgeGlow && (
        <LinearGradient colors={[task.edgeColor + '38', task.edgeColor + '00']} start={{ x: 0, y: 0.5 }} end={{ x: 0.75, y: 0.5 }} style={s.glow} pointerEvents="none" />
      )}
      <TouchableOpacity style={s.content} onPress={() => { haptic.tap(); onEdit(task); }} activeOpacity={0.7}
        onLongPress={() => { haptic.tap(); onRequestDelete(task); }} accessibilityHint="Przytrzymaj, aby usunąć">
        <Text style={[s.title, !!task.textColor && { color: task.textColor }, done && s.titleDone]} numberOfLines={hasMeta && !group ? 1 : 2}>{shown}</Text>
        {hasMeta && (
          <View style={s.meta}>
            {showDue && (
              <View style={[s.due, over ? s.dueOver : today && !group ? s.dueToday : null]}>
                {!!dueText && (over ? <AlertCircle size={10} color={colors.accent.redTxt} /> : <Clock size={10} color={today && !group ? colors.accent.orange : colors.text.secondary} />)}
                {!!dueText && <Text style={[s.dueTxt, over ? { color: colors.accent.redTxt } : today && !group ? { color: colors.accent.orange } : null]} numberOfLines={1}>{dueText}</Text>}
                {!!task.repeat && <Repeat size={10} color={over ? colors.accent.redTxt : today && !group ? colors.accent.orange : colors.text.secondary} accessibilityLabel="Powtarza się" />}
              </View>
            )}
            {p.total > 0 && (
              <View style={[s.steps, p.done === p.total && { backgroundColor: accent + '33' }]}>
                <Flag size={10} color={p.done === p.total ? accent : colors.text.secondary} />
                <Text style={[s.stepsTxt, p.done === p.total && { color: accent }]}>{p.done}/{p.total}</Text>
              </View>
            )}
            {p.next ? (
              <Text style={s.next} numberOfLines={1}>› {p.next.title}</Text>
            ) : task.tags.map((tag) => {
              const c = tagColor(tag, tagColors);
              return (
                <View key={tag} style={[s.tag, { backgroundColor: c + '26', borderColor: c + '55' }]}>
                  <Text style={[s.tagTxt, { color: isLight ? tagInk(c) : c }]} numberOfLines={1}>{tag.replace(/^#/, '')}</Text>
                </View>
              );
            })}
          </View>
        )}
      </TouchableOpacity>
      <TouchableOpacity onPress={() => { if (done) haptic.toggle(false); else haptic.success(); onToggleDone(task.id); }} hitSlop={8} style={s.checkWrap} accessibilityLabel={done ? 'Przywróć zadanie' : 'Oznacz jako zrobione'}>
        {p.total > 0 && !done && (
          <Svg width={RING} height={RING} style={StyleSheet.absoluteFill} pointerEvents="none">
            <Circle cx={RING / 2} cy={RING / 2} r={RING_R} stroke={colors.ui.dim} strokeWidth={3} fill="none" />
            {p.pct > 0 && (
              <Circle cx={RING / 2} cy={RING / 2} r={RING_R} stroke={hasAccent ? accent : colors.text.bright} strokeWidth={3} fill="none" strokeLinecap="round"
                strokeDasharray={`${RING_C * p.pct} ${RING_C}`} transform={`rotate(-90 ${RING / 2} ${RING / 2})`} />
            )}
          </Svg>
        )}
        <View style={[s.check, p.total > 0 && !done && s.checkInRing, done && s.checkOn]}>
          {done ? <Check size={16} color={colors.bg.primary} /> : null}
        </View>
      </TouchableOpacity>
    </View>
    </View>
  );
}

const RING = 34;
const RING_R = (RING - 3) / 2;
const RING_C = 2 * Math.PI * RING_R;

const makeS = themedStyles((c) => StyleSheet.create({
  outer: { flex: 1, borderRadius: radius.lg, overflow: 'hidden' },
  outerAuto: { borderRadius: radius.lg, overflow: 'hidden' },
  cardFill: { flex: 1 },
  cardAuto: { minHeight: 58, paddingVertical: 10 },
  card: {
    flexDirection: 'row', alignItems: 'center', gap: spacing[3],
    backgroundColor: c.ui.in2, borderRadius: radius.lg, paddingLeft: spacing[4], paddingRight: spacing[3],
    borderWidth: 1, borderColor: 'transparent',
  },
  // 2026-12-15 (user: „kafelki mają lekko wystające krawędzie”): zamiast koloru pod przesuniętą kartą — grubsza
  // lewa ramka tej samej karty; przy zaokrągleniu sama zwęża się po łuku, nic nie wystaje poza róg.
  cardAccent: { borderLeftWidth: 4, paddingLeft: spacing[4] - 3 },
  glow: { ...StyleSheet.absoluteFillObject, borderRadius: radius.lg },
  content: { flex: 1, gap: 5, justifyContent: 'center' },
  title: { fontSize: 14, fontFamily: 'Inter_800ExtraBold', color: c.text.bright },
  titleDone: { textDecorationLine: 'line-through', color: c.text.muted },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6, overflow: 'hidden' },
  due: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, paddingVertical: 3, borderRadius: radius.full, backgroundColor: c.bg.primary },
  dueOver: { backgroundColor: c.accent.red + '22' },
  dueToday: { backgroundColor: c.accent.orange + '22' },
  dueTxt: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary },
  tag: { flexShrink: 1, paddingHorizontal: 8, paddingVertical: 2.5, borderRadius: radius.full, borderWidth: 1 },
  tagTxt: { fontSize: 12, fontFamily: 'Inter_900Black', letterSpacing: 0.3 },
  steps: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, paddingVertical: 3, borderRadius: radius.full, backgroundColor: c.bg.primary },
  stepsTxt: { fontSize: 12, fontFamily: 'Inter_900Black', color: c.text.secondary, fontVariant: ['tabular-nums'] },
  next: { flexShrink: 1, fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  checkWrap: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  checkInRing: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5 },
  check: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: c.text.muted, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: c.text.bright, borderColor: c.text.bright },
}));
