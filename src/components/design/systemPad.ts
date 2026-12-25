import { Keyboard, Platform, TextInput } from 'react-native';
import { useNumPadStore } from '@/store/numPadStore';
import type { PadKey } from '@/utils/padEntry';

// Zwykła klawiatura telefonu zamiast naszej (Ustawienia → Wygląd → Klawiatura do liczb). `NumPad` nie rysuje wtedy
// klawiszy, tylko trzyma niewidoczne pole z klawiaturą liczbową i oddaje te same klawisze (`PadKey`) — formularze
// (NumPadSheet, useSheetPad, usePadForm, FuelSheet…) o niczym nie wiedzą. Na webie zawsze nasza.
export const systemPadOn = () => Platform.OS !== 'web' && useNumPadStore.getState().mode === 'system';

let input: TextInput | null = null;
const blurCbs = new Set<() => void>();
export const setPadInput = (el: TextInput | null) => { input = el; };
export const padInputFocused = () => !!input?.isFocused();
export const onPadBlur = (cb: () => void) => { blurCbs.add(cb); return () => { blurCbs.delete(cb); }; };
export const padBlurred = () => blurCbs.forEach((cb) => cb());

/** Pokaż klawiaturę dla otwartego pola liczbowego (też po schowaniu jej „wstecz”: pole ma wtedy dalej fokus). */
export function focusPad() {
  if (!systemPadOn()) return;
  setTimeout(() => {
    if (!input) return;
    if (input.isFocused() && !Keyboard.isVisible()) input.blur();
    setTimeout(() => input?.focus(), 30);
  }, 30);
}

/** Klawisz z systemowej klawiatury → nasz. null = nie dotyczy (Enter, litery). */
export function padKeyOf(key: string): PadKey | null {
  if (key === 'Backspace') return 'back';
  if (key === '.' || key === ',') return ',';
  return /^[0-9]$/.test(key) ? (key as PadKey) : null;
}
