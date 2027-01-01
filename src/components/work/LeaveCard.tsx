import { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { ChevronDown, ChevronUp, Plus } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { DATE_LOCALE } from '@/i18n';
import { haptic } from '@/utils/haptics';
import { plural } from '@/utils/plural';
import type { LeaveYear } from '@/utils/workLeave';

// Karta „Urlop” w Pracy (2027-01-01, utils/workLeave.ts): wykorzystany, zaplanowany i ile zostało z limitu. Stuknięcie = terminy.
export const leaveNum = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');
export const leaveDaysTxt = (n: number) => `${leaveNum(n)} ${Number.isInteger(n) ? plural(n, 'dzień', 'dni', 'dni') : plural(2, 'dzień', 'dni', 'dni')}`;
const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(DATE_LOCALE, { day: 'numeric', month: 'short' });
const range = (a: string, b: string) => (a === b ? day(a) : a.slice(0, 7) === b.slice(0, 7) ? `${Number(a.slice(8, 10))}–${day(b)}` : `${day(a)} – ${day(b)}`);

export default function LeaveCard({ year, data, limit, today, onAdd }: { year: string; data: LeaveYear; limit?: number; today: string; onAdd: () => void }) {
  const s = makeS();
  const [open, setOpen] = useState(false);
  const total = limit || data.used + data.planned || 1;
  const w = (n: number) => `${Math.min(100, (n / total) * 100)}%` as const;
  const over = data.left != null && data.left < 0;
  const info = [data.planned > 0 ? `zaplanowane ${leaveNum(data.planned)}` : '', data.left == null ? '' : over ? `${leaveDaysTxt(-data.left)} ponad limit` : `zostaje ${leaveNum(data.left)}`].filter(Boolean);
  return (
    <View style={s.card}>
      <View style={s.head}>
        <Text style={s.label}>{`Urlop w ${year}`}</Text>
        <TouchableOpacity style={s.add} onPress={() => { haptic.tap(); onAdd(); }} hitSlop={6} accessibilityLabel="Dodaj urlop"><Plus size={16} color={colors.text.secondary} /></TouchableOpacity>
      </View>
      <TouchableOpacity activeOpacity={0.7} disabled={!data.periods.length} onPress={() => { haptic.tap(); setOpen((v) => !v); }} accessibilityLabel="Terminy urlopu">
        <View style={s.line}>
          <Text style={s.num}>{leaveNum(data.used)}<Text style={s.of}>{limit ? ` z ${leaveDaysTxt(limit)}` : ` ${leaveDaysTxt(data.used).split(' ')[1]}`}</Text></Text>
          <View style={{ flex: 1, minWidth: 0 }}>{info.map((t, i) => <Text key={t} style={[s.info, over && i === info.length - 1 && { color: colors.accent.redTxt }]} numberOfLines={1}>{t}</Text>)}</View>
          {data.periods.length ? (open ? <ChevronUp size={15} color={colors.text.muted} /> : <ChevronDown size={15} color={colors.text.muted} />) : null}
        </View>
        {limit ? (
          <View style={s.track}>
            <View style={[s.used, { width: w(data.used) }]} />
            <View style={[s.plan, { width: w(data.planned) }]} />
          </View>
        ) : null}
      </TouchableOpacity>
      {open && data.periods.map((p) => (
        <View key={p.id} style={s.row}>
          <Text style={[s.when, p.to <= today && { color: colors.text.muted }]}>{range(p.from, p.to)}</Text>
          {p.paid ? null : <Text style={s.info}>bezpłatny</Text>}
          <Text style={s.days}>{leaveDaysTxt(p.days)}</Text>
        </View>
      ))}
    </View>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  card: { backgroundColor: c.bg.card, borderRadius: radius.lg, padding: spacing[4], marginBottom: spacing[3] },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  add: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: c.ui.in, marginVertical: -6 },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], marginTop: spacing[2] },
  num: { fontSize: 24, fontFamily: 'Inter_900Black', color: c.text.bright, fontVariant: ['tabular-nums'] },
  of: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.muted },
  info: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.text.secondary, textAlign: 'right' },
  track: { flexDirection: 'row', height: 10, borderRadius: 5, backgroundColor: c.bg.primary, overflow: 'hidden', marginTop: spacing[2] },
  used: { height: 10, backgroundColor: c.text.bright },
  plan: { height: 10, backgroundColor: c.text.muted },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], borderTopWidth: 1, borderTopColor: c.ui.line, minHeight: 34, paddingTop: spacing[2], marginTop: spacing[2] },
  when: { flex: 1, fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  days: { fontSize: 12, fontFamily: 'Inter_800ExtraBold', color: c.text.secondary },
}));
