import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, Pressable, TouchableOpacity, StyleSheet, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { radius, themedStyles } from '@/theme';
import { SOFT } from '@/components/wellbeing/Body3D';
import { shiftDate } from '@/utils/wellbeing';
import { nearEntry } from '@/utils/bodyHistory';
import { haptic } from '@/utils/haptics';
import { DATE_LOCALE } from '@/i18n';

// Oś czasu historii ciała (2026-12-21, user: „oś czasu na dole, a na górze ten sam model ciała, tylko że mogę przesuwać
// oś i na niej są oznaczone moje zapisy”). Dzień pod środkową kreską = wybrany (ludzik nad nią pokazuje tamten dzień).
// 2026-12-26: słupek zamiast kropki (wysokość = siła bólu, dni pod rząd łączy linia na dole, więc widać, ile trwało), niebieski =
// swędzenie, drętwienie…, kropka pod spodem = samopoczucie, objaw albo notatka. Strzałki po bokach skaczą do
// poprzedniego / następnego zapisu — bez przewijania pustych dni.
export type DayMark = { pain: number | null; soft: number | null; body: boolean };

const CELL = 34, LANE = 34;

const Day = memo(function Day({ d, i, m, sel, joinL, joinR, onJump }: {
  d: string; i: number; m?: DayMark; sel: boolean; joinL: boolean; joinR: boolean; onJump: (i: number) => void;
}) {
  const s = makeS();
  const dt = new Date(`${d}T12:00:00`);
  const first = dt.getDate() === 1 || i === 0;
  const lvl = m?.pain ?? m?.soft ?? null;
  return (
    <Pressable style={s.cell} onPress={() => onJump(i)} accessibilityRole="button" accessibilityLabel={dt.toLocaleDateString(DATE_LOCALE, { day: 'numeric', month: 'long' })}>
      <View style={s.lane}>
        {first && lvl == null && <Text style={s.month} numberOfLines={1}>{dt.toLocaleDateString(DATE_LOCALE, { month: 'short' })}</Text>}
        {lvl != null && (
          <>
            <View style={[s.bar, { height: 6 + lvl * 5.4 }, m?.pain != null ? s.barPain : s.barSoft]} />
            {(joinL || joinR) && <View style={[s.join, m?.pain != null ? s.barPain : s.barSoft, { left: joinL ? 0 : CELL / 2, right: joinR ? 0 : CELL / 2 }]} />}
          </>
        )}
      </View>
      <View style={[s.dot, m?.body && s.dotOn]} />
      <Text style={[s.day, sel && s.daySel, (dt.getDay() === 0 || dt.getDay() === 6) && !sel && s.dayWe]}>{dt.getDate()}</Text>
    </Pressable>
  );
});

export default memo(function BodyTimeline({ from, to, marks, value, onChange }: {
  from: string; to: string; marks: Map<string, DayMark>; value: string; onChange: (date: string) => void;
}) {
  const s = makeS();
  const [w, setW] = useState(0);
  const ref = useRef<ScrollView>(null);
  const cur = useRef(value);
  const sent = useRef(new Set<string>());
  const target = useRef<string | null>(null); // skok w toku: dni po drodze nie zmieniają ludzika
  const dates = useMemo(() => {
    const out: string[] = [];
    for (let d = to; d >= from && out.length < 800; d = shiftDate(d, -1)) out.push(d);
    return out.reverse();
  }, [from, to]);

  // start i zmiana z zewnątrz (dzień z wyszukiwarki, z listy bólów): wybrany dzień na środku
  useEffect(() => {
    if (!w) return;
    cur.current = value;
    const t = setTimeout(() => ref.current?.scrollTo({ x: Math.max(0, dates.indexOf(value)) * CELL, animated: false }), 0);
    return () => clearTimeout(t);
  }, [w, dates]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // Dzień, który wysłała sama oś, a render go dogonił z opóźnieniem — nie cofaj przewijania (2026-12-27).
    if (sent.current.has(value)) { if (value === cur.current) sent.current.clear(); return; }
    if (!w || value === cur.current) return;
    cur.current = value; target.current = value;
    ref.current?.scrollTo({ x: Math.max(0, dates.indexOf(value)) * CELL, animated: true });
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const d = dates[Math.min(dates.length - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.x / CELL)))];
    if (!d) return;
    if (target.current) { if (d === target.current) target.current = null; return; }
    if (d !== cur.current) { cur.current = d; sent.current.add(d); haptic.select(); onChange(d); }
  };
  const go = useCallback((d: string) => {
    haptic.tap();
    const i = dates.indexOf(d);
    if (i < 0 || d === cur.current) return;
    cur.current = d; target.current = d;
    onChange(d);
    ref.current?.scrollTo({ x: i * CELL, animated: true });
  }, [dates, onChange]);
  const jump = useCallback((i: number) => go(dates[i]), [go, dates]);

  const prev = nearEntry(marks.keys(), value, -1), next = nearEntry([...marks.keys()].filter((d) => d <= to), value, 1);
  const Arrow = ({ d, left }: { d: string | null; left?: boolean }) => (
    <TouchableOpacity style={s.arrow} disabled={!d} onPress={() => d && go(d)} accessibilityRole="button" accessibilityLabel={left ? 'Poprzedni zapis' : 'Następny zapis'}>
      {left ? <ChevronLeft size={20} color={d ? colors.text.primary : colors.ui.dim} /> : <ChevronRight size={20} color={d ? colors.text.primary : colors.ui.dim} />}
    </TouchableOpacity>
  );

  return (
    <View style={s.wrap}>
      {Arrow({ d: prev, left: true })}
      <View style={s.mid} onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}>
        {w > 0 && <View pointerEvents="none" style={[s.center, { left: (w - CELL) / 2 }]} />}
        {w > 0 && (
          <ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={16}
            onScrollBeginDrag={() => { target.current = null; }} onMomentumScrollEnd={() => { target.current = null; }}
            snapToInterval={CELL} decelerationRate="fast" contentContainerStyle={{ paddingHorizontal: (w - CELL) / 2 }}>
            {dates.map((d, i) => {
              const m = marks.get(d);
              const kind = (x?: DayMark) => (x?.pain != null ? 1 : x?.soft != null ? 2 : 0), k = kind(m);
              return <Day key={d} d={d} i={i} m={m} sel={d === value} joinL={k > 0 && kind(marks.get(dates[i - 1])) === k} joinR={k > 0 && kind(marks.get(dates[i + 1])) === k} onJump={jump} />;
            })}
          </ScrollView>
        )}
      </View>
      {Arrow({ d: next })}
    </View>
  );
});

const makeS = themedStyles((c) => StyleSheet.create({
  wrap: { flexDirection: 'row', height: 76, backgroundColor: c.ui.in, borderRadius: radius.lg, overflow: 'hidden' },
  mid: { flex: 1 },
  arrow: { width: 40, alignItems: 'center', justifyContent: 'center' },
  center: { position: 'absolute', top: 4, bottom: 4, width: CELL, borderRadius: 10, backgroundColor: c.ui.in2 },
  cell: { width: CELL, alignItems: 'stretch', paddingTop: 8, gap: 3 },
  lane: { height: LANE, justifyContent: 'flex-end' },
  month: { fontSize: 11, textAlign: 'center', fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase' },
  bar: { width: 10, alignSelf: 'center', borderRadius: 4 },
  join: { position: 'absolute', bottom: 0, height: 3 },
  barPain: { backgroundColor: c.accent.red },
  barSoft: { backgroundColor: SOFT },
  dot: { width: 4, height: 4, borderRadius: 2, alignSelf: 'center' },
  dotOn: { backgroundColor: c.text.secondary },
  day: { fontSize: 12, textAlign: 'center', fontFamily: 'Inter_700Bold', color: c.text.secondary, fontVariant: ['tabular-nums'] },
  dayWe: { color: c.text.muted },
  daySel: { color: c.text.bright, fontFamily: 'Inter_900Black' },
}));
