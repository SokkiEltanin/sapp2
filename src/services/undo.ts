import { create } from 'zustand';

// Globalne "Cofnij" (2026-11-14): po usunięciu czegoś pasek na dole przez 6 s
// (components/UndoToast.tsx w app/_layout.tsx). Użycie: offerUndo('Usunięto: Lidl', () => przywróć).
type UndoState = { label: string | null; action: (() => void) | null; id: number };
export const useUndoStore = create<UndoState>(() => ({ label: null, action: null, id: 0 }));

export const UNDO_MS = 6000;
let timer: ReturnType<typeof setTimeout> | null = null;

// Dzwoneczek (services/history.ts) zapisuje każde „Cofnij” na 24 h; wpięty tędy, żeby ten plik nie znał store'ów.
type UndoHook = { offered: (id: number, label: string, open?: string) => void; ran: (id: number) => void };
let hook: UndoHook | null = null;
export function onUndo(h: UndoHook): () => void { hook = h; return () => { if (hook === h) hook = null; }; }

/** `open` = cofnięcie, które później robi się na innym ekranie (zmiany w kilku krokach, np. zatwierdzona płatność → historia banku). */
export function offerUndo(label: string, action: () => void, open?: string): void {
  if (timer) clearTimeout(timer);
  const id = useUndoStore.getState().id + 1;
  useUndoStore.setState({ label, action, id });
  hook?.offered(id, label, open);
  timer = setTimeout(() => { if (useUndoStore.getState().id === id) dismissUndo(); }, UNDO_MS);
}

/** Sam komunikat, bez „Cofnij” i bez wpisu w dzwoneczku. Nie zasłania trwającego „Cofnij”. */
export function showNotice(label: string): void {
  if (useUndoStore.getState().action) return;
  if (timer) clearTimeout(timer);
  const id = useUndoStore.getState().id + 1;
  useUndoStore.setState({ label, action: null, id });
  timer = setTimeout(() => { if (useUndoStore.getState().id === id) dismissUndo(); }, UNDO_MS);
}

export function runUndo(): void {
  const { action: a, id } = useUndoStore.getState();
  dismissUndo();
  a?.();
  if (a) hook?.ran(id);
}

export function dismissUndo(): void {
  if (timer) { clearTimeout(timer); timer = null; }
  useUndoStore.setState({ label: null, action: null });
}

// Otwarte arkusze (2026-12-20, audyt UX): AppBottomSheet to osobne okno (Modal), więc pasek z głównego okna był
// pod otwartym arkuszem niewidoczny (usunięcie reguły, osoby, wagi… w arkuszu = „Cofnij” schowane). Pasek rysuje
// najwyższy otwarty arkusz, a główne okno tylko, gdy żadnego nie ma.
export const useSheetStack = create<{ ids: number[] }>(() => ({ ids: [] }));
let sheetSeq = 0;
export const nextSheetId = (): number => ++sheetSeq;
export function sheetOpened(id: number): void {
  useSheetStack.setState((s) => ({ ids: [...s.ids.filter((x) => x !== id), id] }));
}
export function sheetClosed(id: number): void {
  useSheetStack.setState((s) => (s.ids.includes(id) ? { ids: s.ids.filter((x) => x !== id) } : s));
}

type ListStore = { getState: () => any; setState: (p: any) => void };

/**
 * Usunięcie elementu listy z "Cofnij": zdejmuje z `store[key]` i oferuje przywrócenie na to samo miejsce
 * (to samo id, nowszy updatedAt → synchronizacja odtworzy go też na innych urządzeniach).
 * `touch: false` — lista lokalna bez updatedAt (np. kolejka banku); `after` — dodatkowe przywrócenie (np. aktywna praca).
 */
export function removeWithUndo<T extends { id: string; updatedAt?: string | number }>(
  store: ListStore, key: string, item: T, label: string, opts: { touch?: boolean; after?: () => void } = {},
): void {
  const list = (store.getState()[key] ?? []) as T[];
  const at = list.findIndex((x) => x.id === item.id);
  store.setState({ [key]: list.filter((x) => x.id !== item.id) });
  offerUndo(label, () => {
    const cur = (store.getState()[key] ?? []) as T[];
    if (cur.some((x) => x.id === item.id)) return;
    const back = opts.touch === false ? { ...item }
      : { ...item, updatedAt: typeof item.updatedAt === 'number' ? Date.now() : new Date().toISOString() };
    const next = [...cur];
    // Przypięta jest najwyżej jedna notatka: gdy w międzyczasie przypięto inną, wraca bez pinezki (2027-01-02).
    const b = back as { pinned?: boolean };
    if (b.pinned && cur.some((x) => (x as { pinned?: boolean }).pinned)) b.pinned = false;
    next.splice(at < 0 ? next.length : Math.min(at, next.length), 0, back);
    store.setState({ [key]: next });
    opts.after?.();
  });
}
