import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { safeStorage } from '@/services/safeStorage';

// Kafel Ciekawostki w Daily: ciekawostka albo przypięta notatka (2026-11-29, user: "notatki przenosimy na
// kafelek z ciekawostką — przełączanie, głównie ciekawostka; jak oznaczę, że przeczytałem, to do nowej
// ciekawostki na wierzchu notatka"). `readId` = id ciekawostki oznaczonej "Przeczytane" (FactSheet) —
// dopóki jest bieżąca, kafel domyślnie pokazuje notatkę. Tylko to urządzenie (bez sync).
interface FactTileState {
  readId: string | null;
  markRead: (id: string) => void;
}

export const useFactTileStore = create<FactTileState>()(
  persist(
    (set) => ({
      readId: null,
      markRead: (id) => set({ readId: id }),
    }),
    { name: 'fact-tile-v1', storage: createJSONStorage(() => safeStorage) },
  ),
);
