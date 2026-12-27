import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { haptic } from '@/utils/haptics';

/** „Anuluj” w stopce formularza — zawsze z lewej, ten sam wygląd wszędzie. */
export function CancelButton({ onPress }: { onPress: () => void }) {
  const s = makeS();
  return (
    <TouchableOpacity style={s.cancel} onPress={() => { haptic.tap(); onPress(); }} activeOpacity={0.8} accessibilityRole="button">
      <Text style={s.cancelTxt}>Anuluj</Text>
    </TouchableOpacity>
  );
}

/**
 * Stopka każdego formularza (2026-12-27): „Anuluj” + „Zapisz”. Dotąd raz „Dodaj”, raz „Zapisz”, a zamiast „Anuluj” bywał
 * krzyżyk albo nic. `miss` = czego brakuje (zamiast „Zapisz”, przycisk wyłączony); `warn` = „Zapisz mimo to”;
 * `left` = kosz przy edycji; `above` = klawiatura appki nad przyciskami.
 */
export default function FormFooter({ onCancel, onSave, ok = true, miss, warn, busy, label = 'Zapisz', left, above }: {
  onCancel: () => void; onSave: () => void; ok?: boolean; miss?: string | null; warn?: boolean; busy?: boolean; label?: string;
  left?: ReactNode; above?: ReactNode;
}) {
  const s = makeS();
  const on = ok && !busy;
  const fg = !ok ? colors.text.secondary : warn ? colors.text.primary : colors.bg.primary;
  const row = (
    <View style={s.row}>
      {left}
      <CancelButton onPress={onCancel} />
      <TouchableOpacity style={[s.save, (!ok || warn) && s.saveOff, busy && { opacity: 0.6 }]} onPress={onSave} disabled={!on} activeOpacity={0.8}
        accessibilityRole="button" accessibilityState={{ disabled: !on }}>
        {busy ? <ActivityIndicator size="small" color={fg} /> : ok && <Check size={16} color={fg} />}
        <Text style={[s.saveTxt, { color: fg }]} numberOfLines={1}>{!ok ? miss ?? label : warn ? 'Zapisz mimo to' : label}</Text>
      </TouchableOpacity>
    </View>
  );
  return above ? <View style={s.col}>{above}{row}</View> : row;
}

const makeS = themedStyles((c) => StyleSheet.create({
  col: { gap: spacing[2] },
  row: { flexDirection: 'row', alignItems: 'stretch', gap: spacing[2] },
  cancel: { minHeight: 46, paddingHorizontal: spacing[4], borderRadius: radius.md, backgroundColor: c.ui.in, alignItems: 'center', justifyContent: 'center' },
  cancelTxt: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  save: { flex: 1, minHeight: 46, paddingHorizontal: spacing[2], flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: radius.md, backgroundColor: c.text.bright },
  saveOff: { backgroundColor: c.ui.in2 },
  saveTxt: { fontSize: 14, fontFamily: 'Inter_900Black', flexShrink: 1 },
}));
