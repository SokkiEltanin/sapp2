import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { Warranty } from '@/types/warranty';
import { safeStorage } from '@/services/safeStorage';
import { repairOnLoad } from '@/utils/repairEntries';

// Gwarancje i zwroty (2027-01-01). Logika: utils/warranty.ts; zakładka w Produktach (components/finances/WarrantyTab.tsx);
// przypomnienia services/warrantyReminders.ts; zdjęcia paragonów tylko w telefonie: services/warrantyPhotos.ts.
type Input = Omit<Warranty, 'id' | 'createdAt' | 'updatedAt'>;
interface WarrantyState {
  items: Warranty[];
  add: (input: Input) => Warranty;
  update: (id: string, patch: Partial<Input>) => void;
}

export const useWarrantyStore = create<WarrantyState>()(
  persist(
    (set) => ({
      items: [],
      add: (input) => {
        const now = new Date().toISOString();
        const item: Warranty = { ...input, id: `war-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, createdAt: now, updatedAt: now };
        set((st) => ({ items: [...st.items, item] }));
        return item;
      },
      update: (id, patch) => set((st) => ({ items: st.items.map((x) => (x.id === id ? { ...x, ...patch, updatedAt: new Date().toISOString() } : x)) })),
    }),
    { name: 'warranties-v1', storage: createJSONStorage(() => safeStorage), merge: repairOnLoad({ items: 'warranty' }), partialize: (st) => ({ items: st.items }) },
  ),
);
