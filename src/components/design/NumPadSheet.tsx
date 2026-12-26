import { useEffect, useState, type ReactNode } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Check } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import AppBottomSheet from '@/components/design/AppBottomSheet';
import NumPad from '@/components/design/NumPad';
import PadField from '@/components/design/PadField';
import { padPress, padValue, padText, resolveOdometer } from '@/utils/padEntry';

/**
 * Arkusz „wpisz jedną liczbę” (2026-12-25, user o klawiaturze z tankowania: „zarąbista, bo nie musi się wysuwać”).
 * Jedno pole + klawiatura + Zapisz: licznik auta, saldo. `lastKm` włącza wpisywanie końcówki przebiegu.
 * `check` = dopisek pod nazwą pola; `block` nie pozwala zapisać, `warn` pyta „Zapisz mimo to”.
 */
export default function NumPadSheet({ visible, onClose, title, hint, label, unit, decimals = 0, maxInt = 6, initial, lastKm, check, onSave, children }: {
  visible: boolean; onClose: () => void; title: string; hint?: string; label: string; unit: string;
  decimals?: number; maxInt?: number; initial?: number | null; lastKm?: number | null;
  check?: (value: number | null) => { text?: string | null; block?: boolean; warn?: boolean };
  onSave: (value: number) => void; children?: ReactNode;
}) {
  const s = makeS();
  const [text, setText] = useState('');
  const [fresh, setFresh] = useState(true);
  const [open, setOpen] = useState(true);
  useEffect(() => { if (visible) { setText(padText(initial, decimals)); setFresh(true); setOpen(true); } }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  const odo = lastKm !== undefined ? resolveOdometer(text, lastKm) : null;
  const value = odo ? odo.km : padValue(text);
  const info = check?.(value) ?? {};
  const ok = value != null && !info.block;
  const save = () => { if (ok) onSave(value!); };
  const footer = (
    <View style={{ gap: spacing[2] }}>
      {open && <NumPad onHide={() => setOpen(false)} comma={decimals > 0} onEnter={save} onClear={() => setText('')}
        onKey={(k) => { setText((t) => padPress(t, k, { decimals, maxInt, fresh })); setFresh(false); }} />}
      <TouchableOpacity style={[s.save, info.warn && s.saveWarn, !ok && { opacity: 0.4 }]} onPress={save} disabled={!ok} activeOpacity={0.8}>
        <Check size={16} color={info.warn ? colors.text.primary : colors.bg.primary} />
        <Text style={[s.saveTxt, info.warn && { color: colors.text.primary }]}>{info.warn ? 'Zapisz mimo to' : 'Zapisz'}</Text>
      </TouchableOpacity>
    </View>
  );
  return (
    <AppBottomSheet visible={visible} onClose={onClose} footer={footer} maxHeightRatio={0.92}>
      <Text style={s.title}>{title}</Text>
      {hint ? <Text style={s.hint}>{hint}</Text> : null}
      <View style={{ marginTop: spacing[3] }}>
        <PadField label={label} note={info.text} bad={info.block || info.warn} text={text} prefix={odo?.prefix} unit={unit} on={open} selected={fresh} onPress={() => { setFresh(true); setOpen(true); }} />
      </View>
      {children}
    </AppBottomSheet>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  title: { fontSize: 17, fontFamily: 'Inter_900Black', color: c.text.primary },
  hint: { fontSize: 11.5, lineHeight: 16, fontFamily: 'Inter_500Medium', color: c.text.muted, marginTop: 4 },
  save: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: c.text.bright, borderRadius: radius.md, paddingVertical: spacing[3] },
  saveWarn: { backgroundColor: c.ui.in2 },
  saveTxt: { fontSize: 13, fontFamily: 'Inter_900Black', color: c.bg.primary },
}));
