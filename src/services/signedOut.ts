import AsyncStorage from '@react-native-async-storage/async-storage';

// Po wylogowaniu telefon nie pokazuje treści zadań, opłat i humoru (2026-12-28, prywatność). Dane zostają, więc plany
// przypomnień dalej by się liczyły: każdy z nich pyta tu, czy konto jest wylogowane, i wtedy planuje pustą listę.
// Tylko świadome „Wyloguj”, nie wygasła sesja: tam przypomnienia mają dalej przychodzić.
const KEY = 'signed-out';
let known: boolean | null = null;

export async function isSignedOut(): Promise<boolean> {
  if (known != null) return known;
  try { known = (await AsyncStorage.getItem(KEY)) === '1'; } catch { return false; }
  return known;
}

const replan = async () => { try { await (await import('./dueReminders')).replanAll(); } catch { /* następna próba przy starcie appki */ } };

const surfaces = async () => { try { await (await import('./surfaces')).refreshSurfaces(); } catch { /* następna próba przy starcie appki */ } };

/** Wylogowano: zaplanowane i wiszące powiadomienia znikają, nowe się nie planują, widgety i zegarek pokazują „Zaloguj się”. */
export async function silenceAfterSignOut(): Promise<void> {
  known = true;
  await AsyncStorage.setItem(KEY, '1').catch(() => {});
  await surfaces();
  try { await (await import('@notifee/react-native')).default.cancelAllNotifications(); } catch { /* bez powiadomień */ }
  await replan(); // plan liczony w tej samej chwili mógł coś dołożyć
}

/** To samo konto wróciło (services/dataOwner.ts już sprawdził właściciela) → przypomnienia od nowa. */
export async function resumeAfterSignIn(): Promise<void> {
  if (!(await isSignedOut())) return;
  known = false;
  await AsyncStorage.removeItem(KEY).catch(() => {});
  await surfaces();
  await replan();
}
