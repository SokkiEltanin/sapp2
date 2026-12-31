import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { DEFAULT_ORDER, DEFAULT_HIDDEN, cleanPart, defaultPart, moveSection, migrateLayoutV1, type DashSection, type LayoutPart, type LayoutScreen } from '@/utils/dashboardLayout';
import { safeStorage } from '@/services/safeStorage';

// Układ ekranów z kaflami: Start (`order`/`hidden`, 2026-11-14) oraz Daily i Finanse (`daily`/`fin`, 2026-12-31).
// W kopii zapasowej i w synchronizacji (`ui`). UI: Ustawienia → Ekrany i moduły → Układ ekranów.
interface LayoutState {
  order: DashSection[];
  hidden: DashSection[];
  daily: LayoutPart;
  fin: LayoutPart;
  move: (id: string, dir: -1 | 1, screen: LayoutScreen) => void;
  toggle: (id: string, screen: LayoutScreen) => void;
  reset: (screen: LayoutScreen) => void;
}

export const partOf = (st: Pick<LayoutState, 'order' | 'hidden' | 'daily' | 'fin'>, screen: LayoutScreen): LayoutPart =>
  (screen === 'start' ? { order: st.order, hidden: st.hidden } : st[screen]);
const put = (screen: LayoutScreen, p: LayoutPart): Partial<LayoutState> => (screen === 'start' ? (p as { order: DashSection[]; hidden: DashSection[] }) : { [screen]: p });

export const useDashboardLayoutStore = create<LayoutState>()(
  persist(
    (set) => ({
      order: DEFAULT_ORDER,
      hidden: DEFAULT_HIDDEN,
      daily: defaultPart('daily'),
      fin: defaultPart('fin'),
      move: (id, dir, screen) => set((st) => { const p = cleanPart(screen, partOf(st, screen)); return put(screen, { ...p, order: moveSection(p.order, id, dir) }); }),
      toggle: (id, screen) => set((st) => {
        const p = cleanPart(screen, partOf(st, screen));
        return put(screen, cleanPart(screen, { ...p, hidden: p.hidden.includes(id) ? p.hidden.filter((x) => x !== id) : [...p.hidden, id] }));
      }),
      reset: (screen) => set(put(screen, defaultPart(screen))),
    }),
    {
      name: 'dashboard-layout-v1', storage: createJSONStorage(() => safeStorage), partialize: (st) => ({ order: st.order, hidden: st.hidden, daily: st.daily, fin: st.fin }),
      // v1 (2026-11-22): "Czas z telefonem" na miejsce #JedzeniePerMiesiąc (utils/dashboardLayout.ts).
      version: 1,
      migrate: (persisted, from) => (from < 1 ? migrateLayoutV1((persisted ?? {}) as any) : persisted) as any,
    },
  ),
);
