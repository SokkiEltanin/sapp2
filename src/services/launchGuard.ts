import AsyncStorage from '@react-native-async-storage/async-storage';

// Stary start appki (2026-12-28, user: „podczas odświeżenia przy aktualizacji pokazuje się ostatni ukończony task”).
// Android trzyma intent, z którego otwarto okno (link z widgetu, powiadomienie), także po przeładowaniu JS.
// `Linking.getInitialURL` i `notifee.getInitialNotification` oddawały go wtedy drugi raz i appka otwierała stare zadanie.
// Klucze `cache-*`: poza kopią zapasową.
const RELOAD_KEY = 'cache-reload', SEEN_KEY = 'cache-launch';
const RELOAD_MS = 2 * 60_000;

/** Wołać tuż przed każdym `Updates.reloadAsync()`. */
export const markReload = (): Promise<void> => AsyncStorage.setItem(RELOAD_KEY, String(Date.now())).catch(() => {});

let reload: Promise<boolean> | null = null;
/** Czy ten start to przeładowanie, a nie otwarcie przez usera. Pytają dwa miejsca, znacznik czytany raz. */
export function afterReload(): Promise<boolean> {
  reload ??= (async () => {
    try {
      const at = Number(await AsyncStorage.getItem(RELOAD_KEY));
      if (!at) return false;
      await AsyncStorage.removeItem(RELOAD_KEY);
      return Date.now() - at < RELOAD_MS;
    } catch { return false; }
  })();
  return reload;
}

type Launch = { notification: { id?: string; data?: Record<string, unknown> }; pressAction?: { id?: string } };
/**
 * Powiadomienie startowe obsłużone już wcześniej. Świeże stuknięcie ma `pressAction`; bez niego notifee przepisało je
 * z intentu okna, więc drugi raz to samo = stare. Alarm zawsze przechodzi (pełny ekran też przychodzi z intentu).
 */
export async function staleLaunch(n: Launch): Promise<boolean> {
  if (await afterReload()) return true;
  const sig = JSON.stringify([n.notification.id ?? null, n.notification.data ?? null]);
  try {
    const seen = await AsyncStorage.getItem(SEEN_KEY);
    if (!n.pressAction && seen === sig && n.notification.data?.route !== 'alert-test') return true;
    await AsyncStorage.setItem(SEEN_KEY, sig);
  } catch { /* brak pamięci: obsłuż jak dotąd */ }
  return false;
}

/** Link startowy: po przeładowaniu nic, a zadanie już zrobione (stary link z widgetu) → sama lista. */
export async function startLink(path: string, isDone: (taskId: string) => Promise<boolean>): Promise<string> {
  if (path === '/') return path;
  if (await afterReload()) return '/';
  const id = /^\/tasks\?(?:.*&)?task=([^&]+)/.exec(path)?.[1];
  return id && await isDone(decodeURIComponent(id)).catch(() => false) ? '/tasks' : path;
}
