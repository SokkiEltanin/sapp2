import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useNumPadStore } from '@/store/numPadStore';
import { clipNumber } from '@/utils/padEntry';

/** Pole, do którego klawiatura może wkleić liczbę ze schowka. */
export interface PadPaste { decimals: number; maxInt: number; set: (text: string) => void }

/** Użyty albo odrzucony schowek; zapomniany po wyjściu z appki (tam user kopiuje następny). Tylko w pamięci. */
let used: string | null = null;

/** Web: przeglądarka pyta o schowek przy odczycie, więc czytamy tylko z wydaną już zgodą (bez niej działa Ctrl+V). */
async function readClip(): Promise<string> {
  try {
    if (Platform.OS === 'web') {
      const p = await navigator.permissions?.query({ name: 'clipboard-read' as PermissionName });
      if (p?.state !== 'granted') return '';
    }
    return await Clipboard.getStringAsync();
  } catch { return ''; }
}

/**
 * Liczba ze schowka nad klawiaturą (2026-12-27, user: „jak na swojej klawiaturze”). Czytana przy otwarciu klawiatury
 * i po powrocie do appki — skopiowanie w banku i powrót wystarcza. Nigdzie nie zapisywana.
 */
export function usePadClip(paste: PadPaste | undefined) {
  const on = useNumPadStore((st) => st.clip);
  const [raw, setRaw] = useState('');
  const active = on && !!paste;
  useEffect(() => {
    if (!active) return;
    let live = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    // Android oddaje schowek dopiero oknu z fokusem, a arkusz dostaje go chwilę po otwarciu — stąd druga próba.
    const look = () => {
      const go = (again: boolean) => readClip().then((t) => { if (!live) return; if (t || !again) setRaw(t); else timers.push(setTimeout(() => { void go(false); }, 500)); });
      timers.push(setTimeout(() => { void go(true); }, 80));
    };
    look();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') look(); else if (s === 'background') used = null; });
    return () => { live = false; timers.forEach(clearTimeout); sub.remove(); };
  }, [active]);
  const hide = useCallback(() => { used = raw; setRaw(''); }, [raw]);
  const clip = active && raw && raw !== used ? clipNumber(raw, paste!) : null;
  return { clip, hide };
}
