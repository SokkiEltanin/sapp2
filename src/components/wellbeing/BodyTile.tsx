import { useMemo } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { History } from 'lucide-react-native';
import { Tile } from '@/ui/layout';
import FitText from '@/ui/FitText';
import { C, T } from '@/ui/theme';
import { themedStyles } from '@/theme';
import { useWellbeingStore } from '@/store/wellbeingStore';
import { moodColor } from '@/types/mood';
import { FEEL_LABELS, SYMPTOMS } from '@/types/wellbeing';
import { activePains, painLabel, wellDayId } from '@/utils/wellbeing';
import { haptic } from '@/utils/haptics';

// Kafel Ciało w Daily (2026-12-21, user: „wszystko psychiczne w jednym miejscu, a fizyczne osobno”): bóle, objawy,
// jak się czuje ciało. Otwarty ból bez wpisu dziś = „Nadal boli?” (formularz pyta i bez potwierdzenia zamyka).
// Sen i humor są w kaflu Samopoczucie (app/(tabs)/daily.tsx).
const keyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export default function BodyTile({ span, today, onOpen, onHistory }: {
  span: 1.5 | 2 | 4; today: string; onOpen: () => void; onHistory: () => void;
}) {
  const s = makeS();
  const days = useWellbeingStore((st) => st.days);
  const pains = useWellbeingStore((st) => st.pains);
  const day = days.find((d) => d.id === wellDayId(today)) ?? null;
  const act = useMemo(() => activePains(pains, today), [pains, today]);
  const ask = act.find((p) => p.days[today] == null) ?? null;
  const hurts = pains.filter((p) => p.days[today] != null);
  const syms = (day?.symptoms ?? []).map((id) => SYMPTOMS.find((x) => x.id === id)?.label).filter(Boolean) as string[];

  const week = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 7 }, (_, i) => {
      const k = keyOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - i)));
      const pain = Math.max(0, ...pains.map((p) => p.days[k] ?? 0));
      const feel = days.find((x) => x.date === k)?.feel ?? null;
      return { k, pain, feel };
    });
  }, [days, pains]);

  const [head, sub, warn] = ask
    ? ['Nadal boli?', painLabel(ask), true]
    : hurts.length
      ? ['Boli', `${painLabel(hurts[0])}${hurts.length > 1 ? ` +${hurts.length - 1}` : ''}`, true]
      : day?.feel != null
        ? [FEEL_LABELS[day.feel], syms.length ? syms.join(', ') : 'nic nie boli', false]
        : syms.length
          ? [syms[0][0].toUpperCase() + syms[0].slice(1), syms.length > 1 ? `+${syms.length - 1} objawy` : 'stuknij, by dopisać', false]
          : ['Coś boli?', 'zaznacz na ludziku', false];

  return (
    <Tile span={span} onPress={onOpen}>
      <View style={s.cap}>
        <FitText style={[T.cap, { flexShrink: 1 }]} minimumFontScale={0.75}>Ciało</FitText>
        <Pressable style={s.btn} hitSlop={10} onPress={() => { haptic.tap(); onHistory(); }} accessibilityLabel="Historia ciała">
          <History size={12} color={C.txt} />
        </Pressable>
      </View>
      <FitText style={[T.rowHi, warn && { color: C.warn }, !warn && day?.feel != null && { color: moodColor(day.feel) }]} minimumFontScale={0.7}>{head}</FitText>
      <Text style={T.small} numberOfLines={1}>{sub}</Text>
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
  dots: { flexDirection: 'row', marginTop: 8, height: 14, alignItems: 'center' },
  dotCol: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotToday: { width: 10, height: 10, borderRadius: 5 },
  dotEmpty: { width: 5, height: 5, borderRadius: 3, backgroundColor: C.dim },
}));
