import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { CalendarEvent, Task } from '@/types/calendar';
import { todayISO, ymd } from '@/utils/date';
import { nextId, nextTask } from '@/utils/taskRepeat';
import { safeStorage } from '@/services/safeStorage';
import { repairOnLoad } from '@/utils/repairEntries';

// Port z sapp (src/store/calendarStore.ts), logika 1:1 — JEDNA świadoma różnica:
// standardowy `createJSONStorage(() => safeStorage)` zamiast sapp'owego
// `throttledPersistStorage()`. Ten throttling istnieje tam bo profiling na
// REALNYCH danych (wydatki/paragony, rosnące z wiekiem konta) złapał konkretny,
// zmierzony koszt JSON.stringify+write na każdym `set()`. sapp2 dopiero zaczyna
// (zero eventów/tasków w produkcji) — dodawanie tej optymalizacji TERAZ byłoby
// "burdel pod przyszłość" (CLAUDE.md), nie realny fix; dodamy ją jeśli/kiedy
// profiling na sapp2 pokaże ten sam objaw.
interface CalendarState {
  events: CalendarEvent[];
  gcalEvents: CalendarEvent[]; // Kalendarz Google (gcal-…) + wybrane kalendarze telefonu (dev-…, tylko odczyt) — hooks/useGoogleCalendarSync.ts
  tasks: Task[];
  selectedDate: string; // YYYY-MM-DD
  isLoading: boolean;

  setEvents: (events: CalendarEvent[]) => void;
  setGcalEvents: (events: CalendarEvent[]) => void;
  addEvent: (event: CalendarEvent) => void;
  updateEvent: (id: string, updates: Partial<CalendarEvent>) => void;
  deleteEvent: (id: string) => void;
  deleteEvents: (ids: string[]) => void;

  setTasks: (tasks: Task[]) => void;
  addTask: (task: Task) => void;
  updateTask: (id: string, updates: Partial<Task>) => void;
  purgeDeleted: (days?: number) => void;
  deleteTask: (id: string) => void;

  setSelectedDate: (date: string) => void;
  setLoading: (loading: boolean) => void;
}

export const useCalendarStore = create<CalendarState>()(
  persist(
    (set) => ({
      events: [],
      gcalEvents: [],
      tasks: [],
      selectedDate: todayISO(),
      isLoading: false,

      setEvents: (events) => set({ events }),
      // Ta sama treść = ten sam stan: pobranie co 2 min nie przerysowuje wszystkich ekranów (2026-12-26).
      setGcalEvents: (gcalEvents) => set((st) => (st.gcalEvents.length === gcalEvents.length && JSON.stringify(st.gcalEvents) === JSON.stringify(gcalEvents) ? st : { gcalEvents })),
      // `updatedAt` stemplowany tu (2026-11-13, synchronizacja między urządzeniami —
      // services/cloudSync.ts rozstrzyga konflikty "wygrywa nowsza zmiana").
      addEvent: (event) => set((state) => ({ events: [...state.events, { updatedAt: new Date().toISOString(), ...event }] })),
      updateEvent: (id, updates) =>
        set((state) => ({
          events: state.events.map((e) => (e.id === id ? { ...e, ...updates, updatedAt: new Date().toISOString() } : e)),
          gcalEvents: state.gcalEvents.map((e) => (e.id === id ? { ...e, ...updates } : e)),
        })),
      deleteEvent: (id) =>
        set((state) => ({
          events: state.events.filter((e) => e.id !== id),
          gcalEvents: state.gcalEvents.filter((e) => e.id !== id),
        })),
      // Jedno `set()` zamiast N wywołań `deleteEvent` w pętli (np. "usuń wszystkie
      // zajęcia planu" — potrafi być kilkadziesiąt eventów naraz) — bez tego każdy
      // usunięty event osobno re-renderowałby wszystko co subskrybuje `gcalEvents`.
      deleteEvents: (ids) => {
        const idSet = new Set(ids);
        set((state) => ({
          events: state.events.filter((e) => !idSet.has(e.id)),
          gcalEvents: state.gcalEvents.filter((e) => !idSet.has(e.id)),
        }));
      },

      setTasks: (tasks) => set({ tasks }),
      addTask: (task) => set((state) => ({ tasks: [...state.tasks, task] })),
      updateTask: (id, updates) =>
        set((state) => {
          const now = new Date().toISOString();
          const was = state.tasks.find((t) => t.id === id);
          const follow = was ? nextId({ ...was, ...updates }) : null;
          let list = state.tasks, dropRepeat = false;
          // Cofnięte odhaczenie zadania powtarzalnego: następne wystąpienie znika, o ile nikt go nie ruszył;
          // ruszone zostaje, a cofnięte przestaje się powtarzać (inaczej szłyby dwie serie).
          if (was?.status === 'done' && updates.status === 'pending' && follow) {
            const nx = list.find((t) => t.id === follow);
            if (nx && nx.status === 'pending' && nx.updatedAt === nx.createdAt) list = list.filter((t) => t.id !== follow);
            else if (nx) dropRepeat = true;
          }
          let added: Task | null = null;
          const tasks = list.map((t) => {
            if (t.id !== id) return t;
            const next: Task = { ...t, ...updates, updatedAt: now };
            // Kiedy odhaczone (2026-11-16): licznik "dziś" i seria w Zadaniach.
            if (updates.status === 'done' && t.status !== 'done') next.completedAt = updates.completedAt ?? (t.status === 'deleted' ? t.completedAt : undefined) ?? now;
            // Stare zadania bez daty ukończenia liczą ją z `updatedAt` — utrwal, zanim zmiana (np. tagu) ją przesunie.
            else if (t.status === 'done' && next.status === 'done' && !next.completedAt) next.completedAt = t.updatedAt;
            if (updates.status === 'deleted' && t.status !== 'deleted') next.deletedAt = now;
            if (updates.status === 'pending') { delete next.completedAt; delete next.deletedAt; }
            if (dropRepeat) delete next.repeat;
            if (updates.status === 'done' && t.status !== 'done' && t.status !== 'deleted' && !list.some((x) => x.id === follow)) {
              added = nextTask(next, ymd(new Date(next.completedAt ?? now)), now);
            }
            return next;
          });
          return { tasks: added ? [...tasks, added] : tasks };
        }),
      // Kosz starszy niż 30 dni → usunięcie na stałe (Historia zadań, 2026-11-16).
      purgeDeleted: (days = 30) => set((state) => {
        const cut = Date.now() - days * 86400000;
        const keep = state.tasks.filter((t) => !(t.status === 'deleted' && Date.parse(t.deletedAt ?? t.updatedAt) < cut));
        return keep.length === state.tasks.length ? state : { tasks: keep };
      }),
      deleteTask: (id) =>
        set((state) => ({ tasks: state.tasks.filter((t) => t.id !== id) })),

      setSelectedDate: (selectedDate) => set({ selectedDate }),
      setLoading: (isLoading) => set({ isLoading }),
    }),
    {
      name: 'calendar-store-v1',
      storage: createJSONStorage(() => safeStorage), merge: repairOnLoad({ events: 'event', tasks: 'task' }),
      partialize: (state) => ({ events: state.events, tasks: state.tasks }),
    },
  ),
);
