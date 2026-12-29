import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { safeStorage } from '@/services/safeStorage';

// Dzwoneczek (2026-12-29): powiadomienia appki i zmiany do cofnięcia z ostatnich 24 h (services/history.ts). Sam spis; dane do
// cofnięcia leżą osobno pod `cache-undo-<id>`, żeby duża notatka nie zapisywała się od nowa przy każdej zmianie listy.
export const HISTORY_MS = 24 * 3600_000;
export const HISTORY_MAX = 100;
export interface HistoryEntry {
  id: string;
  at: number;
  /** notif = powiadomienie, undo = do cofnięcia, link = cofa się na ekranie `data.route` */
  kind: 'notif' | 'undo' | 'link';
  title: string;
  body?: string;
  data?: Record<string, string>;
  /** wynik cofnięcia: całość / część zmieniła się później / nic już nie zostało do cofnięcia */
  done?: 'all' | 'part' | 'none';
}
interface HistoryState { entries: HistoryEntry[]; seenAt: number }

export const useHistoryStore = create<HistoryState>()(
  persist(
    (): HistoryState => ({ entries: [], seenAt: 0 }),
    { name: 'cache-history-v1', storage: createJSONStorage(() => safeStorage) },
  ),
);
/** Otwarte okno historii (dzwoneczek jest na kilku ekranach, okno jedno: app/_layout.tsx). */
export const useHistoryOpen = create<{ open: boolean }>(() => ({ open: false }));

export const freshEntries = (list: HistoryEntry[], now: number) => list.filter((e) => now - e.at < HISTORY_MS);
/** Kropka na dzwoneczku: tylko powiadomienia — własne usunięcia nie są nowością. */
export const hasNews = (s: HistoryState, now: number) => s.entries.some((e) => e.kind === 'notif' && e.at > s.seenAt && now - e.at < HISTORY_MS);
