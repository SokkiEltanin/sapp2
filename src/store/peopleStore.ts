import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { safeStorage } from '@/services/safeStorage';
import { setSharedPayers } from '@/utils/payer';

// Osoby, które płacą (2026-11-29; pod sprzedaż 2026-12-11: nic na sztywno). Wbudowane są tylko „Ja” i „Podarowane”
// (utils/payer.ts); reszta to osoby usera — dodawanie, zmiana nazwy, usuwanie, a `shared` = wspólny budżet
// (liczy się do moich wydatków, nie rusza salda — jak dawna wbudowana „Olesia”). Pozostałe osoby = cudze pieniądze
// (zostają w historii, nie liczą się). Synchronizowane w dokumencie `prefs` (services/cloudSync.ts).
export interface Person { id: string; name: string; shared?: boolean }

interface PeopleState {
  people: Person[];
  add: (name: string, shared?: boolean) => Person;
  update: (id: string, patch: Partial<Omit<Person, 'id'>>) => void;
  remove: (id: string) => void;
}

// dawna wbudowana partnerka (osobna stała — test kopii czyta pola name w cudzysłowie jako klucze store'ów)
const LEGACY_PARTNER_NAME = 'Olesia';
const newId = () => `p_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const usePeopleStore = create<PeopleState>()(
  persist(
    (set, get) => ({
      people: [],
      add: (name, shared) => {
        const n = name.trim();
        const dup = get().people.find((p) => p.name.toLowerCase() === n.toLowerCase());
        if (dup) return dup;
        const p: Person = { id: newId(), name: n, ...(shared ? { shared: true } : {}) };
        set({ people: [...get().people, p] });
        return p;
      },
      update: (id, patch) => set({ people: get().people.map((p) => (p.id === id ? { ...p, ...patch, name: (patch.name ?? p.name).trim() || p.name } : p)) }),
      remove: (id) => set({ people: get().people.filter((p) => p.id !== id) }),
    }),
    {
      name: 'people-v1', version: 2, storage: createJSONStorage(() => safeStorage),
      // v1 → v2: dawna wbudowana „Olesia” (id 'partner', wspólny budżet) staje się zwykłą, edytowalną osobą.
      // Tylko dla istniejących instalacji — nowa zaczyna z pustą listą.
      migrate: (persisted: any, version) => {
        const people: Person[] = Array.isArray(persisted?.people) ? persisted.people : [];
        if (version < 2 && !people.some((p) => p.id === 'partner')) people.unshift({ id: 'partner', name: LEGACY_PARTNER_NAME, shared: true });
        return { ...persisted, people };
      },
    },
  ),
);

// Kto liczy się jako „wspólny budżet” — utils/payer.ts trzyma kopię (żeby czyste funkcje nie importowały store'a).
usePeopleStore.subscribe((st) => setSharedPayers(st.people.filter((p) => p.shared).map((p) => p.id)));
