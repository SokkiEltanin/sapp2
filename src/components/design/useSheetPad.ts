import { useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, TextInput } from 'react-native';
import { padPress, type PadKey } from '@/utils/padEntry';
import { focusPad, onPadBlur, padInputFocused, systemPadOn } from '@/components/design/systemPad';

/** Z pola tekstowego na liczbę: nasza klawiatura → schowaj systemową; systemowa → tylko przenieś fokus. */
export function leaveText() { if (systemPadOn()) focusPad(); else Keyboard.dismiss(); }

/** Wejście w pole tekstowe (telefon: systemowa klawiatura, web: fokus) — klawiatura arkusza ma się wtedy schować. */
export function useTextFocus(visible: boolean, onText: () => void) {
  const cb = useRef(onText);
  cb.current = onText;
  useEffect(() => {
    if (!visible) return;
    if (Platform.OS === 'web') {
      const f = (e: FocusEvent) => { if (!padInputFocused() && /^(INPUT|TEXTAREA)$/.test((e.target as HTMLElement)?.tagName ?? '')) cb.current(); };
      document.addEventListener('focusin', f);
      return () => document.removeEventListener('focusin', f);
    }
    const show = Keyboard.addListener('keyboardDidShow', () => { if (!padInputFocused()) cb.current(); });
    if (!systemPadOn()) return () => show.remove();
    // Zwykła klawiatura: liczba jest „otwarta”, póki klawiatura pisze do niej — przejście do innego pola albo schowanie
    // klawiatury ją zamyka (kolejne stuknięcie liczby otwiera ponownie).
    const hide = Keyboard.addListener('keyboardDidHide', () => { setTimeout(() => { if (!Keyboard.isVisible()) cb.current(); }, 400); });
    const off = onPadBlur(() => { setTimeout(() => { if (!padInputFocused() && TextInput.State.currentlyFocusedInput()) cb.current(); }, 60); });
    return () => { show.remove(); hide.remove(); off(); };
  }, [visible]);
}

/**
 * `NumPad` w formularzu, gdzie obok kwoty są pola tekstowe (2026-12-25: nowy wydatek, stała opłata). Wejście w pole
 * tekstowe chowa klawiaturę arkusza na rzecz systemowej, `open()` odwrotnie. `start` = otwórz okno od razu na kwocie.
 */
export function useSheetPad({ visible, start, setText, decimals = 2, maxInt = 7 }: {
  visible: boolean; start: boolean; setText: (fn: (t: string) => string) => void; decimals?: number; maxInt?: number;
}) {
  const [on, setOn] = useState(false);
  const [fresh, setFresh] = useState(true);
  useEffect(() => { setOn(visible && start); setFresh(true); }, [visible, start]);
  useTextFocus(visible, () => setOn(false));
  return {
    on, fresh,
    open: () => { leaveText(); setFresh(true); setOn(true); },
    press: (k: PadKey) => { setText((t) => padPress(t.replace('.', ','), k, { decimals, maxInt, fresh })); setFresh(false); },
    hide: () => setOn(false),
    clear: () => setText(() => ''),
    paste: { decimals, maxInt, set: (v: string) => { setText(() => v); setFresh(true); } },
  };
}
