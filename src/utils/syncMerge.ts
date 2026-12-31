// Czysta logika synchronizacji (2026-11-13, user: "flow pomiędzy telefonem,
// komputerem i zegarkiem... ma działać smooth"). services/cloudSync.ts robi sieć,
// tu tylko decyzje — testowalne bez Firestore.
//
// Model: każdy element kolekcji = dokument users/{uid}/{kolekcja}/{id} z polami
// elementu + `_u` (ms, czas wysłania) + opcjonalnie `_deleted: true` (znacznik
// usunięcia — zostaje w chmurze, żeby inne urządzenie nie "wskrzesiło" elementu).
// Konflikt: wygrywa nowsza zmiana (lokalnie: updatedAt elementu; zdalnie: `_u`).

export interface SyncItem { id: string; updatedAt?: string | number; createdAt?: string | number }
export interface RemoteDoc { id: string; data: Record<string, any> }

// JSON z posortowanymi kluczami — porównanie lokalnego i zdalnego bez względu na
// kolejność pól (Firestore jej nie zachowuje); `undefined` pomijane jak w JSON.
export function stableStringify(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  if (Array.isArray(v)) return `[${v.map((x) => (x === undefined ? 'null' : stableStringify(x))).join(',')}]`;
  const o = v as Record<string, unknown>;
  const keys = Object.keys(o).filter((k) => o[k] !== undefined).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(o[k])}`).join(',')}}`;
}

export function stripMeta<T>(data: Record<string, any>, id: string): T {
  const { _u, _deleted, _s, ...rest } = data;
  return { ...rest, id } as T;
}

// updatedAt bywa ISO (zadania, wydatki) albo ms (pojazdy, subskrypcje).
export function localTime(item: SyncItem): number {
  const v = (item.updatedAt ?? item.createdAt) as unknown;
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const t = Date.parse(typeof v === 'string' ? v : '');
  return Number.isFinite(t) ? t : 0;
}

export interface MergePlan<T> {
  items: T[];          // nowy stan lokalny
  push: T[];           // do wysłania (lokalne nowe/nowsze)
  pushDeletes: string[]; // lokalne usunięcia do zapisania w chmurze
  changedLocal: boolean;
}

// Pierwsze scalenie po zalogowaniu/starcie: lokalny stan + cała kolekcja z chmury
// + lokalne znaczniki usunięć (id → ms) zrobione offline.
export function planInitialMerge<T extends SyncItem>(
  local: T[],
  remote: RemoteDoc[],
  localDeletes: Record<string, number>,
  // po przywróceniu kopii: element z kopii wraca, choć gdzieś go usunięto (po to się przywraca)
  restored = false,
  // elementy z listami w środku (pojazd, ból, dzień samopoczucia): zamiast „nowszy wygrywa” suma obu wersji
  sub?: string[],
): MergePlan<T> {
  const byId = new Map(local.map((x) => [x.id, x]));
  const out = new Map(byId);
  const push: T[] = [];
  const pushDeletes = new Set<string>();
  let changedLocal = false;
  const seen = new Set<string>();

  for (const r of remote) {
    seen.add(r.id);
    const rU = typeof r.data._u === 'number' ? r.data._u : 0;
    const loc = byId.get(r.id);
    const delAt = localDeletes[r.id];
    if (r.data._deleted) {
      if (delAt != null) continue; // obie strony usunęły
      if (loc && (restored || localTime(loc) > rU)) { push.push(loc); continue; } // edytowane lokalnie po usunięciu gdzie indziej
      if (loc) { out.delete(r.id); changedLocal = true; }
      continue;
    }
    if (delAt != null) {
      if (delAt >= rU) { pushDeletes.add(r.id); out.delete(r.id); }
      else { out.set(r.id, stripMeta<T>(r.data, r.id)); changedLocal = true; } // zdalna edycja nowsza niż lokalne usunięcie
      continue;
    }
    const remoteItem = stripMeta<T>(r.data, r.id);
    if (!loc) { out.set(r.id, remoteItem); changedLocal = true; continue; }
    if (stableStringify(loc) === stableStringify(remoteItem)) continue;
    if (sub) {
      const merged = mergeItem(loc, remoteItem, undefined, sub), m = stableStringify(merged);
      if (m !== stableStringify(loc)) { out.set(r.id, merged); changedLocal = true; }
      if (m !== stableStringify(remoteItem)) push.push(merged);
      continue;
    }
    // czas EDYCJI obu stron; `_u` (czas wysłania) tylko, gdy element nie ma własnego
    if (localTime(loc) > (localTime(remoteItem) || rU)) push.push(loc);
    else { out.set(r.id, remoteItem); changedLocal = true; }
  }
  for (const loc of local) if (!seen.has(loc.id)) push.push(loc); // nigdy niewysłane
  for (const id of Object.keys(localDeletes)) if (!seen.has(id)) pushDeletes.add(id);

  return { items: [...out.values()], push, pushDeletes: [...pushDeletes], changedLocal };
}

// Różnica między ostatnio zsynchronizowanym a bieżącym stanem lokalnym (po
// każdej zmianie w store) — co wysłać.
export function diffLocal<T extends SyncItem>(
  current: T[],
  lastSent: Map<string, string>,
): { upserts: T[]; deletes: string[] } {
  const upserts: T[] = [];
  const ids = new Set<string>();
  for (const it of current) {
    ids.add(it.id);
    if (lastSent.get(it.id) !== stableStringify(it)) upserts.push(it);
  }
  const deletes = [...lastSent.keys()].filter((id) => !ids.has(id));
  return { upserts, deletes };
}

// Zastosowanie zmian z chmury (onSnapshot) do lokalnej listy. Zmiana zdalna jest
// odrzucana, gdy lokalny element ma nowszą, jeszcze niewysłaną edycję.
export function applyRemote<T extends SyncItem>(
  local: T[],
  changes: RemoteDoc[],
  pendingLocal: Set<string>,
): { items: T[]; applied: { id: string; item: T | null }[]; stale: string[] } {
  const stale: string[] = [];
  const map = new Map(local.map((x) => [x.id, x]));
  const applied: { id: string; item: T | null }[] = [];
  for (const c of changes) {
    if (pendingLocal.has(c.id)) continue;
    if (c.data._deleted) {
      if (map.has(c.id)) { map.delete(c.id); applied.push({ id: c.id, item: null }); }
      continue;
    }
    const item = stripMeta<T>(c.data, c.id);
    const cur = map.get(c.id);
    if (cur && stableStringify(cur) === stableStringify(item)) continue;
    // Starsza wersja z chmury nie nadpisuje nowszej lokalnej (2026-11-15, user: przy
    // rysowaniu "utnie kreskę... cofnie"): potwierdzenie z serwera zapisu kreski A
    // przychodzi, gdy lokalnie jest już kreska B, której synchronizacja jeszcze nie
    // wzięła do kolejki — bez tego B znikała. Lokalna nowsza wersja i tak pójdzie do
    // chmury przy najbliższym porównaniu.
    if (cur && localTime(cur) > localTime(item)) { stale.push(c.id); continue; }   // chmura ma starszą → wyślij swoją jeszcze raz
    map.set(c.id, item);
    applied.push({ id: c.id, item });
  }
  return { items: [...map.values()], applied, stale };
}

// ── Dwie zmiany tego samego elementu (2026-12-26) ─────────────────────────────
// Pojazd i praca to po JEDNYM dokumencie z listami w środku. Tankowanie z telefonu bez zasięgu i serwis wpisany na
// komputerze to dwie zmiany tego samego dokumentu: ostatnia wysłana kasowała drugą. Listy łączymy wpis po wpisie,
// `base` = skróty wpisów z ostatniej zgodnej wersji (czego tam nie ma, jest nowe; czego brakuje, usunięto; inny
// skrót = edytowano).
export type SubBase = Record<string, Record<string, string>>;
type Row = Record<string, any>;
const rowsOf = (v: unknown): Map<string, unknown> =>
  Array.isArray(v) ? new Map(v.filter((x) => typeof x === 'string' || (x && x.id != null)).map((x) => [typeof x === 'string' ? x : String(x.id), x]))
    : v && typeof v === 'object' ? new Map(Object.entries(v)) : new Map();
// `'*'` na liście = także zwykłe pola elementu łączone pole po polu (2026-12-27: telefon wpisał sen, komputer samopoczucie
// tego samego dnia → zostaje jedno i drugie). Pola, które mają sens tylko razem, idą z jednej strony.
const COUPLED: Record<string, string> = { runs: 'text', lists: 'text', canvasRatio: 'strokes', unit: 'every',
  completedAt: 'status', deletedAt: 'status', billingDay: 'nextBillingDate', missedCycles: 'nextBillingDate',
  receiptItems: 'amount', receiptTotal: 'amount', bankPaid: 'amount', originalAmount: 'amount', originalCurrency: 'amount', foodSubcat: 'expenseCategory', fixedCategory: 'expenseCategory' };
const META = new Set(['id', 'createdAt', 'updatedAt']);
const plainFields = (keys: string[], fields: string[]) => [...new Set(keys.filter((k) => !META.has(k) && !fields.includes(k)).map((k) => COUPLED[k] ?? k))];
const groupOf = (k: string) => [k, ...Object.keys(COUPLED).filter((c) => COUPLED[c] === k)];
export const groupHash = (item: Row, k: string) => itemHash(groupOf(k).map((x) => item?.[x]));
export const subBaseOf = (item: unknown, fields: string[]): SubBase =>
  Object.fromEntries(fields.map((f) => [f, f === '*'
    ? Object.fromEntries(plainFields(Object.keys((item as Row) ?? {}), fields).map((k) => [k, groupHash(item as Row, k)]))
    : Object.fromEntries([...rowsOf((item as Row)?.[f])].map(([k, v]) => [k, itemHash(v)]))]));

export function mergeItem<T extends SyncItem>(local: T, remote: T, base: SubBase | undefined, fields: string[]): T {
  const localNewer = localTime(local) >= localTime(remote);
  const top = (localNewer ? local : remote) as Row, other = (localNewer ? remote : local) as Row;
  const out: Row = { ...top };
  // Bez bazy (element nowy na obu urządzeniach): brakujące pola dobierane z drugiej strony.
  const plain = fields.includes('*') ? base?.['*'] ?? {} : undefined;
  if (plain) {
    for (const k of plainFields([...Object.keys(top), ...Object.keys(other)], fields)) {
      const mine = groupHash(top, k), theirs = groupHash(other, k);
      if (mine === theirs || mine !== (plain[k] ?? itemHash(groupOf(k).map(() => undefined)))) continue; // zmienione w nowszej wersji → zostaje
      for (const x of groupOf(k)) { if (other[x] === undefined) delete out[x]; else out[x] = other[x]; }
    }
  }
  for (const f of fields) {
    if (f === '*') continue;
    const a = rowsOf(top[f]), b = rowsOf(other[f]);
    if (!a.size && !b.size) continue;
    const old = base?.[f] ?? {};
    const rows = new Map<string, unknown>();
    for (const [k, v] of a) {
      if (!b.has(k)) { if (!(k in old)) rows.set(k, v); continue; }
      rows.set(k, k in old && itemHash(v) === old[k] ? b.get(k) : v); // tu bez zmian → bierzemy wersję z drugiej strony
    }
    for (const [k, v] of b) if (!a.has(k) && !(k in old)) rows.set(k, v);
    out[f] = Array.isArray(top[f] ?? other[f]) ? [...rows.values()] : Object.fromEntries(rows);
  }
  return out as T;
}

// Dokumenty ustawień (saldo, kategorie, waga…): zmienione po obu stronach łączymy pole po polu.
export const fieldHashes = (doc: Row): Record<string, string> =>
  Object.fromEntries(Object.entries(doc).filter(([, v]) => v !== undefined).map(([k, v]) => [k, itemHash(v)]));
// `both` = pola, które da się zsumować (np. waga po godzinie wpisu): (wygrywająca, druga strona).
export type FieldMerge = Record<string, (win: any, lose: any) => unknown>;
const blank = (v: any) => !v || (typeof v === 'object' && !Object.keys(v).length);
export function mergeFields(local: Row, remote: Row, base: Record<string, string>, prefer: 'local' | 'remote' = 'local', both: FieldMerge = {}): Row {
  const out: Row = {};
  for (const k of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const l = local[k], r = remote[k];
    if (!(k in remote) || r === undefined) { out[k] = l; continue; }
    if (!(k in local) || l === undefined) { out[k] = r; continue; }
    const lh = itemHash(l), rh = itemHash(r);
    // Pierwsze spotkanie dwóch urządzeń (brak wspólnej wersji): domyślne 0 / puste nie kasuje wpisanego salda (2026-12-27).
    const localFirst = base[k] == null && blank(l) !== blank(r) ? blank(r) : prefer === 'local';
    const [win, lose] = localFirst ? [l, r] : [r, l];
    out[k] = lh === rh || rh === base[k] ? l : lh === base[k] ? r : both[k] ? both[k](win, lose) : win;
  }
  return out;
}

// Dokument z mapami w środku (pamięć produktów): łączony klucz po kluczu (2026-12-27: poprawka nazwy zrobiona bez sieci ginęła,
// a usunięta wracała po dowolnej zmianie na drugim urządzeniu). Baza = skróty `pole + klucz` z ostatniej zgodnej wersji.
const DEEP = '\u0001';
export const deepHashes = (doc: Row): Record<string, string> =>
  Object.fromEntries(Object.entries(doc).flatMap(([f, m]) => Object.entries((m ?? {}) as Row).map(([k, v]) => [`${f}${DEEP}${k}`, itemHash(v)])));
export function mergeDeep(local: Row, remote: Row, base: Record<string, string>, prefer: 'local' | 'remote' = 'local'): Row {
  const out: Row = {};
  for (const f of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const l = (local[f] ?? {}) as Row, r = (remote[f] ?? {}) as Row;
    const m: Row = {};
    for (const k of new Set([...Object.keys(l), ...Object.keys(r)])) {
      const old = base[`${f}${DEEP}${k}`];
      const inL = k in l, inR = k in r;
      if (inL && inR) { const lh = itemHash(l[k]), rh = itemHash(r[k]); m[k] = lh === rh || rh === old ? l[k] : lh === old ? r[k] : prefer === 'local' ? l[k] : r[k]; continue; }
      const only = inL ? l[k] : r[k];
      if (old == null || itemHash(only) !== old) m[k] = only; // nowe albo zmienione; bez zmian = druga strona usunęła
    }
    out[f] = m;
  }
  return out;
}

// ── Synchronizacja przyrostowa (2026-11-13, wydatki itd.) ──────────────────────
// Przy tysiącach wydatków pełne pobranie kolekcji przy każdym starcie zjadłoby
// darmowy limit odczytów Firestore. Zamiast tego per kolekcja trzymamy lokalnie
// (AsyncStorage): skrót (hash) każdego elementu ostatnio zgodnego z chmurą +
// znacznik czasu serwera ostatniej widzianej zmiany. Start = wyślij lokalne różnice
// względem skrótów + pobierz tylko dokumenty zmienione po znaczniku.

// cyrb53 — szybki 53-bitowy skrót tekstu (nie kryptograficzny; tu tylko "czy się zmieniło").
export function hashStr(str: string): string {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
// Skrót pamiętany na obiekcie (2026-12-27): każdy powrót do appki liczył skróty całej listy od zera (5500 wydatków =
// ok. 0,3 s zajętego JS). Store'y nie zmieniają obiektów w miejscu — zmiana to zawsze nowy obiekt.
const hashOf = new WeakMap<object, string>();
export const itemHash = (item: unknown): string => {
  if (item === null || typeof item !== 'object') return hashStr(stableStringify(item));
  let h = hashOf.get(item);
  if (h == null) { h = hashStr(stableStringify(item)); hashOf.set(item, h); }
  return h;
};

// Różnica stanu lokalnego względem znanych skrótów. `refs` — ten sam obiekt co
// ostatnio (zustand nie kopiuje niezmienionych elementów) = bez liczenia skrótu.
export function diffByHash<T extends SyncItem>(
  current: T[],
  known: Map<string, string>,
  refs?: Map<string, T>,
): { upserts: { item: T; hash: string }[]; deletes: string[] } {
  const upserts: { item: T; hash: string }[] = [];
  const ids = new Set<string>();
  for (const it of current) {
    ids.add(it.id);
    if (refs && refs.get(it.id) === it && known.has(it.id)) continue;
    const h = itemHash(it);
    if (refs) refs.set(it.id, it);
    if (known.get(it.id) !== h) upserts.push({ item: it, hash: h });
  }
  const deletes = [...known.keys()].filter((id) => !ids.has(id));
  return { upserts, deletes };
}

// Pojedynczy dokument (np. podsumowanie zdrowia, saldo): co zrobić przy starcie.
// local/remote = skróty treści; last = skrót ostatnio zgodnego stanu (null = nigdy).
// Pusty dokument (np. komputer bez danych z zegarka) NIGDY nie nadpisuje pełnego;
// przy pierwszym spotkaniu dwóch pełnych wygrywa nowszy znacznik (`stamp`, ms).
export interface DocSide { hash: string; empty: boolean; stamp: number }
export function planDocMerge(local: DocSide | null, last: string | null, remote: DocSide | null): 'push' | 'pull' | 'none' {
  if (remote == null) return local != null && !local.empty ? 'push' : 'none';
  if (local != null && local.hash === remote.hash) return 'none';
  if (local == null || local.empty) return remote.empty ? 'none' : 'pull';
  if (remote.empty) return 'push';
  if (last == null) return local.stamp > remote.stamp ? 'push' : 'pull'; // pierwszy raz na tym urządzeniu
  return planDocMergeKnown(local.hash, last);
}
function planDocMergeKnown(local: string, last: string): 'push' | 'pull' {
  if (local === last) return 'pull'; // tu bez zmian → zmiana z innego urządzenia
  return 'push';                     // zmienione tu (offline) → wygrywa lokalne
}
