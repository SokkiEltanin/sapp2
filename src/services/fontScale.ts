import AsyncStorage from '@react-native-async-storage/async-storage';
import { Dimensions, Platform } from 'react-native';

// Zmiana wielkości czcionki w systemie (2027-01-02, emulator): Android tworzy okno od nowa, ale pamięć zmierzonych tekstów
// zostaje ze starą skalą i napisy się ucinają („100” zamiast „100%”). Remont drzewa nie pomaga, dopiero start od nowa.
// Skala z chwili startu JS, nie z montażu ekranu: drzewo montuje się już z nową i niczego by nie zauważyło.
let boot = Dimensions.get('window').fontScale;
const KEY = 'cache-font-reload', AGAIN_MS = 60_000;

/** Ta sama skala drugi raz w ciągu minuty = start od nowa nic nie dał, więc nie próbuj w kółko. */
export const worthReload = (saved: string | null, scale: number, now: number): boolean => {
  const [s, at] = (saved ?? '').split('@').map(Number);
  return !(s === scale && now - at < AGAIN_MS);
};

/** Wołać przy montażu korzenia i przy każdej zmianie wymiarów. Zwraca, czy skala jest inna niż przy starcie. */
export function checkFontScale(): boolean {
  const scale = Dimensions.get('window').fontScale;
  if (Platform.OS === 'web' || scale === boot) return false;
  boot = scale;
  (async () => {
    if (!worthReload(await AsyncStorage.getItem(KEY).catch(() => null), scale, Date.now())) return;
    await AsyncStorage.setItem(KEY, `${scale}@${Date.now()}`);
    (await import('./appUpdate')).applyOtaUpdate();
  })().catch(() => {});
  return true;
}
