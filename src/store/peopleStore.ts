import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { safeStorage } from '@/services/safeStorage';

// Osoby, które płaciły za coś za usera (2026-11-29, user: "akumulator płacił i robił wcześniejszy właściciel
// auta — dodać osobę albo że podarowane; i móc je usuwać"). Ja / Olesia / Podarowane są wbudowane
// (utils/payer.ts), tu tylko dodane przez usera. Synchronizowane w dokumencie `prefs` (services/cloudSync.ts).
export interface Person { id: string; name: string }

interface PeopleState {
  people: Person[];
  add: (name: string) => Person;
  remove: (id: string) => void;
}

export const usePeopleStore = create<PeopleState>()(
  persist(
    (set, get) => ({
      people: [],
      add: (name) => {
        const n = name.trim();
        const dup = get().people.find((p) => p.name.toLowerCase() === n.toLowerCase());
        if (dup) return dup;
        const p: Person = { id: `p_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name: n };
        set({ people: [...get().people, p] });
        return p;
      },
      remove: (id) => set({ people: get().people.filter((p) => p.id !== id) }),
    }),
    { name: 'people-v1', storage: createJSONStorage(() => safeStorage) },
  ),
);
