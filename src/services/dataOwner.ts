import { OWNER_KEY } from '@/utils/ownerKey';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as Updates from 'expo-updates';
import { freezeStores } from './safeStorage';
import { markReload } from './launchGuard';
import { bigClear } from '@/services/webBigStore';

// Czyje dane leżą w telefonie (2026-12-13, NEXT_STEPS pkt 10). Wylogowanie zostawia dane lokalne (to samo konto
// po ponownym logowaniu ma wszystko od razu, także to, co nie zdążyło do chmury). Ale gdy na tym samym telefonie
// zaloguje się INNE konto, synchronizacja wypchnęłaby dane poprzedniej osoby do jego chmury — więc przed startem
// synchronizacji porównujemy właściciela: inny → czyścimy pamięć appki i restart; dane nowego konta przyjdą z chmury.
// Pierwsze uruchomienie tej wersji (brak zapisu) = obecne dane należą do zalogowanego.
const KEY = OWNER_KEY;
const KEEP = new Set([KEY, 'theme-pref']); // web: motyw siedzi w tym samym localStorage

/** Pliki appki poza AsyncStorage (2026-12-27): kopia sprzed przywrócenia, złapane powiadomienia banku, dane widgetów
 *  i zegarka. Bez tego następna osoba na tym telefonie dostawała cudze płatności. Plus zaplanowane powiadomienia. */
export async function wipeLocalFiles(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const FileSystem = await import('expo-file-system/legacy');
    if (!FileSystem.documentDirectory) return;
    await FileSystem.deleteAsync(`${FileSystem.documentDirectory}warranty/`, { idempotent: true }).catch(() => {}); // zdjęcia paragonów do gwarancji (services/warrantyPhotos.ts)
    const names = await FileSystem.readDirectoryAsync(FileSystem.documentDirectory);
    await Promise.all(names.filter((n) => n.endsWith('.json')).map((n) => FileSystem.deleteAsync(`${FileSystem.documentDirectory}${n}`, { idempotent: true }).catch(() => {})));
  } catch { /* brak katalogu */ }
  try { await (await import('@notifee/react-native')).default.cancelAllNotifications(); } catch { /* bez powiadomień */ }
}

export type OwnerCheck = 'ok' | 'wiped';

// Dla kogo TA karta przeglądarki (ten start appki) ma dane w pamięci (2027-01-02). Druga karta po zmianie konta widziała już
// nowego właściciela na dysku, a w pamięci trzymała dane poprzedniej osoby i wysyłała je na nowe konto.
let session: string | null = null;
/** Inna karta zmieniła właściciela danych → ta ma się przeładować. */
export const ownerChangedElsewhere = (key: string, value: string | null): boolean => key === KEY && !!value && !!session && value !== session;

export async function ensureDataOwner(uid: string): Promise<OwnerCheck> {
  const prev = await AsyncStorage.getItem(KEY);
  if (prev === uid) {
    if (session && session !== uid) { freezeStores(true); return 'wiped'; }
    session = uid; return 'ok';
  }
  if (prev == null && (!session || session === uid)) { await AsyncStorage.setItem(KEY, uid); session = uid; return 'ok'; }
  freezeStores(true); // store'y mają w pamięci dane poprzedniej osoby — do restartu nic nie zapisują
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => !KEEP.has(k) && !k.startsWith('firebase:')); // sesja właśnie zalogowanego konta zostaje
  await AsyncStorage.multiRemove(keys);
  await bigClear().catch(() => {});
  await wipeLocalFiles();
  await AsyncStorage.setItem(KEY, uid);
  session = uid; // gdyby restart się nie udał (restartApp czyści wtedy pamięć)
  return 'wiped';
}

/** Restart appki po wyczyszczeniu, żeby store'y w pamięci nie zapisały starych danych z powrotem. */
export async function restartApp(): Promise<void> {
  if (Platform.OS === 'web') { window.location.reload(); return; }
  await markReload();
  try { await Updates.reloadAsync(); } catch {
    // Restart się nie udał: wyzeruj store'y w pamięci (stare dane nie mogą trafić do nowego konta) i pozwól znów zapisywać.
    const { ALL_PERSISTED_STORES } = await import('@/store/allStores');
    for (const st of ALL_PERSISTED_STORES as { getInitialState: () => unknown; setState: (s: unknown, replace: boolean) => void }[]) st.setState(st.getInitialState(), true);
    freezeStores(false);
  }
}
