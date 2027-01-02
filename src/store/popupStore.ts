import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { safeStorage } from '@/services/safeStorage';

// Podsumowania, które otwierają się same (2026-12-26): karta miesiąca 1. dnia i „Twój rok” 31.12. Wyłącznik w Ustawieniach →
// Ekrany i moduły; wyłączone = dalej do obejrzenia w Daily → Miesiąc → karty. Lokalnie (per telefon).
// `fuel` (2026-12-28): formularz tankowania po zapisaniu paragonu ze stacji (services/fuelEditor.ts), wyłącznik w Finansach.
// `receipts` (2026-12-29): pamiętanie poprawek paragonu dla sklepu (utils/receiptLines.ts), wyłącznik w Finansach.
// `itemCats` (2026-12-29): kategoria rzeczy innych niż jedzenie z nazwy na paragonie (utils/itemCategory.ts), wyłącznik w Finansach.
// `payday` (2027-01-01): „do wypłaty” na kaflu salda (utils/payday.ts), wyłącznik w Finansach.
// `prices` (2027-01-01): ceny za 100 g w Produktach (utils/productPrices.ts), wyłącznik w Finansach.
// `warranties` (2027-01-01): gwarancje i zwroty: zakładka w Produktach, przypomnienia, Start (utils/warranty.ts), wyłącznik w Finansach.
// `history` (2026-12-29): dzwoneczek z ostatnimi 24 h (services/history.ts), wyłącznik w Ekrany i moduły.
// `yearAgo` (2027-01-02): „rok temu” na kaflu ciekawostki w Daily (utils/yearAgo.ts), wyłącznik w Ekrany i moduły.
// `navLabels` (2026-12-29): podpisy pod ikonami dolnego paska.
interface PopupState { summaries: boolean; setSummaries: (v: boolean) => void; fuel: boolean; setFuel: (v: boolean) => void; receipts: boolean; setReceipts: (v: boolean) => void; payday: boolean; setPayday: (v: boolean) => void; prices: boolean; setPrices: (v: boolean) => void; warranties: boolean; setWarranties: (v: boolean) => void; itemCats: boolean; setItemCats: (v: boolean) => void; history: boolean; setHistory: (v: boolean) => void; navLabels: boolean; setNavLabels: (v: boolean) => void; yearAgo: boolean; setYearAgo: (v: boolean) => void }

export const usePopupStore = create<PopupState>()(
  persist(
    (set) => ({ summaries: true, setSummaries: (summaries) => set({ summaries }), fuel: true, setFuel: (fuel) => set({ fuel }), receipts: true, setReceipts: (receipts) => set({ receipts }), payday: true, setPayday: (payday) => set({ payday }), prices: true, setPrices: (prices) => set({ prices }), warranties: true, setWarranties: (warranties) => set({ warranties }), itemCats: true, setItemCats: (itemCats) => set({ itemCats }), history: true, setHistory: (history) => set({ history }), navLabels: true, setNavLabels: (navLabels) => set({ navLabels }), yearAgo: true, setYearAgo: (yearAgo) => set({ yearAgo }) }),
    { name: 'popups-v1', storage: createJSONStorage(() => safeStorage), partialize: (s) => ({ summaries: s.summaries, fuel: s.fuel, receipts: s.receipts, payday: s.payday, prices: s.prices, warranties: s.warranties, itemCats: s.itemCats, history: s.history, navLabels: s.navLabels, yearAgo: s.yearAgo }) },
  ),
);
