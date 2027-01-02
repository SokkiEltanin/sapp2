import AsyncStorage from '@react-native-async-storage/async-storage';
import { logError } from '@/services/errorLog';
import { readLogical, writeLogical, freezeStores } from '@/services/safeStorage';
import * as FileSystem from 'expo-file-system/legacy';
import { getDoc, setDoc, deleteDoc } from 'firebase/firestore';
import { withTimeout, auth } from '@/firebase';
import { isCloudBlocked, resetSyncState, startCloudSync, stopCloudSync, syncedStoreKeys, tooBig } from '@/services/cloudSync';
import { userDoc } from '@/utils/userData';
import { ALL_PERSISTED_STORES } from '@/store/allStores';
import { useNotesStore } from '@/store/notesStore';
import type { Note } from '@/types/notes';
import { useHealthStore } from '@/store/healthStore';
import { useModulesStore } from '@/store/modulesStore';
import { useOnboardingStore } from '@/store/onboardingStore';
import { resetPaycheckSendersCache } from '@/utils/paycheckSenders';
import {
  shouldBackupKey, shouldRestoreKey, pickOldPhoneBackup, chunkString, summarizeSnapshot, lostParts, isBackupDue,
  BACKUP_KEY_PREFIX, type BackupSummary,
} from '@/utils/backupSnapshot';

// Kopia zapasowa w chmurze (2026-11-11) — patrz utils/backupSnapshot.ts po
// "dlaczego". Firestore, ta sama ścieżka per-user co calendarService
// (`users/{uid}/...`): `backup/meta` + `backup/<backupId>_<i>` (kawałki JSON-a).
// Nowe kawałki zapisywane POD NOWYM id, potem meta przełączana, dopiero potem
// stare kawałki kasowane — przerwany upload nigdy nie zostawia meta wskazującej
// na niekompletną kopię.
const COL = 'backup';
const LAST_AT_KEY = `${BACKUP_KEY_PREFIX}last_at`;
const AUTO_KEY = `${BACKUP_KEY_PREFIX}auto`;
const AUTO_EVERY_HOURS = 6;
const PRE_RESTORE_FILE = `${FileSystem.documentDirectory ?? ''}sapp2-przed-przywroceniem.json`;

export interface BackupMeta {
  backupId: string;
  chunkCount: number;
  createdAt: string;
  chars: number;
  summary: BackupSummary;
}

// Pełne wartości (duże store'y w kawałkach — services/safeStorage.ts, 2026-11-25): kopia
// zawiera sklejone dane, a nie znaczniki kawałków; przywracanie dzieli je z powrotem.
export async function collectEntries(): Promise<Record<string, string>> {
  return readLogical(shouldBackupKey);
}

export async function getLastBackupAt(): Promise<string | null> {
  return AsyncStorage.getItem(LAST_AT_KEY);
}

export async function isAutoBackupEnabled(): Promise<boolean> {
  return (await AsyncStorage.getItem(AUTO_KEY)) !== '0';
}

export async function setAutoBackupEnabled(on: boolean): Promise<void> {
  await AsyncStorage.setItem(AUTO_KEY, on ? '1' : '0');
}

let inFlight: Promise<BackupMeta> | null = null;

export function uploadBackup(auto = false): Promise<BackupMeta> {
  // Ręczny przycisk + automat w tym samym momencie → jedna kopia, nie dwie.
  if (inFlight) return inFlight;
  inFlight = doUpload(auto).finally(() => { inFlight = null; });
  return inFlight;
}

// Dwie wersje w chmurze (2026-11-25, "samowystarczalna na długo"): `meta` = najnowsza, `meta_prev` =
// poprzednia; usuwana jest dopiero ta sprzed dwóch. Automat NIE nadpisuje, gdy dane nagle skurczyły
// się o ponad połowę (np. coś się nie wczytało) — wtedy błąd w dzienniku, dobra kopia zostaje.
async function doUpload(auto: boolean): Promise<BackupMeta> {
  if (isCloudBlocked()) throw new Error('Trwa usuwanie konta');
  const broken: string[] = [];
  const entries = await readLogical(shouldBackupKey, broken);
  if (broken.length && auto) throw new Error(`Kopia wstrzymana: nie da się odczytać ${broken.join(', ')} — poprzednia kopia zostaje`);
  const json = JSON.stringify({ version: 1, entries });
  const chunks = chunkString(json);
  const backupId = Date.now().toString(36);

  const prevSnap = await withTimeout(getDoc(userDoc(COL, 'meta')));
  const prev = prevSnap.exists() ? (prevSnap.data() as BackupMeta) : null;
  if (auto && prev && prev.chars > 50_000 && json.length < prev.chars * 0.5) {
    throw new Error(`Kopia wstrzymana: dane mają ${Math.round(json.length / 1000)} kB, poprzednia kopia ${Math.round(prev.chars / 1000)} kB — sprawdź, czy wszystko się wczytało`);
  }
  const summary = summarizeSnapshot(entries);
  // Cała część (np. notatki) nagle pusta, choć w ostatniej kopii coś miała: automat nie zastępuje dobrej kopii (2026-12-27).
  const lost = auto && prev?.summary?.parts ? lostParts(prev.summary.parts, summary.parts ?? {}) : [];
  // Nowy telefon (nigdy nie robił kopii), a w chmurze jest pełna z poprzedniego: odkładamy ją na bok, żeby automat jej nie
  // wyparł — synchronizacja nie przenosi np. historii banku i pamięci sprzedawców. Do przywrócenia w Ustawieniach.
  // To samo, gdy cała część zniknęła: może user ją wyczyścił, może się nie wczytała — nowa kopia idzie, dobra czeka obok.
  // (Wcześniej „Wyczyść historię” banku zatrzymywało automat aż do ręcznej kopii.) Uboższa nie wypiera już odłożonej.
  let kept = await fetchKeptMeta();
  if (prev && prev.backupId !== kept?.backupId && (lost.length || !(await AsyncStorage.getItem(LAST_AT_KEY)))
    && (!kept || (!lostParts(kept.summary?.parts ?? {}, prev.summary?.parts ?? {}).length && prev.chars >= kept.chars * 0.5))) {
    const gone = kept;
    await withTimeout(setDoc(userDoc(COL, 'meta_kept'), prev));
    kept = prev;
    for (let i = 0; gone && i < gone.chunkCount; i++) await deleteDoc(userDoc(COL, `${gone.backupId}_${i}`)).catch(() => {});
  }
  const olderSnap = await withTimeout(getDoc(userDoc(COL, 'meta_prev')));
  const older = olderSnap.exists() ? (olderSnap.data() as BackupMeta) : null;

  for (let i = 0; i < chunks.length; i++) {
    await withTimeout(setDoc(userDoc(COL, `${backupId}_${i}`), { data: chunks[i] }), 30000);
  }
  const meta: BackupMeta = {
    backupId, chunkCount: chunks.length, createdAt: new Date().toISOString(),
    chars: json.length, summary,
  };
  await withTimeout(setDoc(userDoc(COL, 'meta'), meta));
  await AsyncStorage.setItem(LAST_AT_KEY, meta.createdAt);

  if (prev && prev.backupId !== backupId) {
    await withTimeout(setDoc(userDoc(COL, 'meta_prev'), prev)).catch(() => {});
    if (older && older.backupId !== prev.backupId && older.backupId !== kept?.backupId) {
      for (let i = 0; i < older.chunkCount; i++) {
        await deleteDoc(userDoc(COL, `${older.backupId}_${i}`)).catch(() => {});
      }
    }
  }
  return meta;
}

export async function fetchBackupMeta(): Promise<BackupMeta | null> {
  const snap = await withTimeout(getDoc(userDoc(COL, 'meta')));
  return snap.exists() ? (snap.data() as BackupMeta) : null;
}

/** Kopia z poprzedniego telefonu, odłożona przy pierwszej kopii na nowym (2026-12-27). */
export async function fetchKeptMeta(): Promise<BackupMeta | null> {
  const snap = await withTimeout(getDoc(userDoc(COL, 'meta_kept')));
  return snap.exists() ? (snap.data() as BackupMeta) : null;
}

// Automat: przy starcie i przy zejściu appki w tło, jeśli od ostatniej kopii
// minęło ≥6h i user nie wyłączył. Cicho — błąd (brak sieci) = spróbuje
// następnym razem.
export async function autoBackupIfDue(): Promise<void> {
  if (!(await isAutoBackupEnabled())) return;
  if (!useOnboardingStore.getState().done) return; // nowy telefon: najpierw pytanie o starą kopię (app/onboarding.tsx)
  if (!isBackupDue(await getLastBackupAt(), new Date(), AUTO_EVERY_HOURS)) return;
  await uploadBackup(true).catch((e) => { if (String(e?.message ?? '').startsWith('Kopia wstrzymana')) logError('kopia w chmurze', e); });
  // Brak sieci to nie błąd (2026-12-17, raporty: ×36 „client is offline” w 4 min) — sprawdzi przy następnej okazji.
  await verifyBackupIfDue().catch((e) => { if (!isOffline(e)) logError('sprawdzenie kopii', e); });
}
const isOffline = (e: unknown) => {
  const x = e as { code?: string; message?: string } | null;
  return x?.code === 'unavailable' || /offline|network|internet/i.test(String(x?.message ?? ''));
};

// Nadpisuje lokalne dane kopią z chmury. Przed tym zapisuje BIEŻĄCE dane do
// pliku w pamięci appki — pomyłkowe przywrócenie starszej kopii nie gubi
// nowszych danych bez śladu. Klucze, których kopia nie ma, zostają nietknięte.
// Po zapisie store'y przeładowują się z AsyncStorage (`persist.rehydrate`) —
// bez restartu appki.
async function downloadEntries(meta: BackupMeta): Promise<Record<string, string>> {
  const parts: string[] = [];
  for (let i = 0; i < meta.chunkCount; i++) {
    const snap = await withTimeout(getDoc(userDoc(COL, `${meta.backupId}_${i}`)), 30000);
    if (!snap.exists()) throw new Error('Kopia niekompletna (brak części) — nic nie zmieniono.');
    parts.push((snap.data() as { data: string }).data);
  }
  const parsed = JSON.parse(parts.join('')) as { version: number; entries: Record<string, string> };
  if (!parsed?.entries || typeof parsed.entries !== 'object') throw new Error('Nieprawidłowa kopia — nic nie zmieniono.');
  return parsed.entries;
}

// Raz w miesiącu próbne pobranie najnowszej kopii (czy da się ją odczytać w całości) — błąd
// trafia do Dziennika błędów i Stanu appki.
const VERIFY_KEY = `${BACKUP_KEY_PREFIX}verified_at`;
async function verifyBackupIfDue(): Promise<void> {
  if (!isBackupDue(await AsyncStorage.getItem(VERIFY_KEY), new Date(), 30 * 24)) return;
  const meta = await fetchBackupMeta();
  if (!meta) return;
  const entries = await downloadEntries(meta);
  if (!Object.keys(entries).length) throw new Error('Najnowsza kopia jest pusta');
  await AsyncStorage.setItem(VERIFY_KEY, new Date().toISOString());
}

export async function restoreBackup(which?: BackupMeta): Promise<BackupMeta> {
  if (which) { await applyEntries(await downloadEntries(which)); return which; }
  const latest = await fetchBackupMeta();
  if (!latest) throw new Error('Brak kopii w chmurze.');
  // Najnowsza uszkodzona → poprzednia wersja.
  let meta = latest;
  let entries: Record<string, string>;
  try {
    entries = await downloadEntries(latest);
  } catch (e) {
    const prevSnap = await withTimeout(getDoc(userDoc(COL, 'meta_prev')));
    if (!prevSnap.exists()) throw e;
    meta = prevSnap.data() as BackupMeta;
    entries = await downloadEntries(meta);
  }
  const parsed = { entries };

  await applyEntries(parsed.entries);
  return meta;
}

/** Nowy telefon po zalogowaniu: kopia z poprzedniego, jeśli jest (2027-01-01). null = nie ma albo ten telefon już robił kopie. */
export async function findOldPhoneBackup(): Promise<BackupMeta | null> {
  if (await AsyncStorage.getItem(LAST_AT_KEY)) return null;
  const [latest, kept] = await Promise.all([fetchBackupMeta(), fetchKeptMeta()]);
  return pickOldPhoneBackup(latest, kept);
}

/** Z kopii wraca tylko to, czego nie przynosi synchronizacja: historia banku, nauczone sklepy, nadawcy wypłat, ustawienia.
 *  Reszta ma w chmurze nowszą wersję, a z kopii wróciłyby też rzeczy usunięte po jej zrobieniu. */
export async function restoreToNewPhone(meta: BackupMeta): Promise<void> {
  const entries = await downloadEntries(meta);
  const synced = new Set([...syncedStoreKeys(), 'onboarding-v1']);
  const pairs = Object.entries(entries).filter(([k]) => shouldRestoreKey(k) && !synced.has(k));
  stopCloudSync();
  freezeStores(true);
  try { await writeLogical(pairs); } finally { freezeStores(false); }
  await resetSyncState(false);
  const keys = new Set(pairs.map(([k]) => k));
  await Promise.all(ALL_PERSISTED_STORES.map((s) => s as unknown as { persist: { getOptions: () => { name?: string }; rehydrate: () => Promise<void> | void } })
    .filter((s) => keys.has(s.persist.getOptions().name ?? '')).map((s) => s.persist.rehydrate()));
  // Notatka z dużym rysunkiem nie mieści się w chmurze synchronizacji, jest tylko w kopii (2027-01-02).
  try {
    const big = ((JSON.parse(entries['notes-v1'] ?? 'null')?.state?.notes ?? []) as Note[]).filter((n) => n?.id && tooBig(n));
    if (big.length) useNotesStore.setState((st) => ({ notes: [...st.notes, ...big.filter((n) => !st.notes.some((x) => x.id === n.id))] }));
  } catch (e) { logError('duże notatki z kopii', e); }
  resetPaycheckSendersCache();
  import('@/utils/haptics').then((h) => Promise.all([h.loadHapticsEnabled(), h.loadHapticStrength()])).catch(() => {});
  // Dwa wybory siedzą w synchronizowanych store'ach, ale same się nie synchronizują.
  const part = (k: string) => { try { return JSON.parse(entries[k] ?? 'null')?.state ?? {}; } catch { return {}; } };
  const brand = part('health-store-v1').brand;
  if (brand && !useHealthStore.getState().brand) useHealthStore.setState({ brand });
  if (part('modules-v1').dev === true) useModulesStore.getState().setDev(true);
  const uid = auth.currentUser?.uid;
  if (uid) startCloudSync(uid).catch(() => {});
}

// Wspólne dla chmury i pliku: zapis bieżących danych "na wszelki wypadek",
// nadpisanie kluczy z kopii (reszta nietknięta), przeładowanie store'ów.
export async function applyEntries(entries: Record<string, string>): Promise<void> {
  const current = await collectEntries();
  if (FileSystem.documentDirectory) {
    await FileSystem.writeAsStringAsync(PRE_RESTORE_FILE, JSON.stringify({ version: 1, entries: current })).catch(() => {});
  }
  stopCloudSync(); // nasłuch w trakcie podmiany wysłałby połowę kopii jako zmiany
  const pairs = Object.entries(entries).filter(([k]) => shouldRestoreKey(k));
  // Skróty synchronizacji znikają PRZED zapisem i po nim (2026-12-27): przywracanie przerwane w połowie (brak miejsca, zamknięta
  // appka) zostawiało stare skróty i przy następnym starcie wszystko nowsze niż kopia szło do chmury jako usunięte.
  await resetSyncState();
  freezeStores(true); // wpis dodany w trakcie nie może nadpisać świeżo wczytanego klucza starym stanem
  try { await writeLogical(pairs); } finally { freezeStores(false); }
  await resetSyncState();
  // WSZYSTKIE store'y (2026-11-29; wcześniej 22 z 38 — reszta mogła nadpisać przywrócone dane starym stanem).
  await Promise.all(ALL_PERSISTED_STORES.map((store) => (store as { persist: { rehydrate: () => Promise<void> | void } }).persist.rehydrate()));
  resetPaycheckSendersCache();
  // Od razu pełne scalenie z chmurą (bez restartu appki).
  const uid = auth.currentUser?.uid;
  if (uid) startCloudSync(uid).catch(() => {});
}
