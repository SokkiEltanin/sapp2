import { useEffect, useRef } from 'react';
import { Dimensions, TextInput, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollView } from 'react-native';
import { useKeyboardHeight } from './useKeyboardHeight';
import { overlapAboveKeyboard } from '@/utils/keyboardOverlap';

// Pole na pełnym ekranie (nie w sheecie) nisko na liście (2026-12-15): przy edge-to-edge okno się nie kurczy,
// więc klawiatura zasłania pole, a ScrollView „myśli”, że jest widoczne. Hook dokłada pod treścią miejsce
// = wysokość klawiatury i po jej pokazaniu przewija tak, żeby aktywne pole było nad nią.
// Użycie: const ks = useKeyboardScroll(); <ScrollView ref={ks.ref} onScroll={ks.onScroll} scrollEventThrottle={16}
//   contentContainerStyle={[s.scroll, { paddingBottom: base + ks.kb }]}>

export function useKeyboardScroll() {
  const kb = useKeyboardHeight();
  const ref = useRef<ScrollView>(null);
  const y = useRef(0);
  useEffect(() => {
    if (!kb) return;
    const input = TextInput.State.currentlyFocusedInput?.() as unknown as { measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void } | null;
    input?.measureInWindow?.((_x, iy, _w, ih) => {
      const over = overlapAboveKeyboard(iy, ih, Dimensions.get('window').height, kb);
      if (over > 0) ref.current?.scrollTo({ y: y.current + over, animated: true });
    });
  }, [kb]);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => { y.current = e.nativeEvent.contentOffset.y; };
  return { ref, kb, onScroll };
}
