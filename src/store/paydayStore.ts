import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { safeStorage } from '@/services/safeStorage';
import { cleanPayday, EMPTY_PAYDAY, type OwnRow, type PaydayCfg } from '@/utils/payday';
import { ymdLocal } from '@/utils/dateMath';

// Co się liczy w „do wypłaty” (2027-01-01, utils/payday.ts). Synchronizowane w dokumencie `prefs`; `view` (co pokazuje kafel
// salda) zostaje na tym urządzeniu. Wyłącznik całości: popupStore.payday (Ustawienia → Finanse).
interface PaydayState extends PaydayCfg {
  view: 'balance' | 'payday';
  setView: (v: 'balance' | 'payday') => void;
  toggle: (key: string) => void;
  setAmount: (key: string, v: number | null) => void; // null = znowu kwota z appki
  setKeep: (v: number) => void;
  setDate: (d: string | undefined) => void;
  saveOwn: (o: Omit<OwnRow, 'id'> & { id?: string }) => void;
  removeOwn: (id: string) => void;
}

export const paydayCfg = (s: PaydayCfg): PaydayCfg => ({ off: s.off, amounts: s.amounts, own: s.own, keep: s.keep, ...(s.date ? { date: s.date } : {}) });
const today = () => ymdLocal(new Date());
// Poprawki starych terminów i jednorazowe pozycje sprzed wypłaty nie zbierają się latami.
const tidy = (amounts: Record<string, number>) => { const old = ymdLocal(new Date(Date.now() - 60 * 86400000)); return Object.fromEntries(Object.entries(amounts).filter(([k]) => !k.includes('@') || k.slice(k.lastIndexOf('@') + 1) >= old)); };

export const usePaydayStore = create<PaydayState>()(
  persist(
    (set) => ({
      ...EMPTY_PAYDAY,
      view: 'balance',
      setView: (view) => set({ view }),
      toggle: (key) => set((s) => ({ off: s.off.includes(key) ? s.off.filter((k) => k !== key) : [...s.off, key] })),
      setAmount: (key, v) => set((s) => { const { [key]: _, ...rest } = tidy(s.amounts); return { amounts: v == null ? rest : { ...rest, [key]: v } }; }),
      setKeep: (keep) => set((s) => ({ keep, off: s.off.filter((k) => k !== 'keep') })),
      setDate: (date) => set({ date }),
      saveOwn: (o) => set((s) => {
        const row: OwnRow = { ...o, id: o.id ?? `own_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}` };
        const live = s.own.filter((x) => !x.until || x.until >= today());
        return { own: live.some((x) => x.id === row.id) ? live.map((x) => (x.id === row.id ? row : x)) : [...live, row] };
      }),
      removeOwn: (id) => set((s) => ({ own: s.own.filter((x) => x.id !== id), off: s.off.filter((k) => k !== id) })),
    }),
    {
      name: 'payday-v1', storage: createJSONStorage(() => safeStorage),
      partialize: (s) => ({ ...paydayCfg(s), view: s.view }),
      merge: (p: any, cur) => ({ ...cur, ...cleanPayday(p), view: p?.view === 'payday' ? 'payday' : 'balance' }),
    },
  ),
);
