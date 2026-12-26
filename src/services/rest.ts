import { createContext } from 'react';
import { Platform } from 'react-native';
import { create } from 'zustand';

// Odpoczynek animacji (bateria, 2026-12-26): pogoda, monety i auto rysowały 60–120 klatek na sekundę także wtedy, gdy
// zasłaniało je otwarte okno albo telefon tylko leżał z włączonym ekranem. `useActive` (design/pixelAnim) zatrzymuje je,
// gdy (1) nad sceną jest otwarty arkusz, (2) nikt nie dotknął ekranu przez REST_MS. Dotyk wznawia od tego samego miejsca.
// Wyłącznik punktu (2): Ustawienia → Wygląd i język → „Animacje odpoczywają”.
export const REST_MS = 30_000;
export const useRest = create<{ idle: boolean }>(() => ({ idle: false }));

/** Id arkusza, w którym rysuje się scena (0 = główne okno) — scena w samym arkuszu (okno pogody) ma się ruszać. */
export const SheetIdCtx = createContext(0);

let last = Date.now();
let timer: ReturnType<typeof setTimeout> | null = null;
const restMs = () => (globalThis as any).__restTest || REST_MS; // krócej tylko w pomiarach
const check = () => {
  timer = null;
  const left = restMs() - (Date.now() - last);
  if (left > 0) timer = setTimeout(check, left);
  else useRest.setState({ idle: true });
};
/** Dotyk (albo powrót do appki). Tani: jeden zegar, a stan zmienia się tylko przy wybudzeniu. */
export function touched(): void {
  last = Date.now();
  if (useRest.getState().idle) useRest.setState({ idle: false });
  // Komputer: ruch myszy to nie dotyk, a panel ma się ruszać (2026-11-24, „na komputerze animacje zamrożone”).
  if (!timer && (Platform.OS !== 'web' || (globalThis as any).__restTest)) timer = setTimeout(check, restMs());
}
/** Do `onStartShouldSetResponderCapture` na najwyższym widoku: widzi każdy dotyk, żadnego nie przejmuje. */
export const seeTouch = () => { touched(); return false; };
