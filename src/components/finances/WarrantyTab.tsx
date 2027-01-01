import { useEffect, useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { tidyWarrantyPhotos } from '@/services/warrantyPhotos';
import type { Warranty } from '@/types/warranty';
import { todayISO } from '@/utils/date';
import { toDisplayDate } from '@/utils/dateInput';
import { haptic } from '@/utils/haptics';
import { zl } from '@/utils/money';
import { activeDeadlines, isSoon, leftText, sortWarranties } from '@/utils/warranty';

/** Zakładka „gwarancje” w Produktach: od najbliższego terminu, skończone na dole. */
export default function WarrantyTab({ items, query, onOpen }: { items: Warranty[]; query: string; onOpen: (w: Warranty) => void }) {
  const s = makeS();
  const today = todayISO(), q = query.trim().toLowerCase();
  const { active, ended } = useMemo(() => sortWarranties(items.filter((w) => !q || `${w.name} ${w.store ?? ''}`.toLowerCase().includes(q)), today), [items, q, today]);
  useEffect(() => { void tidyWarrantyPhotos(items.map((w) => w.id)); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!active.length && !ended.length) {
    return <Text style={s.empty}>{q ? 'Nic nie znaleziono.' : 'Dodaj rzecz, a appka przypomni przed końcem gwarancji i zwrotu. Możesz też zacząć od wydatku: „+ gwarancja” pod „Więcej”.'}</Text>;
  }
  return (
    <>
      {active.map((w) => (
        <TouchableOpacity key={w.id} style={s.card} activeOpacity={0.7} onPress={() => { haptic.tap(); onOpen(w); }}>
          <View style={s.row}>
            <Text style={s.name} numberOfLines={2}>{w.name}</Text>
            {w.price ? <Text style={s.price}>{zl(w.price)}</Text> : null}
          </View>
          {activeDeadlines(w, today).map((d) => (
            <View key={d.kind} style={s.line}>
              <View style={s.row}>
                <Text style={s.sub}>{d.kind === 'return' ? `zwrot do ${toDisplayDate(d.date)}` : `gwarancja do ${toDisplayDate(d.date)}`}</Text>
                <Text style={[s.left, isSoon(d) && { color: colors.accent.orange }]} numberOfLines={1}>{leftText(d, today)}</Text>
              </View>
              <View style={s.track}><View style={[s.fill, { width: `${Math.max(2, d.part * 100)}%` }, isSoon(d) && { backgroundColor: colors.accent.orange }]} /></View>
            </View>
          ))}
        </TouchableOpacity>
      ))}
      {ended.length > 0 && <Text style={s.cap}>Zakończone</Text>}
      {ended.map((w) => (
        <TouchableOpacity key={w.id} style={[s.card, s.old]} activeOpacity={0.7} onPress={() => { haptic.tap(); onOpen(w); }}>
          <Text style={s.oldName} numberOfLines={1}>{w.name}</Text>
          <Text style={s.sub}>{toDisplayDate([w.until, w.returnUntil].filter(Boolean).sort().pop()!)}</Text>
          <ChevronRight size={14} color={colors.text.muted} />
        </TouchableOpacity>
      ))}
    </>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  card: { backgroundColor: c.ui.in, borderRadius: radius.lg, padding: spacing[3], marginBottom: spacing[2], gap: spacing[2] },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing[2] },
  name: { flex: 1, minWidth: 0, fontSize: 14, fontFamily: 'Inter_800ExtraBold', color: c.text.primary },
  price: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text.muted, fontVariant: ['tabular-nums'] },
  line: { gap: 5 },
  sub: { flexShrink: 1, fontSize: 12, fontFamily: 'Inter_500Medium', color: c.text.muted, fontVariant: ['tabular-nums'] },
  left: { flexShrink: 0, fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.primary, fontVariant: ['tabular-nums'] },
  track: { height: 4, borderRadius: 2, backgroundColor: c.ui.in2, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2, backgroundColor: c.text.secondary },
  cap: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.muted, marginTop: spacing[2], marginBottom: spacing[2] },
  old: { minHeight: 48, flexDirection: 'row', alignItems: 'center' },
  oldName: { flex: 1, minWidth: 0, fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  empty: { fontSize: 13, fontFamily: 'Inter_500Medium', color: c.text.muted, textAlign: 'center', paddingVertical: spacing[6], lineHeight: 19 },
}));
