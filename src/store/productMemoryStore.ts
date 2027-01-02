import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { safeStorage } from '@/services/safeStorage';

// Pamięć produktów jako store (2026-12-06) — wcześniej 5 luźnych kluczy AsyncStorage
// (`product_*`), których nie dało się zsynchronizować telefon ↔ komputer (user: poprawki
// paragonów na komputerze nie docierały do telefonu). Teraz jeden store, sync jako dokument
// `productMemory` (services/cloudSync.ts). API dla reszty appki bez zmian: utils/productMemory.ts
// (load*/save*) czyta i pisze przez ten store.
// Migracja: stare klucze `product_*` (z poprzednich wersji albo przywróconej starej kopii) są
// przy każdym wczytaniu wlewane do store'a i usuwane.
export type MemMap = Record<string, any>;
export const PRODUCT_MEM_FIELDS = ['aliases', 'foodSubcat', 'nonFood', 'price', 'weight', 'receipts'] as const;
export type ProductMemField = (typeof PRODUCT_MEM_FIELDS)[number];
export const LEGACY_PRODUCT_KEYS: Record<ProductMemField, string> = {
  aliases: 'product_name_aliases',
  foodSubcat: 'product_foodsubcat_memory',
  nonFood: 'product_nonfood_memory',
  price: 'product_price_memory',
  weight: 'product_weight_memory',
  receipts: 'product_receipt_rules', // pole od 2026-12-29 (utils/receiptLines.ts), luźnego klucza nigdy nie było
};

type Maps = Record<ProductMemField, MemMap>;
interface ProductMemoryState extends Maps {
  t: number; // kiedy ostatnio zmieniona lokalnie (ms) — stamp synchronizacji
  patch: (p: Partial<Maps>) => void;
  /** Z chmury: gotowy wynik łączenia klucz po kluczu (utils/syncMerge.ts mergeDeep) — zastępuje mapy. */
  replace: (v: Partial<Maps>) => void;
}

const EMPTY: Maps = { aliases: {}, foodSubcat: {}, nonFood: {}, price: {}, weight: {}, receipts: {} };
const isObj = (v: unknown): v is MemMap => !!v && typeof v === 'object' && !Array.isArray(v);

// Nazwa z samych znaków („***”) dawała pusty klucz, którego Firestore nie przyjmuje, i pamięć produktów przestawała się
// synchronizować (2027-01-02).
const noEmptyKey = (m: MemMap): MemMap => { if (!isObj(m) || !('' in m)) return m; const { '': _, ...rest } = m; return rest as MemMap; };
// Limit pamięci wyrzuca wpisy z początku mapy jako najstarsze, a chmura nie trzyma kolejności: znane zostają na swoich miejscach.
const keepOrder = (old: MemMap, v: MemMap): MemMap => noEmptyKey({ ...Object.fromEntries(Object.keys(old ?? {}).filter((k) => k in v).map((k) => [k, v[k]])), ...v } as MemMap);

// Przed create(): przy synchronicznym magazynie (web) wczytanie odpala się już w create().
let migration: Promise<void> = Promise.resolve();

export const useProductMemoryStore = create<ProductMemoryState>()(
  persist(
    (set) => ({
      ...EMPTY,
      t: 0,
      patch: (p) => set({ ...Object.fromEntries(Object.entries(p).map(([f, m]) => [f, noEmptyKey(m as MemMap)])), t: Date.now() }),
      replace: (v) => set((st) => Object.fromEntries(PRODUCT_MEM_FIELDS.filter((f) => isObj(v[f])).map((f) => [f, keepOrder(st[f] as MemMap, v[f] as MemMap)]))),
    }),
    {
      name: 'product-memory-v1',
      storage: createJSONStorage(() => safeStorage),
      partialize: (s) => ({ aliases: s.aliases, foodSubcat: s.foodSubcat, nonFood: s.nonFood, price: s.price, weight: s.weight, receipts: s.receipts, t: s.t }),
      merge: (p: any, cur) => ({ ...cur, ...p, ...Object.fromEntries(PRODUCT_MEM_FIELDS.filter((f) => isObj(p?.[f])).map((f) => [f, noEmptyKey(p[f])])) }),
      onRehydrateStorage: () => () => { migration = migrateLegacy().catch(() => {}); },
    },
  ),
);

async function migrateLegacy(): Promise<void> {
  const keys = Object.values(LEGACY_PRODUCT_KEYS);
  const rows = await AsyncStorage.multiGet(keys);
  const found: Partial<Maps> = {};
  for (const f of PRODUCT_MEM_FIELDS) {
    const raw = rows.find(([k]) => k === LEGACY_PRODUCT_KEYS[f])?.[1];
    if (!raw) continue;
    try { const v = JSON.parse(raw); if (isObj(v)) found[f] = v; } catch {}
  }
  if (!Object.keys(found).length) return;
  const cur = useProductMemoryStore.getState();
  const next: Partial<Maps> = {};
  for (const f of PRODUCT_MEM_FIELDS) if (found[f]) next[f] = { ...found[f], ...cur[f] }; // to, co już w store, wygrywa
  useProductMemoryStore.getState().patch(next);
  await AsyncStorage.multiRemove(keys);
}

/** Czeka na wczytanie store'a z dysku (zapis przed wczytaniem nadpisałby pamięć pustą). */
export async function productMemoryReady(): Promise<void> {
  const p = useProductMemoryStore.persist;
  if (!p.hasHydrated()) await new Promise<void>((res) => { const u = p.onFinishHydration(() => { u(); res(); }); });
  await migration; // stare klucze `product_*` już wlane
}
