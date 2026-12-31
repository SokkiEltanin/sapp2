// Duże wartości w wersji na komputer (2026-12-31): localStorage ma ~5 MB na całą stronę, a dwa–trzy lata wydatków z paragonami
// to więcej i zapis przepadał. IndexedDB ma setki MB. Używa tego wyłącznie safeStorage.ts; telefon nie ma `indexedDB` i zostaje
// przy AsyncStorage w kawałkach. Jeden rekord = cała wartość klucza (zapis jest niepodzielny).
const DB = 'sapp2-big', TABLE = 'kv';
export const hasBig = (): boolean => { try { return typeof indexedDB !== 'undefined' && !!indexedDB; } catch { return false; } };

let opening: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  if (!opening) {
    opening = new Promise<IDBDatabase>((ok, no) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => { r.result.createObjectStore(TABLE); };
      r.onsuccess = () => { const db = r.result; db.onclose = () => { opening = null; }; db.onversionchange = () => { db.close(); opening = null; }; ok(db); };
      r.onerror = () => no(r.error);
      r.onblocked = () => no(new Error('indexedDB zajęte'));
    });
    opening.catch(() => { opening = null; });
  }
  return opening;
}
async function run<T>(mode: IDBTransactionMode, job: (t: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((ok, no) => {
    const tx = db.transaction(TABLE, mode);
    const r = job(tx.objectStore(TABLE));
    tx.oncomplete = () => ok(r.result);
    tx.onerror = () => no(tx.error ?? r.error);
    tx.onabort = () => no(tx.error ?? new Error('zapis przerwany'));
  });
}
export const bigGet = async (key: string): Promise<string | null> => { const v = await run<unknown>('readonly', (t) => t.get(key)); return typeof v === 'string' ? v : null; };
export const bigSet = async (key: string, value: string): Promise<void> => { await run('readwrite', (t) => t.put(value, key)); };
export const bigRemove = async (key: string): Promise<void> => { await run('readwrite', (t) => t.delete(key)); };
/** Wylogowanie na inne konto i usunięcie konta: duże dane też znikają. */
export const bigClear = async (): Promise<void> => { if (hasBig()) await run('readwrite', (t) => t.clear()); };
