// Kopia zapasowa w chmurze (2026-11-11) — czysta logika bez Firestore/AsyncStorage
// (te w `services/cloudBackup.ts`), żeby dała się przetestować.
//
// Dlaczego: CAŁE dane sapp2 (finanse z zaimportowaną historią z sapp, humor,
// zadania, pojazdy, subskrypcje, praca, pamięć produktów/sprzedawców) żyły
// WYŁĄCZNIE w AsyncStorage telefonu — Firestore był podpięty tylko do ręcznych
// testów. Zgubiony telefon / reinstalacja / "wyczyść dane" = utrata wszystkiego.
// Zamiast pełnego dwukierunkowego syncu (konflikty, kolejka offline — świadomie
// odłożone, patrz NEXT_STEPS "Offline-first, BEZ auto-sync") — JEDNOKIERUNKOWE
// zdjęcie całego AsyncStorage, bez konfliktów.

export const BACKUP_KEY_PREFIX = 'cloud_backup_';
// Firestore: max 1 MiB na dokument. 300k znaków UTF-16 = max ~900 KB nawet dla
// 3-bajtowych znaków w UTF-8 (polskie litery to 2 bajty) — bezpieczny zapas.
export const BACKUP_CHUNK_CHARS = 300_000;

// Sesja logowania Firebase (`firebase:authUser…`) NIE wchodzi do kopii —
// przywrócenie cudzej/starej sesji nadpisałoby bieżące logowanie. Własne
// klucze kopii (data ostatniej kopii, włącznik) też nie.
// Klucze usuniętych funkcji — poza kopią; `dropRetiredKeys` (services/retiredKeys.ts) kasuje je przy starcie.
// 2026-12-20: nawyki (woda/słodycze/trening) — store bez UI od 2026-11-09.
export const RETIRED_KEYS = ['habits-store-v1'];

export function shouldBackupKey(key: string): boolean {
  // `sync-*` (2026-11-13): stan synchronizacji jest per urządzenie — po przywróceniu
  // kopii (np. na nowym telefonie) synchronizacja ma zacząć od pełnego scalenia.
  // `cache-*` (2026-11-22): dane do odtworzenia w każdej chwili (np. ikony appek) — bez sensu w kopii.
  // `data-owner-uid` (2026-12-26): czyje dane są w TYM telefonie — z cudzej kopii skasowałoby wszystko przy starcie.
  // `gcal_access_token` (2026-11-29): token Google wygasa po godzinie — w kopii bez sensu, a to dostęp do konta.
  return !key.startsWith('firebase:') && !key.startsWith(BACKUP_KEY_PREFIX) && !key.startsWith('sync-') && !key.startsWith('cache-')
    && key !== 'gcal_access_token' && key !== 'data-owner-uid' && !RETIRED_KEYS.includes(key);
}

// Klucze opisujące TEN telefon (2027-01-01): są w kopii, ale przywracanie ich nie rusza. Numery kalendarzy z innego aparatu
// wskazują na nic, a `chosen` blokował ponowne zaznaczenie — wydarzenia z kalendarza telefonu znikały po cichu. Podobnie zgoda
// na Kalendarz Google, wylogowanie, strażnik i dzienniki tego urządzenia.
export const DEVICE_KEYS = ['device-calendars-v1', 'gcal-connected', 'signed-out', 'guardian-v1', 'error-log-v1', 'error-report-state', 'bg-activity-v1'];
export const shouldRestoreKey = (key: string): boolean => shouldBackupKey(key) && !DEVICE_KEYS.includes(key);

export function chunkString(s: string, size: number = BACKUP_CHUNK_CHARS): string[] {
  if (s.length === 0) return [''];
  const out: string[] = [];
  for (let i = 0; i < s.length; i += size) out.push(s.slice(i, i + size));
  return out;
}

export interface BackupSummary {
  expenses: number;
  mood: number;
  tasks: number;
  subscriptions: number;
  vehicles: number;
  /** liczby wszystkich części (partCounts) — od 2026-11-29; starsze kopie nie mają */
  parts?: Record<string, number>;
}

// Liczby do potwierdzenia przed przywróceniem ("Kopia z 11 lis 14:32: 1203
// wydatki, 87 wpisów humoru…") — user musi widzieć CO nadpisze, zanim nadpisze.
function countIn(entries: Record<string, string>, key: string, field: string): number {
  try {
    const v = JSON.parse(entries[key] ?? 'null')?.state?.[field];
    return Array.isArray(v) ? v.length : 0;
  } catch {
    return 0;
  }
}

export function summarizeSnapshot(entries: Record<string, string>): BackupSummary {
  return {
    expenses: countIn(entries, 'expenses-store-v1', 'expenses'),
    mood: countIn(entries, 'mood-store-v1', 'entries'),
    tasks: countIn(entries, 'calendar-store-v1', 'tasks'),
    subscriptions: countIn(entries, 'subscriptions-storage', 'subscriptions'),
    vehicles: countIn(entries, 'vehicles-storage', 'vehicles'),
    parts: partCounts(entries),
  };
}

// ── Co jest w kopii (2026-11-29, user: "sprawdźmy, czy wszystkie dane, które zbieramy, faktycznie zapisują się
// w kopii") ─────────────────────────────────────────────────────────────────────────────────────────────────────
// Każdy klucz pamięci appki należy do jednej części (dane usera, z licznikiem) albo do ustawień. Ustawienia →
// Dane → „Co jest w kopii” pokazuje liczby: teraz vs w ostatniej kopii. __tests__/backupCoverage.test.ts pilnuje,
// żeby każdy store z `persist` był tu przypisany — nowy store bez wpisu = test czerwony.
const len = (v: unknown) => (Array.isArray(v) ? v.length : 0);
const nkeys = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v).length : 0);

export interface BackupPart { id: string; label: string; keys: string[]; count: (st: any) => number }
export const BACKUP_PARTS: BackupPart[] = [
  { id: 'expenses', label: 'Wydatki i wpływy', keys: ['expenses-store-v1'], count: (s) => len(s?.expenses) },
  { id: 'calendar', label: 'Zadania i wydarzenia', keys: ['calendar-store-v1'], count: (s) => len(s?.tasks) + len(s?.events) },
  { id: 'mood', label: 'Humor', keys: ['mood-store-v1'], count: (s) => len(s?.entries) },
  { id: 'wellbeing', label: 'Samopoczucie i bóle', keys: ['wellbeing-v1'], count: (s) => len(s?.days) + len(s?.pains) },
  { id: 'good', label: 'Dobre rzeczy z dnia', keys: ['good-things-v1'], count: (s) => len(s?.items) },
  { id: 'notes', label: 'Notatki (z rysunkami)', keys: ['notes-v1'], count: (s) => len(s?.notes) },
  { id: 'vehicles', label: 'Pojazdy: tankowania, serwis, licznik', keys: ['vehicles-storage'],
    count: (s) => (Array.isArray(s?.vehicles) ? s.vehicles.reduce((a: number, v: any) => a + 1 + len(v?.fuelLog) + len(v?.maintenance) + len(v?.odometerLog), 0) : 0) },
  { id: 'subs', label: 'Stałe opłaty', keys: ['subscriptions-storage'], count: (s) => len(s?.subscriptions) + len(s?.dismissedBills) },
  { id: 'replace', label: 'Wymiany domowe', keys: ['replacements-v1'], count: (s) => len(s?.items) },
  { id: 'warranties', label: 'Gwarancje i zwroty (bez zdjęć)', keys: ['warranties-v1'], count: (s) => len(s?.items) },
  { id: 'work', label: 'Praca (pracodawcy, potwierdzone miesiące)', keys: ['work-storage'],
    count: (s) => (Array.isArray(s?.employers) ? s.employers.reduce((a: number, e: any) => a + 1 + nkeys(e?.confirmedMonths), 0) : 0) },
  { id: 'health', label: 'Sen, kroki, waga (dni)', keys: ['health-store-v1'], count: (s) => nkeys(s?.history) + len(s?.manualWeights) },
  { id: 'budgets', label: 'Budżety', keys: ['budgets-v1'], count: (s) => len(s?.budgets) },
  { id: 'collection', label: 'Karty miesięcy i rekordy', keys: ['collection-v1'], count: (s) => nkeys(s?.healthLog) + nkeys(s?.manual) + nkeys(s?.confirmed) },
  { id: 'facts', label: 'Ciekawostki (przeczytane, znane)', keys: ['facts-v1'], count: (s) => len(s?.seen) + len(s?.known) },
  { id: 'people', label: 'Osoby (kto płacił)', keys: ['people-v1'], count: (s) => len(s?.people) },
  { id: 'bank', label: 'Płatności z banku (historia)', keys: ['bank-queue-v1'], count: (s) => len(s?.pending) + len(s?.history) },
  { id: 'rules', label: 'Reguły kategorii', keys: ['category-rules-v1'], count: (s) => len(s?.rules) },
  { id: 'cats', label: 'Kategorie (własne, zmiany)', keys: ['categories-v1'],
    count: (s) => nkeys(s?.prefs?.overrides) + len(s?.prefs?.added?.food) + len(s?.prefs?.added?.var) },
  { id: 'screen', label: 'Czas z telefonem (dni)', keys: ['screen-time-v1'], count: (s) => nkeys(s?.days) },
  { id: 'appcats', label: 'Kategorie appek (rozrywka itd.)', keys: ['app-categories-v1'], count: (s) => nkeys(s?.cats) + nkeys(s?.fun) },
  { id: 'battery', label: 'Bateria (historia)', keys: ['device-battery-v1'], count: (s) => len(s?.phoneLog) + len(s?.watchLog) },
  { id: 'merchants', label: 'Pamięć sprzedawców', keys: ['merchant_memory_v1'], count: (s) => nkeys(s) },
  // Od 2026-12-06 jeden store `product-memory-v1` (store/productMemoryStore.ts); stare luźne klucze
  // `product_*` zostają, żeby stara kopia się przywróciła (store wlewa je przy wczytaniu).
  { id: 'products', label: 'Pamięć produktów (nazwy, kategorie, ceny, wagi)', keys: ['product-memory-v1', 'product_name_aliases', 'product_price_memory', 'product_weight_memory', 'product_foodsubcat_memory', 'product_nonfood_memory'],
    count: (s) => (s && typeof s === 'object' && 'aliases' in s ? nkeys(s.aliases) + nkeys(s.foodSubcat) + nkeys(s.nonFood) + nkeys(s.price) + nkeys(s.weight) + nkeys(s.receipts) : nkeys(s)) },
  { id: 'paycheck', label: 'Rozpoznawanie wypłat', keys: ['paycheck_sender_keys', 'paycheck_sender_employer'], count: (s) => len(s) + nkeys(s) },
  { id: 'profile', label: 'Profil i cel kroków', keys: ['profile-v1'], count: (s) => (s?.name || s?.birthDate || s?.heightCm || s?.stepsGoal ? 1 : 0) },
  { id: 'balance', label: 'Saldo (korekta)', keys: ['balance-v1'], count: (s) => (typeof s?.offset === 'number' ? 1 : 0) },
  { id: 'payday', label: 'Do wypłaty (co się liczy)', keys: ['payday-v1'], count: (s) => len(s?.off) + len(s?.own) + nkeys(s?.amounts) + (s?.keep > 0 ? 1 : 0) },
];
/** Ustawienia i stan appki — też w kopii, pokazywane jedną linią. */
export const BACKUP_SETTINGS_KEYS = [
  'anim-v1', 'popups-v1', 'bill-reminder-v1', 'numpad-v1', 'background-refresh-v1', 'countdown-storage', 'dashboard-layout-v1', 'fact-tile-v1', 'guardian-v1',
  'insight-seen-v1', 'mood-reminder-v1', 'note-view-v1', 'pen-v1', 'task-draft-v1', 'form-draft-v1', 'task-nudge-v1', 'thresholds-v1',
  'weather-store-v1', 'widget-settings-v1', 'tag-prefs-v1', 'device-calendars-v1', 'modules-v1', 'onboarding-v1', 'haptics_enabled_v1', 'haptics_strength_v1', 'error-log-v1',
];

const stateOf = (raw: string | undefined): any => {
  if (raw == null) return undefined;
  try { const v = JSON.parse(raw); return v && typeof v === 'object' && 'state' in v ? v.state : v; } catch { return undefined; }
};

/** Liczba pozycji w każdej części (id → liczba); -1 = brak klucza w danych. */
export function partCounts(entries: Record<string, string>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of BACKUP_PARTS) {
    const present = p.keys.filter((k) => entries[k] != null);
    out[p.id] = present.length ? present.reduce((a, k) => a + p.count(stateOf(entries[k])), 0) : -1;
  }
  out.settings = BACKUP_SETTINGS_KEYS.filter((k) => entries[k] != null).length;
  return out;
}

/** Części, które w poprzedniej kopii coś miały (min. 5 pozycji), a teraz są puste — nazwy do pokazania. */
export function lostParts(before: Record<string, number>, now: Record<string, number>): string[] {
  return BACKUP_PARTS.filter((p) => (before[p.id] ?? 0) >= 5 && (now[p.id] ?? -1) <= 0).map((p) => p.label);
}

/** Nowy telefon: która kopia jest pełniejsza, najnowsza czy odłożona z poprzedniego telefonu. null = nie ma czego przywracać. */
export function pickOldPhoneBackup<T extends { backupId: string; summary?: BackupSummary }>(latest: T | null, kept: T | null): T | null {
  const best = kept && latest && lostParts(kept.summary?.parts ?? {}, latest.summary?.parts ?? {}).length ? kept : latest ?? kept;
  const x = best?.summary;
  if (!x) return null;
  const any = x.parts ? BACKUP_PARTS.some((p) => p.id !== 'battery' && (x.parts![p.id] ?? 0) >= 5) : x.expenses + x.mood + x.tasks + x.subscriptions + x.vehicles > 0;
  return any ? best : null;
}

/** Klucze w danych, których nie zna ani BACKUP_PARTS, ani BACKUP_SETTINGS_KEYS (też idą do kopii). */
export function otherKeys(entries: Record<string, string>): string[] {
  // język i motyw: na komputerze leżą obok danych, pod technicznymi nazwami
  const known = new Set([...BACKUP_PARTS.flatMap((p) => p.keys), ...BACKUP_SETTINGS_KEYS, 'lang-pref', 'theme-pref']);
  return Object.keys(entries).filter((k) => shouldBackupKey(k) && !known.has(k)).sort();
}

export function isBackupDue(lastAtIso: string | null, now: Date, everyHours: number): boolean {
  if (!lastAtIso) return true;
  const last = Date.parse(lastAtIso);
  if (Number.isNaN(last)) return true;
  if (last - now.getTime() > 3600_000) return true; // data telefonu była przestawiona do przodu: kopie stałyby do tamtego dnia
  return now.getTime() - last >= everyHours * 3600_000;
}

// ── Kopia do pliku (2026-11-14) ─────────────────────────────────────────────
// Ten sam format co kopia w chmurze: { app, version, createdAt, entries }.
export const LOCAL_BACKUP_EVERY_DAYS = 7;
export const LOCAL_BACKUP_KEEP = 4;
const FILE_RE = /^sapp2-kopia-(\d{4}-\d{2}-\d{2})(?:-(\d{4}))?\.json$/;

export function backupFileName(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `sapp2-kopia-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.json`;
}

export function buildBackupFile(entries: Record<string, string>, now: Date): string {
  return JSON.stringify({ app: 'sapp2', version: 1, createdAt: now.toISOString(), entries });
}

/** Odczyt pliku kopii (z eksportu albo z chmury). Rzuca czytelny błąd zamiast zgadywać. */
export function parseBackupFile(text: string): { createdAt: string | null; entries: Record<string, string> } {
  let j: any;
  try { j = JSON.parse(text); } catch { throw new Error('To nie jest plik kopii Sapp (zły JSON).'); }
  const e = j?.entries;
  if (!e || typeof e !== 'object' || Array.isArray(e)) throw new Error('To nie jest plik kopii Sapp (brak danych).');
  const entries: Record<string, string> = {};
  for (const [k, v] of Object.entries(e)) if (typeof v === 'string' && shouldBackupKey(k)) entries[k] = v;
  if (Object.keys(entries).length === 0) throw new Error('Plik kopii jest pusty.');
  return { createdAt: typeof j.createdAt === 'string' ? j.createdAt : null, entries };
}

/** Nazwy starych automatycznych kopii do usunięcia (zostaje `keep` najnowszych). */
export function filesToPrune(names: string[], keep: number = LOCAL_BACKUP_KEEP): string[] {
  const ours = names.filter((n) => FILE_RE.test(n)).sort().reverse();
  return ours.slice(keep);
}
