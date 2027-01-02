import type { TimestampTrigger } from '@notifee/react-native';
import { isSignedOut } from './signedOut';

type NotifeeMod = typeof import('@notifee/react-native');

/**
 * Trigger przypomnienia o godzinie `ts` (2026-12-19, audyt kompatybilności). notifee z `alarmManager` bez zgody
 * „Alarmy i przypomnienia” (Android 12+, na Androidzie 14+ nowe instalacje jej nie mają) NIE planuje wcale —
 * tylko log „Missing SCHEDULE_EXACT_ALARM permission. Trigger not scheduled”. Wtedy zwykły trigger (WorkManager):
 * może przyjść z kilkuminutowym opóźnieniem, ale przyjdzie. Zgoda: Ustawienia → Powiadomienia, przewodnik.
 * Od 2027-01-02 APK ma też USE_EXACT_ALARM (Android 13+, zgoda od razu przy instalacji); opóźnienia dotyczą starszych APK.
 * Sprawdzane raz na planowanie (zwraca funkcję), nie przy każdym powiadomieniu.
 */
export async function makeTimestampTrigger(mod: NotifeeMod): Promise<(ts: number) => TimestampTrigger> {
  let exact = true;
  try {
    const s = await mod.default.getNotificationSettings();
    exact = s.android?.alarm !== mod.AndroidNotificationSetting.DISABLED;
  } catch { /* stary natywny moduł / web — jak dotąd */ }
  return (timestamp) => (exact
    ? { type: mod.TriggerType.TIMESTAMP, timestamp, alarmManager: { allowWhileIdle: true } }
    : { type: mod.TriggerType.TIMESTAMP, timestamp });
}

const LATE_MS = 6 * 3600_000;
/**
 * Przed nowym planem: kasuje zaplanowane, których już nie ma w `wanted`. Spóźnione (pora minęła do 6 h temu, a system jeszcze go nie
 * pokazał: bez zgody na dokładne alarmy planuje WorkManager) pokazuje od razu (2027-01-02). Wcześniej nowy plan pomijał minioną
 * godzinę i przypomnienie znikało, zanim przyszło. Sprawy załatwione mają wtedy trigger dawno skasowany, a resztę chowa `hideSettled`.
 */
export async function pruneTriggers(notifee: NotifeeMod['default'], mine: (id: string) => boolean, wanted: Set<string>, now = Date.now()): Promise<void> {
  const list = await notifee.getTriggerNotifications();
  const silent = list.length > 0 && (await isSignedOut());
  for (const { notification, trigger } of list) {
    const id = notification.id;
    if (!id || !mine(id)) continue;
    const at = (trigger as { timestamp?: number }).timestamp ?? 0, late = at <= now && at > now - LATE_MS && !silent;
    if (late && !wanted.has(id) && now - at < 120_000) continue; // system właśnie je pokazuje
    if (late) await notifee.displayNotification(notification).catch(() => {});
    if (late || !wanted.has(id)) await notifee.cancelTriggerNotification(id);
  }
}

/** Czy przypomnienia mogą być dokładne (null = nie dotyczy: web, Android < 12). */
export async function exactAlarmsAllowed(): Promise<boolean | null> {
  try {
    const mod = await import('@notifee/react-native');
    const s = await mod.default.getNotificationSettings();
    if (s.android?.alarm == null || s.android.alarm === mod.AndroidNotificationSetting.NOT_SUPPORTED) return null;
    return s.android.alarm === mod.AndroidNotificationSetting.ENABLED;
  } catch { return null; }
}
