import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { safeStorage } from '@/services/safeStorage';

// Kalendarze telefonu (2026-12-19, user: „u dziewczyny na Xiaomi z listopada w ogóle nie łapie”): appka czytała tylko
// główny Kalendarz Google przez API — zmiany zapisane w kalendarzu Xiaomi / lokalnym / innym koncie albo drugim
// kalendarzu Google były niewidoczne. Tu: które kalendarze z telefonu (Android CalendarContract, expo-calendar)
// dokładać do wydarzeń. Id kalendarzy są lokalne dla urządzenia → bez synchronizacji (utils/syncScope.ts).
interface DeviceCalendarState {
  ids: string[];
  toggle: (id: string) => void;
}

export const useDeviceCalendarStore = create<DeviceCalendarState>()(
  persist(
    (set, get) => ({
      ids: [],
      toggle: (id) => { const cur = get().ids; set({ ids: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] }); },
    }),
    { name: 'device-calendars-v1', storage: createJSONStorage(() => safeStorage) },
  ),
);
