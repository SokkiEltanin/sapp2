import { useMemo } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { History } from 'lucide-react-native';
import { Tile } from '@/ui/layout';
import FitText from '@/ui/FitText';
import { C, T } from '@/ui/theme';
import { themedStyles } from '@/theme';
import { useWellbeingStore } from '@/store/wellbeingStore';
import { moodColor } from '@/types/mood';
import { FEEL_LABELS, SLEEP_LABELS } from '@/types/wellbeing';
import { activePains, painLabel, wellDayId, isMorning } from '@/utils/wellbeing';
import { haptic } from '@/utils/haptics';

// Kafel Samopoczucie w Daily (2026-12-21, user: „kafel humoru rozszerzamy i dzielimy na dwa: humor
// i samopoczucie; rano jak się spało”). Rano bez wpisu: 5 kropek = jakość snu jednym stuknięciem (potem
// formularz), wyróżniona ramka jak wieczorem przy humorze. Trwający ból bez wpisu dziś = „nadal boli?”.
const keyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export default function WellbeingTile({ span, today, onOpen, onHistory }: {
  span: 1.5 | 2 | 4; today: string; onOpen: () => void; onHistory: () => void;
}) {
  const s = makeS();
  const days = useWellbeingStore((st) => st.days);
  const pains = useWellbeingStore((st) => st.pains);
  const day = days.find((d) => d.id === wellDayId(today)) ?? null;
  const act = useMemo(() => activePains(pains, today), [pains, today]);
  const ask = act.find((p) => p.days[today] == null) ?? null;
  const hurtsToday = act.filter((p) => p.days[today] != null);
  const logged = !!day && (day.sleepQ != null || day.feel != null);
  const morning = isMorning();

  const week = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 7 }, (_, i) => {
      const k = keyOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - i)));
      const d = days.find((x) => x.date === k);
      const v = d?.feel ?? d?.sleepQ ?? null;
      const pain = pains.some((p) => p.days[k] != null);
      return { k, v, pain };
    });
  }, [days, pains]);

  const quickSleep = (v: number) => {
    haptic.success();
    useWellbeingStore.getState().setDay(today, { sleepQ: v });
    setTimeout(onOpen, 120);
  };

  return (
    <Tile key={logged ? 'wb-logged' : 'wb-empty'} span={span} onPress={onOpen} style={[s.frame, morning && !logged && s.frameOn]}>
      <View style={s.cap}>
        <FitText style={[T.cap, { flexShrink: 1 }]} minimumFontScale={0.75}>Samopoczucie</FitText>
        <Pressable style={s.btn} hitSlop={10} onPress={() => { haptic.tap(); onHistory(); }} accessibilityLabel="Historia samopoczucia">
          <History size={12} color={C.txt} />
        </Pressable>
      </View>
      {logged ? (
        <>
          <Text style={[T.rowHi, { color: moodColor(day!.feel ?? day!.sleepQ!) }]} numberOfLines={1}>
            {day!.feel != null ? FEEL_LABELS[day!.feel] : `Sen: ${SLEEP_LABELS[day!.sleepQ!].toLowerCase()}`}
          </Text>
          <Text style={[T.small, ask && { color: C.warn }]} numberOfLines={1}>
            {ask ? `nadal boli? ${painLabel(ask)}` : hurtsToday.length ? `boli: ${painLabel(hurtsToday[0])}` : day!.feel != null && day!.sleepQ != null ? `sen: ${SLEEP_LABELS[day!.sleepQ].toLowerCase()}` : 'stuknij, by dopisać'}
          </Text>
          <View style={s.dots}>
            {week.map((d, i) => (
              <View key={d.k} style={s.dotCol}>
                {d.v != null
                  ? <View style={[s.dot, { backgroundColor: moodColor(d.v) }, d.pain && s.dotPain, i === 6 && s.dotToday]} />
                  : <View style={[s.dotEmpty, d.pain && { backgroundColor: C.warn }]} />}
              </View>
            ))}
          </View>
        </>
      ) : (
        <>
          <FitText style={T.rowHi} minimumFontScale={0.7}>{morning ? 'Jak się spało?' : 'Jak się czujesz?'}</FitText>
          <Text style={[T.small, ask && { color: C.warn }]} numberOfLines={1}>{ask ? `nadal boli? ${painLabel(ask)}` : hurtsToday.length ? `boli: ${painLabel(hurtsToday[0])}` : morning ? 'stuknij kolor' : 'sen, ciało, ból'}</Text>
          {morning ? (
            <View style={s.quick}>
              {([1, 2, 3, 4, 5] as const).map((l) => (
                <Pressable key={l} hitSlop={5} onPress={() => quickSleep(l)} accessibilityLabel={`Sen: ${SLEEP_LABELS[l]}`}
                  style={({ pressed }) => [s.quickDot, { backgroundColor: moodColor(l) }, pressed && { transform: [{ scale: 0.85 }] }]} />
              ))}
            </View>
          ) : (
            <View style={s.dots}>
              {week.map((d) => (
                <View key={d.k} style={s.dotCol}>
                  {d.v != null ? <View style={[s.dot, { backgroundColor: moodColor(d.v) }, d.pain && s.dotPain]} /> : <View style={[s.dotEmpty, d.pain && { backgroundColor: C.warn }]} />}
                </View>
              ))}
            </View>
          )}
        </>
      )}
    </Tile>
  );
}

const makeS = themedStyles(() => StyleSheet.create({
  frame: { borderWidth: 1, borderColor: 'transparent' },
  frameOn: { borderColor: 'rgba(163,230,53,0.45)', backgroundColor: 'rgba(163,230,53,0.06)' },
  cap: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 4, marginTop: -6 },
  btn: { width: 22, height: 22, borderRadius: 7, backgroundColor: C.in2, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', marginTop: 8, height: 14, alignItems: 'center' },
  dotCol: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotPain: { borderWidth: 1.5, borderColor: C.warn },
  dotToday: { width: 10, height: 10, borderRadius: 5 },
  dotEmpty: { width: 5, height: 5, borderRadius: 3, backgroundColor: C.dim },
  quick: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, height: 22 },
  quickDot: { width: 16, height: 16, borderRadius: 8 },
}));
