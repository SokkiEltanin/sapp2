import { useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { History } from 'lucide-react-native';
import { Tile } from '@/ui/layout';
import FitText from '@/ui/FitText';
import { C, T } from '@/ui/theme';
import { themedStyles } from '@/theme';
import { useWellbeingStore } from '@/store/wellbeingStore';
import { moodColor, moodTextColor } from '@/types/mood';
import { tr } from '@/i18n';
import { FEEL_LABELS, SYMPTOMS, SENSE_BY_ID, isRealPain, senseOf, type Pain } from '@/types/wellbeing';
import { activePains, painLabel, painLevelNow, wellDayId } from '@/utils/wellbeing';
import { marksFor } from '@/utils/body3d';
import { BodyStill } from '@/components/wellbeing/Body3D';
import { useProfileStore } from '@/store/profileStore';
import { haptic } from '@/utils/haptics';

// Kafel Ciało w Daily (2026-12-21, user: „wszystko psychiczne w jednym miejscu, a fizyczne osobno”): bóle, objawy,
// jak się czuje ciało. Otwarty ból bez wpisu dziś = „Nadal boli?” (formularz pyta i bez potwierdzenia zamyka).
// Sen i humor są w kaflu Samopoczucie (app/(tabs)/daily.tsx).
const keyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// `tall` (2026-12-21, user: „Ciało rozszerzyć i zrobić tam podgląd, co boli, na szybko”): wysoki kafel obok
// zwężonego Miesiąca — ludzik z plamami (ból na czerwono, swędzenie itp. neutralnie).
export default function BodyTile({ span, today, onOpen, onHistory, tall }: {
  span: 1.5 | 2 | 4; today: string; onOpen: () => void; onHistory: () => void; tall?: boolean;
}) {
  const sex = useProfileStore((st) => st.sex) === 'f' ? 'f' : 'm';
  const [figH, setFigH] = useState(0);
  const s = makeS();
  const days = useWellbeingStore((st) => st.days);
  const pains = useWellbeingStore((st) => st.pains);
  const day = days.find((d) => d.id === wellDayId(today)) ?? null;
  const act = useMemo(() => activePains(pains, today), [pains, today]);
  const ask = act.find((p) => p.days[today] == null) ?? null;
  const todays = pains.filter((p) => p.days[today] != null);
  // czerwone „Boli” tylko dla bólu; swędzenie, drętwienie… zwykłym kolorem (2026-12-21, user: „jak swędzi, niech nie pokazuje, że boli, i na czerwono”)
  const hurts = todays.filter(isRealPain);
  const others = todays.filter((p) => !isRealPain(p));
  const verb = (p: Pain) => SENSE_BY_ID[senseOf(p)].verb;
  const cap = (pl: string) => { const t = tr(pl); return t[0].toUpperCase() + t.slice(1); };
  const [marks, soft] = useMemo(() => {
    if (!tall) return [{}, {}];
    const shown = [...new Set([...act, ...todays])].map((p) => ({ p, level: p.days[today] ?? painLevelNow(p) }));
    return [marksFor({ view: 'body' }, sex, shown.filter((x) => isRealPain(x.p))), marksFor({ view: 'body' }, sex, shown.filter((x) => !isRealPain(x.p)))];
  }, [tall, act, todays, today, sex]); // eslint-disable-line react-hooks/exhaustive-deps
  const syms = (day?.symptoms ?? []).map((id) => SYMPTOMS.find((x) => x.id === id)?.label).filter(Boolean) as string[];

  const week = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 7 }, (_, i) => {
      const k = keyOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - i)));
      const pain = Math.max(0, ...pains.filter(isRealPain).map((p) => p.days[k] ?? 0));
      const feel = days.find((x) => x.date === k)?.feel ?? null;
      return { k, pain, feel };
    });
  }, [days, pains]);

  const [head, sub, warn] = ask
    ? [`Nadal ${verb(ask)}?`, painLabel(ask), isRealPain(ask)]
    : hurts.length
      ? ['Boli', `${painLabel(hurts[0])}${hurts.length + others.length > 1 ? ` +${hurts.length + others.length - 1}` : ''}`, true]
      : others.length
        ? [cap(verb(others[0])), `${painLabel(others[0])}${others.length > 1 ? ` +${others.length - 1}` : ''}`, false]
      : day?.feel != null
        ? [FEEL_LABELS[day.feel], syms.length ? syms.join(', ') : 'nic nie boli', false]
        : syms.length
          ? [cap(syms[0]), syms.length > 1 ? `+${syms.length - 1} objawy` : 'stuknij, by dopisać', false]
          : ['Coś boli?', 'zaznacz na ludziku', false];

  return (
    <Tile span={span} spot="daily-body" onPress={onOpen}>
      <View style={s.cap}>
        <FitText style={[T.cap, { flexShrink: 1 }]} minimumFontScale={0.75}>Ciało</FitText>
        <Pressable style={s.btn} hitSlop={10} onPress={() => { haptic.tap(); onHistory(); }} accessibilityLabel="Historia ciała">
          <History size={12} color={C.txt} />
        </Pressable>
      </View>
      <FitText style={[T.rowHi, warn && { color: C.warnInk }, !warn && day?.feel != null && { color: moodTextColor(day.feel) }]} minimumFontScale={0.7}>{head}</FitText>
      <Text style={T.small} numberOfLines={tall ? 2 : 1}>{sub}</Text>
      {tall && (
        <View style={s.fig} onLayout={(e) => setFigH(Math.floor(e.nativeEvent.layout.height))} pointerEvents="none">
          {/* figura poza układem (absolute): inaczej jej wysokość rozpychała cały rząd i zabierała miejsce Ciekawostce */}
          {figH > 40 && <View style={s.figIn}><BodyStill sex={sex} height={figH} marks={marks} softMarks={soft} /></View>}
        </View>
      )}
      <View style={s.dots}>
        {week.map((d, i) => (
          <View key={d.k} style={s.dotCol}>
            {d.pain > 0
              ? <View style={[s.dot, { backgroundColor: C.warn, opacity: 0.45 + d.pain * 0.11 }, i === 6 && s.dotToday]} />
              : d.feel != null
                ? <View style={[s.dot, { backgroundColor: moodColor(d.feel) }, i === 6 && s.dotToday]} />
                : <View style={s.dotEmpty} />}
          </View>
        ))}
      </View>
    </Tile>
  );
}

const makeS = themedStyles(() => StyleSheet.create({
  cap: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 4, marginTop: -6 },
  btn: { width: 22, height: 22, borderRadius: 7, backgroundColor: C.in2, alignItems: 'center', justifyContent: 'center' },
  fig: { flex: 1, alignItems: 'center', justifyContent: 'center', marginTop: 4, minHeight: 96 },
  figIn: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', marginTop: 'auto', paddingTop: 8, height: 22, alignItems: 'center' },
  dotCol: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotToday: { width: 10, height: 10, borderRadius: 5 },
  dotEmpty: { width: 5, height: 5, borderRadius: 3, backgroundColor: C.dim },
}));
