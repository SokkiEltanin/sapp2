import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { haptic } from '@/utils/haptics';
import { groupDigits } from '@/utils/padEntry';
import { focusPad } from '@/components/design/systemPad';

/**
 * Pole liczbowe do `NumPad` (2026-12-25, wyjęte z FuelSheet): nazwa + dopisek po lewej, duża liczba po prawej.
 * `prefix` = cyfry dopisane przez appkę (przygaszone, przebieg z końcówki), `selected` = wartość do zastąpienia
 * (podświetlona jak zaznaczony tekst: cyfra zaczyna od nowa, ⌫ poprawia końcówkę).
 */
export default function PadField({ label, note, bad, text, prefix = '', unit, on, selected, placeholder, onPress }: {
  label: string; note?: string | null; bad?: boolean; text: string; prefix?: string; unit: string;
  on: boolean; selected?: boolean; placeholder?: string; onPress: () => void;
}) {
  const s = makeS();
  const full = groupDigits(prefix + text);
  // ile znaków z przodu to dopisek appki: reszta (cyfry usera + spacje między nimi) jest jasna
  let cut = full.length;
  for (let left = text.length; left > 0; cut--) if (full[cut - 1] !== ' ') left--;
  return (
    <TouchableOpacity style={[s.field, on && s.fieldOn]} onPress={() => { haptic.select(); onPress(); focusPad(); }} activeOpacity={0.8}
      accessibilityLabel={`${label}: ${full || 'puste'}`} accessibilityState={{ selected: on }}>
      <View style={s.left}>
        <Text style={[s.label, on && { color: colors.text.primary }]}>{label}</Text>
        {note ? <Text style={[s.note, bad && { color: colors.accent.redTxt }]} numberOfLines={2}>{note}</Text> : null}
      </View>
      <View style={s.right}>
        <Text style={[s.val, on && selected && !!text && s.sel]} numberOfLines={1}>
          {prefix ? <Text style={{ color: colors.text.muted }}>{full.slice(0, cut)}</Text> : null}{prefix ? full.slice(cut) : full}
          {!full && !on && placeholder ? <Text style={{ color: colors.text.muted }}>{placeholder}</Text> : null}
        </Text>
        {on && !(selected && text) ? <View style={s.caret} /> : null}
        <Text style={s.unit} numberOfLines={1}>{unit}</Text>
      </View>
    </TouchableOpacity>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  field: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], minHeight: 58, paddingHorizontal: spacing[3], paddingVertical: 8, borderRadius: radius.md, backgroundColor: c.ui.in, borderWidth: 1.5, borderColor: 'transparent' },
  fieldOn: { backgroundColor: c.ui.in2, borderColor: c.ui.dim },
  left: { flex: 1, gap: 2 },
  label: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  note: { fontSize: 12, lineHeight: 14, fontFamily: 'Inter_600SemiBold', color: c.text.muted },
  right: { flexDirection: 'row', alignItems: 'center' },
  val: { fontSize: 24, fontFamily: 'Inter_900Black', color: c.text.primary, fontVariant: ['tabular-nums'], borderRadius: 4 },
  sel: { backgroundColor: c.ui.dim },
  unit: { minWidth: 24, marginLeft: 6, fontSize: 13, fontFamily: 'Inter_800ExtraBold', color: c.text.muted },
  caret: { width: 2, height: 24, marginLeft: 2, borderRadius: 1, backgroundColor: c.text.bright },
}));
