import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { safeStorage } from '@/services/safeStorage';
import { normTag } from '@/utils/taskTags';
import type { HolidayMode } from '@/utils/holidays';

// Wyróżnione tagi (2026-12-11, pod sprzedaż): wcześniej niebieski chip miały na sztywno „UR”/„PUR” usera.
// Teraz to lista z Ustawień → Wygląd → „Wyróżnione tagi”. `seeded` — jednorazowe przeniesienie dla istniejącej
// instalacji (UR/PUR, jeśli takie tagi są w kalendarzu/zadaniach); nowa zaczyna bez wyróżnionych.
interface TagPrefsState {
  highlight: string[];
  seeded: boolean;
  toggle: (tag: string) => void;
  seed: (tags: string[]) => void;
  // Święta w kalendarzu (2026-12-18, utils/holidays.ts): ukryte / dni wolne / wszystkie z okazjami.
  holidays: HolidayMode;
  setHolidays: (m: HolidayMode) => void;
  // Odrzucone zaproszenia Google (2026-12-28): domyślnie ukryte.
  declined: boolean;
}

export const useTagPrefsStore = create<TagPrefsState>()(
  persist(
    (set, get) => ({
      highlight: [],
      seeded: false,
      holidays: 'free',
      declined: false,
      setHolidays: (holidays) => set({ holidays }),
      toggle: (tag) => {
        const t = normTag(tag);
        const cur = get().highlight;
        set({ highlight: cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t] });
      },
      seed: (tags) => { if (!get().seeded) set({ seeded: true, highlight: [...new Set([...get().highlight, ...tags.map(normTag)])] }); },
    }),
    { name: 'tag-prefs-v1', storage: createJSONStorage(() => safeStorage) },
  ),
);

/** Czy tag ma wyróżniony (niebieski) chip. */
export function useIsHighlightTag(): (tag: string | null | undefined) => boolean {
  const hl = useTagPrefsStore((s) => s.highlight);
  return (tag) => !!tag && hl.includes(normTag(tag));
}

/** Wszystkie tagi z zadań i z „[TAG]” w tytułach wydarzeń (do wyboru wyróżnionych). */
export function allKnownTags(tasks: { tags: string[]; status?: string }[], events: { title: string }[]): string[] {
  const counts = new Map<string, number>();
  for (const t of tasks) if (t.status !== 'deleted') for (const tag of t.tags) counts.set(normTag(tag), (counts.get(normTag(tag)) ?? 0) + 1);
  for (const e of events) {
    const m = /^\s*\[([^\]]+)\]/.exec(e.title ?? '');
    if (m) counts.set(normTag(m[1]), (counts.get(normTag(m[1])) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t);
}

// Jednorazowo dla istniejącej instalacji: UR/PUR były wyróżnione na sztywno — zostają, jeśli są w danych.
export function seedHighlightTags(known: string[]): void {
  // tylko gdy UR/PUR faktycznie są (kalendarz Google dochodzi później — pusta lista nie zamyka przeniesienia)
  const found = ['UR', 'PUR'].filter((t) => known.includes(t));
  if (!found.length) return;
  const run = () => { const st = useTagPrefsStore.getState(); if (!st.seeded) st.seed(found); };
  if (useTagPrefsStore.persist.hasHydrated()) run();
  else { const u = useTagPrefsStore.persist.onFinishHydration(() => { u(); run(); }); }
}
