import { useEffect, useState } from 'react';
import { AppState, Linking, NativeModules, Platform } from 'react-native';

// Stan „Dostępu do powiadomień” (2026-12-20, user: „zgoda banku”). Natywny moduł BankListener
// (plugins/withBankNotificationListener.js) — stary APK / web = brak modułu = 'unknown' (nic nie ostrzegamy).
export type ListenerAccess = 'granted' | 'denied' | 'unknown';
const M = () => (Platform.OS === 'android' ? NativeModules.BankListener : undefined);

export function bankListenerAccess(): ListenerAccess {
  const m = M();
  if (!m?.hasAccess) return 'unknown';
  try { return m.hasAccess() ? 'granted' : 'denied'; } catch { return 'unknown'; }
}

/** Prośba do systemu o ponowne podpięcie nasłuchu (MIUI/OEM potrafi ubić usługę w tle). */
export function rebindBankListener(): void {
  try { if (bankListenerAccess() === 'granted') M()?.rebind?.(); } catch {}
}

/** Kiedy system ostatnio podpiął nasłuch (ms; null = nigdy albo stary APK). */
export function bankListenerConnectedAt(): number | null {
  try { const v = M()?.connectedAt?.(); return typeof v === 'number' && v > 0 ? v : null; } catch { return null; }
}

/** Stan zgody, sprawdzany znów po powrocie do appki (np. z ekranu systemowego). */
export function useBankListenerAccess(enabled = true): ListenerAccess {
  const [a, setA] = useState<ListenerAccess>(() => (enabled ? bankListenerAccess() : 'unknown'));
  useEffect(() => {
    if (!enabled) { setA('unknown'); return; }
    setA(bankListenerAccess());
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') setA(bankListenerAccess()); });
    return () => sub.remove();
  }, [enabled]);
  return a;
}

/** Ekran systemowy „Dostęp do powiadomień”. */
export function openBankListenerSettings(): Promise<boolean> {
  return Linking.sendIntent('android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS').then(() => true, () => Linking.openSettings().then(() => true, () => false));
}
