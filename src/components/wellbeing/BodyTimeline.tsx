import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { radius, themedStyles } from '@/theme';
import { painColor } from '@/components/wellbeing/PainSlider';
import { SOFT } from '@/components/wellbeing/Body3D';
import { shiftDate } from '@/utils/wellbeing';
import { haptic } from '@/utils/haptics';
import { DATE_LOCALE } from '@/i18n';

// Oś czasu historii ciała (2026-12-21, user: „oś czasu na dole, a na górze ten sam model ciała, tylko że mogę przesuwać
// oś i na niej są oznaczone moje zapisy”). Dzień pod środkową kreską = wybrany (ludzik nad nią pokazuje tamten dzień).
// Kropka: ból (kolor i wielkość = siła), niebieski krążek = swędzenie, drętwienie…, mała szara = tylko samopoczucie/notatka.
export type DayMark = { pain: number | null; soft: boolean; body: boolean };

const CELL = 34;

export default memo(function BodyTimeline({ from, to, marks, value, onChange }: {
  from: string; to: string; marks: Map<string, DayMark>; value: string; onChange: (date: string) => void;
}) {
  const s = makeS();
  const [w, setW] = useState(0);
  const ref = useRef<ScrollView>(null);
  const cur = useRef(value);
  const dates = useMemo(() => {
    const out: string[] = [];
    for (let d = from; d <= to && out.length < 800; d = shiftDate(d, 1)) out.push(d);
    return out;
  }, [from, to]);
  const idxOf = (d: string) => Math.max(0, dates.indexOf(d));

  // start: wybrany dzień na środku (bez animacji); potem przewijanie palcem wybiera dzień
  useEffect(() => {
    if (!w) return;
    const t = setTimeout(() => ref.current?.scrollTo({ x: idxOf(value) * CELL, animated: false }), 0);
    return () => clearTimeout(t);
  }, [w, dates.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.min(dates.length - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.x / CELL)));
    const d = dates[i];
    if (d && d !== cur.current) { cur.current = d; haptic.select(); onChange(d); }
  };
  const jump = (i: number) => { haptic.tap(); ref.current?.scrollTo({ x: i * CELL, animated: true }); };

  return (
    <View style={s.wrap} onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}>
      {w > 0 && (
        <ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={16}
          snapToInterval={CELL} decelerationRate="fast" contentContainerStyle={{ paddingHorizontal: (w - CELL) / 2 }}>
          {dates.map((d, i) => {
            const m = marks.get(d);
            const dt = new Date(`${d}T12:00:00`);
            const first = dt.getDate() === 1 || i === 0;
            const sel = d === value;
            const size = m?.pain != null ? 7 + m.pain * 1.6 : m?.soft ? 9 : 5;
            return (
              <Pressable key={d} style={s.cell} onPress={() => jump(i)} accessibilityRole="button"
                accessibilityLabel={dt.toLocaleDateString(DATE_LOCALE, { day: 'numeric', month: 'long' })}>
                <Text style={s.month} numberOfLines={1}>{first ? dt.toLocaleDateString(DATE_LOCALE, { month: 'short' }) : ''}</Text>
                <View style={s.dotBox}>
                  {m && (m.pain != null || m.soft || m.body) && (
                    <View style={[{ width: size, height: size, borderRadius: size / 2 },
                      m.pain != null ? { backgroundColor: painColor(m.pain) } : m.soft ? s.soft : s.plain]} />
                  )}
                </View>
                <View style={[s.tick, first && s.tickMonth]} />
                <Text style={[s.day, sel && s.daySel, (dt.getDay() === 0 || dt.getDay() === 6) && !sel && s.dayWe]}>{dt.getDate()}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
      <View pointerEvents="none" style={[s.center, { left: w / 2 - 1 }]} />
    </View>
  );
});

const makeS = themedStyles((c) => StyleSheet.create({
  wrap: { height: 74, backgroundColor: c.ui.in, borderRadius: radius.lg, overflow: 'hidden' },
  cell: { width: CELL, alignItems: 'center', paddingTop: 6, gap: 3 },
  month: { height: 12, fontSize: 9.5, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase' },
  dotBox: { height: 16, alignItems: 'center', justifyContent: 'center' },
  soft: { borderWidth: 2, borderColor: SOFT },
  plain: { backgroundColor: c.text.muted },
  tick: { width: 1, height: 6, backgroundColor: c.ui.in2 },
  tickMonth: { height: 10, backgroundColor: c.text.muted },
  day: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.text.secondary, fontVariant: ['tabular-nums'] },
  dayWe: { color: c.text.muted },
  daySel: { color: c.text.bright, fontFamily: 'Inter_900Black' },
  center: { position: 'absolute', top: 4, bottom: 4, width: 2, borderRadius: 1, backgroundColor: c.text.bright, opacity: 0.5 },
}));

