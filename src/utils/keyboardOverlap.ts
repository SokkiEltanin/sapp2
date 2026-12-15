// Czysta matematyka do hooks/useKeyboardScroll.ts (osobno, żeby dało się testować bez react-native).
export const KB_GAP = 24;

/** O ile przewinąć, żeby dół pola był KB_GAP nad klawiaturą (0 = już widać). */
export function overlapAboveKeyboard(inputY: number, inputH: number, winH: number, kb: number): number {
  return Math.max(0, inputY + inputH + KB_GAP - (winH - kb));
}
