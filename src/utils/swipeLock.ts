// Gest zmiany zakładki (2026-12-17, Ustawienia → Nawigacja → „pasek + gest”, app/(tabs)/_layout.tsx).
// Elementy z własnym poziomym gestem (obrót auta, suwak liczby, rysowanie, poziome listy, arkusze)
// wołają `lockSwipe` w onTouchStart — wtedy ten dotyk nie zmieni zakładki.
let lockedAt = 0;
export const lockSwipe = (): void => { lockedAt = Date.now(); };
/** Zablokowane, jeśli bieżący dotyk zaczął się na elemencie z własnym gestem (okno 1,5 s). */
export const swipeLocked = (): boolean => Date.now() - lockedAt < 1500;
