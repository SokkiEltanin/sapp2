import { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Pressable, Platform, TextInput } from 'react-native';
import { ChevronDown, Delete } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { radius, themedStyles } from '@/theme';
import { haptic } from '@/utils/haptics';
import type { PadKey } from '@/utils/padEntry';
import { useNumPadStore } from '@/store/numPadStore';
import { focusPad, padBlurred, padKeyOf, setPadInput } from '@/components/design/systemPad';

// Klawiatura liczbowa w arkuszu (2026-12-25, user o tankowaniu: „żeby szybciej po prostu wpisał na klawiaturze”).
// Jest od razu, nie zasłania pól i nie przesuwa arkusza, w odróżnieniu od systemowej. Logika: utils/padEntry.ts.
const KEYS: PadKey[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'back'];

interface Props {
  onKey: (k: PadKey) => void;
  onClear: () => void;      // przytrzymanie ⌫
  onEnter?: () => void;     // Enter z prawdziwej klawiatury (wersja webowa)
  comma?: boolean;
  /** Klawisz ⌄ w lewym dolnym rogu (2026-12-26, user: „jak przypadkiem otworzysz”): schowaj, pole otworzy ponownie. */
  onHide?: () => void;
}

export default function NumPad(p: Props) {
  const system = useNumPadStore((st) => st.mode === 'system') && Platform.OS !== 'web';
  return system ? <SystemPad {...p} /> : <OwnPad {...p} />;
}

/** Zwykła klawiatura telefonu: niewidoczne pole, z którego bierzemy same klawisze (components/design/systemPad.ts). */
function SystemPad({ onKey, onEnter, comma = true }: Props) {
  const len = useRef(16);
  const el = useRef<TextInput | null>(null);
  useEffect(() => { focusPad(); const t = setTimeout(focusPad, 600); return () => { clearTimeout(t); setPadInput(null); }; }, []);
  return (
    // zapas zer: ⌫ ma co kasować, więc każda klawiatura zgłasza klawisz także przy pustej liczbie
    <TextInput ref={(r) => { el.current = r; if (r) setPadInput(r); }} onChangeText={(t) => { len.current = t.length; }}
      onFocus={() => el.current?.setSelection?.(len.current, len.current)} defaultValue="0000000000000000" keyboardType="decimal-pad" caretHidden
      autoCorrect={false} returnKeyType="done" submitBehavior="submit" onSubmitEditing={() => onEnter?.()} onBlur={padBlurred}
      onKeyPress={(e) => { const k = padKeyOf(e.nativeEvent.key); if (k && (k !== ',' || comma)) onKey(k); }}
      importantForAccessibility="no" style={{ position: 'absolute', width: 1, height: 1, padding: 0, opacity: 0 }} />
  );
}

function OwnPad({ onKey, onClear, onEnter, comma = true, onHide }: Props) {
  const s = makeS();
  const grid = useRef<View>(null);
  const cb = useRef({ onKey, onEnter });
  cb.current = { onKey, onEnter };
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    // Fokus z myszy (klik w pole „Kwota”) nie zabiera Entera — tylko ten z Taba (2026-12-27).
    let tabbed = false;
    const pointer = () => { tabbed = false; };
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Tab') tabbed = true;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key === 'Backspace' ? 'back' : e.key === '.' ? ',' : e.key;
      if (k === 'Enter') {
        // Tab doszedł do przycisku w arkuszu („Zapisz”) → Enter go naciska; klawisze samej klawiatury i tło arkusza nie.
        const el = document.activeElement as HTMLElement | null;
        const pad = grid.current as unknown as HTMLElement | null;
        if (tabbed && el && el.tabIndex === 0 && el.closest('[aria-modal="true"]') && !pad?.contains(el) && (el.textContent || el.getAttribute('aria-label'))) return;
        e.preventDefault(); e.stopPropagation(); cb.current.onEnter?.(); return; }
      if ((KEYS as string[]).includes(k)) { e.preventDefault(); e.stopPropagation(); cb.current.onKey(k as PadKey); }
    };
    // capture: tło arkusza ma fokus i Enter zamykał okno bez zapisu
    window.addEventListener('keydown', down, true);
    window.addEventListener('pointerdown', pointer, true);
    return () => { window.removeEventListener('keydown', down, true); window.removeEventListener('pointerdown', pointer, true); };
  }, []);
  return (
    <View ref={grid} style={s.grid}>
      {[0, 3, 6, 9].map((r) => (
        <View key={r} style={s.row}>
          {KEYS.slice(r, r + 3).map((k) => {
            const off = k === ',' && !comma;
            // lewy dolny róg: ⌄ i przecinek dzielą jedno pole, więc 0 i ⌫ zostają na swoich miejscach
            if (k === ',' && onHide) return (
              <View key={k} style={s.split}>
                <Pressable onPress={() => { haptic.tap(); onHide(); }} style={({ pressed }) => [s.key, s.keyHide, pressed && s.keyDown]}
                  accessibilityRole="button" accessibilityLabel="Schowaj klawiaturę">
                  <ChevronDown size={20} color={colors.text.secondary} />
                </Pressable>
                {comma ? (
                  <Pressable {...(Platform.OS === 'web' ? ({ delayPressIn: 0 } as object) : {})} onPressIn={() => { haptic.key(); onKey(','); }}
                    style={({ pressed }) => [s.key, pressed && s.keyDown]} accessibilityRole="button" accessibilityLabel="Przecinek">
                    <Text style={s.txt}>,</Text>
                  </Pressable>
                ) : null}
              </View>
            );
            // web: domyślna zwłoka 50 ms gubi szybkie stuknięcia (onPressIn nie zdąży) → 0
            return (
              <Pressable key={k} {...(Platform.OS === 'web' ? ({ delayPressIn: 0 } as object) : {})} disabled={off} onPressIn={() => { haptic.key(); onKey(k); }}
                onLongPress={k === 'back' ? () => { haptic.longPress(); onClear(); } : undefined}
                style={({ pressed }) => [s.key, pressed && s.keyDown, off && s.keyOff]}
                accessibilityRole="button" accessibilityLabel={k === 'back' ? 'Skasuj cyfrę' : k === ',' ? 'Przecinek' : k}>
                {k === 'back' ? <Delete size={20} color={colors.text.secondary} /> : <Text style={s.txt}>{off ? '' : k}</Text>}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const makeS = themedStyles((c) => StyleSheet.create({
  // jaśniejszy panel (2026-12-26, user: „lekko jaśniejsze tło pod nią”): klawiatura odcina się od formularza
  grid: { gap: 6, padding: 6, marginHorizontal: -6, borderRadius: radius.lg, backgroundColor: c.ui.in2 },
  split: { flex: 1, flexDirection: 'row', gap: 6 },
  row: { flexDirection: 'row', gap: 6 },
  key: { flex: 1, height: 44, borderRadius: radius.md, backgroundColor: c.ui.key, alignItems: 'center', justifyContent: 'center' },
  keyHide: { backgroundColor: 'transparent' },
  keyDown: { backgroundColor: c.ui.dim },
  keyOff: { backgroundColor: 'transparent' },
  txt: { fontSize: 20, fontFamily: 'Inter_700Bold', color: c.text.primary, fontVariant: ['tabular-nums'] },
}));
