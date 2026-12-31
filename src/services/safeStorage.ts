import AsyncStorage from '@react-native-async-storage/async-storage';
import { bigGet, bigRemove, bigSet, hasBig } from '@/services/webBigStore';
import { chunkString, isChunkKey, chunkKey, CHUNK_MARK, parseChunkMark, CHUNK_CHARS } from '@/utils/storageChunks';

// Pamięć odporna na duże wartości (2026-11-25, user: "żeby apka była samowystarczalna na długo").
// Android czyta wartość AsyncStorage przez CursorWindow (~2 MB) — większa wartość (np. wszystkie
// rysunki S-Pen w jednym kluczu notatek) przestaje się wczytywać. Tu wartość większa niż
// CHUNK_CHARS idzie w kawałkach `klucz__c0..cN`, a pod samym kluczem zostaje znacznik
// `__chunks__:N`. Kawałki i znacznik idą JEDNYM multiSet (na Androidzie jedna transakcja: przerwany zapis = stara
// wersja zostaje, 2026-12-27). Zapisy tego samego klucza czekają na siebie — dwa naraz przy progu gubiły cały klucz.
// Małe wartości bez zmian (zgodne wstecz). Store'y: createJSONStorage(() => safeStorage).
// Kopie (cloudBackup/localBackup) czytają i piszą przez readLogical/writeLogical.
// Komputer (2026-12-31): wartość ponad BIG_WEB idzie do IndexedDB (services/webBigStore.ts), a pod kluczem zostaje BIG_MARK.
// Kolejność: najpierw baza, potem znacznik, więc przerwany zapis zostawia poprzednią całą wersję.
// Znacznik ma numer zapisu: zdarzenie `storage` (hooks/useCloudSync.ts, dwie karty) przychodzi tylko przy ZMIENIONEJ wartości.
export const BIG_MARK = '__idb__:';
const isBig = (v: string | null) => !!v && v.length < 60 && v.startsWith(BIG_MARK);
let stamp = 0;
const BIG_WEB = 60_000;
const inBig = new Set<string>(); // klucze, których wartość siedzi w IndexedDB
const known = new Map<string, number>(); // klucz → ile kawałków ma teraz (0 = zwykła wartość)

async function dropChunks(key: string, from: number, to: number) {
  if (to <= from) return;
  await AsyncStorage.multiRemove(Array.from({ length: to - from }, (_, i) => chunkKey(key, from + i)));
}

// Czy ostatni zapis klucza się udał (2026-12-26): pełna pamięć przeglądarki / dysk — zapis store'a przepada po cichu,
// a synchronizacja nie może wtedy zapisać, że te dane „ma”.
const full = new Set<string>(); // błąd zapisu do dziennika raz na klucz
const writes = new Map<string, Promise<boolean>>();
export const storeWritten = (key?: string): Promise<boolean> => (key ? writes.get(key) : undefined) ?? Promise.resolve(true);

// Uszkodzone klucze (brak kawałka): store startuje pusty, a synchronizacja ma pobrać całość z chmury zamiast uznać braki
// za usunięcia (services/cloudSync.ts forgetBroken). Lista na dysku, bo przed naprawą appka może zostać zamknięta.
export const BROKEN_KEY = 'sync-broken-v1';
export async function brokenKeys(): Promise<string[]> {
  try { const v = JSON.parse((await AsyncStorage.getItem(BROKEN_KEY)) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
export const clearBroken = () => AsyncStorage.removeItem(BROKEN_KEY);
let brokenWrite: Promise<unknown> = Promise.resolve();
function markBroken(key: string): Promise<unknown> {
  import('@/services/errorLog').then((m) => m.logError(`odczyt danych ${key}`, 'brak części danych — pobieram z chmury')).catch(() => {});
  brokenWrite = brokenWrite.then(async () => {
    const cur = await brokenKeys();
    if (!cur.includes(key)) await AsyncStorage.setItem(BROKEN_KEY, JSON.stringify([...cur, key]));
  }).catch(() => {});
  return brokenWrite;
}

// Wstrzymanie zapisów store'ów na czas podmiany danych (inne konto, przywracanie kopii): store z pamięci nie może wpisać
// starych danych między wyczyszczeniem a restartem. `write` (kopie) działa dalej.
let frozen = false;
export const freezeStores = (on: boolean) => { frozen = on; };

class BrokenValue extends Error {}

// Pierwsze wczytanie store'a (2026-12-31): zmiana stanu PRZED jego końcem (np. wydarzenia z pamięci podręcznej kalendarza)
// zapisywała na dysk pusty stan początkowy, a synchronizacja przy następnym starcie widziała same usunięcia. Taki zapis czeka:
// na dysku coś było → przepada (store i tak bierze stan z dysku), dysk pusty → zapisuje się po wczytaniu. Nieudany odczyt
// zostawia klucz zamknięty do restartu, bo pamięć jest wtedy pusta, a dane na dysku mogą być całe.
const loads = new Map<string, Promise<string | null>>();
const loaded = new Set<string>();
async function load(key: string): Promise<string | null> {
  try { return await safeStorage.read(key); } catch (e) {
    if (!(e instanceof BrokenValue)) throw e;
    await markBroken(key);
    return null;
  }
}
const queues = new Map<string, Promise<void>>();

export const safeStorage = {
  /** Dla store'ów: uszkodzona wartość = pusty start i klucz na liście do pobrania z chmury. */
  async getItem(key: string): Promise<string | null> {
    if (loaded.has(key)) return load(key);
    const p = load(key);
    loads.set(key, p);
    try {
      const v = await p;
      loaded.add(key);
      return v;
    } catch (e) {
      import('@/services/errorLog').then((m) => m.logError(`odczyt danych ${key}`, e)).catch(() => {});
      throw e;
    } finally { if (loaded.has(key)) loads.delete(key); }
  },
  async read(key: string): Promise<string | null> {
    await queues.get(key)?.catch(() => {}); // nie czytaj w połowie zapisu
    const v = await AsyncStorage.getItem(key);
    if (isBig(v)) {
      const big = await bigGet(key).catch(() => null);
      if (big == null) throw new BrokenValue(`Brak danych ${key}`);
      inBig.add(key);
      return big;
    }
    const n = parseChunkMark(v);
    if (n == null) { known.set(key, 0); return v; }
    const parts = await AsyncStorage.multiGet(Array.from({ length: n }, (_, i) => chunkKey(key, i)));
    if (parts.some(([, x]) => x == null)) throw new BrokenValue(`Brak części danych ${key}`);
    known.set(key, n);
    return parts.map(([, x]) => x).join('');
  },
  setItem(key: string, value: string): Promise<void> {
    if (frozen) return Promise.resolve();
    const first = loads.get(key);
    const w = first ? first.then((v) => (v == null && !frozen ? safeStorage.write(key, value) : undefined)) : safeStorage.write(key, value);
    writes.set(key, w.then(() => true, (e) => { if (!full.has(key)) { full.add(key); import('@/services/errorLog').then((m) => m.logError(`zapis danych ${key}`, e)).catch(() => {}); } return false; }));
    return w;
  },
  write(key: string, value: string): Promise<void> {
    const w = (queues.get(key) ?? Promise.resolve()).catch(() => {}).then(() => put(key, value));
    queues.set(key, w);
    w.catch(() => {}).then(() => { if (queues.get(key) === w) queues.delete(key); });
    return w;
  },
  async removeItem(key: string): Promise<void> {
    const v = await AsyncStorage.getItem(key);
    if (isBig(v) || inBig.has(key)) { await bigRemove(key).catch(() => {}); inBig.delete(key); }
    const n = parseChunkMark(v) ?? known.get(key) ?? 0;
    await AsyncStorage.removeItem(key);
    await dropChunks(key, 0, n);
    known.delete(key);
  },
};

async function put(key: string, value: string): Promise<void> {
  const prev = known.get(key) ?? 0;
  if (value.length > BIG_WEB && hasBig()) {
    try {
      await bigSet(key, value);
      await AsyncStorage.setItem(key, `${BIG_MARK}${Date.now().toString(36)}-${++stamp}`); // zawsze: druga karta mogła w międzyczasie wpisać tu małą wartość
      inBig.add(key);
      await dropChunks(key, 0, prev);
      known.set(key, 0);
      return;
    } catch { inBig.delete(key); /* baza niedostępna (np. okno prywatne): po staremu do localStorage */ }
  } else if (inBig.has(key)) {
    await AsyncStorage.setItem(key, value);
    inBig.delete(key);
    await bigRemove(key).catch(() => {});
    return;
  }
  if (value.length <= CHUNK_CHARS) {
    await AsyncStorage.setItem(key, value);
    await dropChunks(key, 0, prev);
    known.set(key, 0);
    return;
  }
  const parts = chunkString(value);
  await AsyncStorage.multiSet([...parts.map((p, i) => [chunkKey(key, i), p] as [string, string]), [key, `${CHUNK_MARK}${parts.length}`]]);
  await dropChunks(key, parts.length, prev);
  known.set(key, parts.length);
}

/** Wszystkie klucze z PEŁNYMI wartościami (kawałki sklejone, same kawałki pominięte). */
export async function readLogical(filter: (k: string) => boolean, broken?: string[]): Promise<Record<string, string>> {
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => !isChunkKey(k) && filter(k));
  const out: Record<string, string> = {};
  for (const k of keys) {
    try { const v = await safeStorage.read(k); if (v != null) out[k] = v; } catch { broken?.push(k); /* uszkodzony klucz pomijamy, ale mówimy o tym */ }
  }
  return out;
}

/** Zapis wielu kluczy (duże wartości automatycznie w kawałkach). */
export async function writeLogical(pairs: [string, string][]): Promise<void> {
  for (const [k, v] of pairs) await safeStorage.write(k, v);
}

/** Rozmiar danych (znaki ≈ bajty dla tekstu bez polskich liter) — Stan appki / strażnik. */
export async function storageUsage(): Promise<{ total: number; local: number; biggest: { key: string; size: number }[] }> {
  const keys = await AsyncStorage.getAllKeys();
  const sizes = new Map<string, number>();
  let local = 0; // bez IndexedDB: tylko to ma w przeglądarce ciasny limit
  for (const k of keys) {
    const v = await AsyncStorage.getItem(k);
    local += v?.length ?? 0;
    if (isBig(v)) { sizes.set(k, (await bigGet(k).catch(() => null))?.length ?? 0); continue; }
    const base = isChunkKey(k) ? k.replace(/__c\d+$/, '') : k;
    sizes.set(base, (sizes.get(base) ?? 0) + (v?.length ?? 0));
  }
  const all = [...sizes.entries()].map(([key, size]) => ({ key, size })).sort((a, b) => b.size - a.size);
  return { total: all.reduce((a, b) => a + b.size, 0), local, biggest: all.slice(0, 5) };
}
