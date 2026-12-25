import { useEffect, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { Keyboard, Text, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing, radius, themedStyles } from '@/theme';
import { haptic } from '@/utils/haptics';
import NumPad from '@/components/design/NumPad';
import PadField from '@/components/design/PadField';
import { useTextFocus } from '@/components/design/useSheetPad';
import { padPress, resolveOdometer } from '@/utils/padEntry';

/**
 * Formularz z kilkoma liczbami między polami tekstowymi (2026-12-25: praca przy aucie, olej, OC, przegląd, część,
 * ustawienia pracy). Stuknięta liczba otwiera `NumPad` w stopce arkusza, a nad klawiszami widać, co się wpisuje —
 * pole w formularzu może być wtedy przewinięte. Pole tekstowe chowa klawiaturę arkusza na rzecz systemowej.
 */
export interface PadFormField {
  label: string; unit: string; text: string; set: Dispatch<SetStateAction<string>>;
  decimals?: number; maxInt?: number;
  /** przebieg: wystarczy końcówka, reszta dopisuje się z ostatniego odczytu */
  lastKm?: number | null;
  note?: string | null; bad?: boolean;
  hints?: { v: number; l: string }[];
}

export function usePadForm<K extends string>(visible: boolean, fields: Record<K, PadFormField>) {
  const [key, setKey] = useState<K | null>(null);
  const [fresh, setFresh] = useState(true);
  useEffect(() => { setKey(null); }, [visible]);
  useTextFocus(visible, () => setKey(null));
  const f = key ? fields[key] : null;
  const close = () => setKey(null);
  const bar: ReactNode = f ? <PadBar f={f} fresh={fresh} setFresh={setFresh} onDone={close} /> : null;
  return { active: key, bar, close, open: (k: K) => { Keyboard.dismiss(); setFresh(true); setKey(k); } };
}

function PadBar({ f, fresh, setFresh, onDone }: { f: PadFormField; fresh: boolean; setFresh: (v: boolean) => void; onDone: () => void }) {
  const s = makeS();
  const odo = f.lastKm !== undefined ? resolveOdometer(f.text, f.lastKm) : null;
  const decimals = f.decimals ?? 0;
  return (
    <>
      <PadField label={f.label} note={f.note} bad={f.bad} text={f.text} prefix={odo?.prefix} unit={f.unit} on selected={fresh} onPress={() => setFresh(true)} />
      {f.hints && (
        <View style={s.hints}>
          {f.hints.map((h) => {
            const on = f.text === String(h.v);
            return (
              <TouchableOpacity key={h.v} style={[s.hint, on && s.hintOn]} activeOpacity={0.8} onPress={() => { haptic.select(); f.set(String(h.v)); setFresh(true); }}>
                <Text style={[s.hintTxt, on && s.hintTxtOn]}>{h.l}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
      <NumPad comma={decimals > 0} onEnter={onDone} onClear={() => f.set('')}
        onKey={(k) => { f.set((t) => padPress(t, k, { decimals, maxInt: f.maxInt ?? 6, fresh })); setFresh(false); }} />
    </>
  );
}

/** Stopka takiego formularza: klawiatura (gdy otwarta) + „Gotowe” + zapis. Bez `onSave` (zapis na bieżąco) samo „Gotowe”. */
export function PadFooter({ pad, label, valid, onSave }: { pad: { bar: ReactNode; close: () => void }; label?: string; valid?: boolean; onSave?: () => void }) {
  const s = makeS();
  if (!onSave) return (
    <View style={{ gap: spacing[2] }}>
      {pad.bar}
      <TouchableOpacity style={s.saveOne} onPress={() => { haptic.tap(); pad.close(); }} activeOpacity={0.8}><Text style={s.saveTxt}>Gotowe</Text></TouchableOpacity>
    </View>
  );
  return (
    <View style={{ gap: spacing[2] }}>
      {pad.bar}
      <View style={{ flexDirection: 'row', gap: spacing[2] }}>
        {pad.bar ? (
          <TouchableOpacity style={s.done} onPress={() => { haptic.tap(); pad.close(); }} activeOpacity={0.8} accessibilityLabel="Schowaj klawiaturę">
            <Text style={s.doneTxt}>Gotowe</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity style={[s.save, !valid && { opacity: 0.4 }]} onPress={onSave} disabled={!valid} activeOpacity={0.8}>
          <Check size={16} color={colors.bg.primary} />
          <Text style={s.saveTxt} numberOfLines={1}>{label}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  hints: { flexDirection: 'row', gap: 6 },
  hint: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: radius.md, backgroundColor: c.ui.in },
  hintOn: { backgroundColor: c.text.bright },
  hintTxt: { fontSize: 12.5, fontFamily: 'Inter_700Bold', color: c.text.secondary },
  hintTxtOn: { color: c.bg.primary },
  done: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing[4], borderRadius: radius.md, backgroundColor: c.ui.in },
  doneTxt: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text.primary },
  save: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: c.text.bright, borderRadius: radius.md, paddingVertical: spacing[3] },
  saveOne: { alignItems: 'center', backgroundColor: c.text.bright, borderRadius: radius.md, paddingVertical: spacing[3] },
  saveTxt: { fontSize: 13, fontFamily: 'Inter_900Black', color: c.bg.primary },
}));
