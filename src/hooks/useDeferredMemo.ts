import { useEffect, useState, type DependencyList } from 'react';
import { logError } from '@/services/errorLog';

// Wydajność (2026-11-13): ciężkie wyliczenie dopiero PO animacji otwarcia sheeta
// (~240 ms) — klatki animacji nie konkurują z liczeniem. Do tego czasu `initial`.
// Błąd w takim liczeniu leci poza renderem, więc ErrorBoundary go nie łapie i zostaje czarny ekran (2027-01-01,
// Produkty): trafia do dziennika, a okno działa dalej bez tej jednej rzeczy.
export function useDeferredMemo<T>(compute: () => T, deps: DependencyList, initial: T, delayMs = 260): T {
  const [value, setValue] = useState<T>(initial);
  useEffect(() => {
    const t = setTimeout(() => {
      let next: T;
      try { next = compute(); } catch (e) { logError('liczenie', e); next = initial; }
      setValue(next as T);
    }, delayMs);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return value;
}
