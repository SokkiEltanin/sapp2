import { useEffect, useRef, useState } from 'react';
import { Keyboard, Platform } from 'react-native';
import { padPress, type PadKey } from '@/utils/padEntry';

/** Wejście w pole tekstowe (telefon: systemowa klawiatura, web: fokus) — klawiatura arkusza ma się wtedy schować. */
export function useTextFocus(visible: boolean, onText: () => void) {
  const cb = useRef(onText);
  cb.current = onText;
  useEffect(() => {
    if (!visible) return;
    if (Platform.OS === 'web') {
      const f = (e: FocusEvent) => { if (/^(INPUT|TEXTAREA)$/.test((e.target as HTMLElement)?.tagName ?? '')) cb.current(); };
      document.addEventListener('focusin', f);
      return () => document.removeEventListener('focusin', f);
    }
    const sub = Keyboard.addListener('keyboardDidShow', () => cb.current());
    return () => sub.remove();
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
    open: () => { Keyboard.dismiss(); setFresh(true); setOn(true); },
    press: (k: PadKey) => { setText((t) => padPress(t.replace('.', ','), k, { decimals, maxInt, fresh })); setFresh(false); },
    clear: () => setText(() => ''),
  };
}
