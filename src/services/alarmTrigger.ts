import type { TimestampTrigger } from '@notifee/react-native';

type NotifeeMod = typeof import('@notifee/react-native');

/**
 * Trigger przypomnienia o godzinie `ts` (2026-12-19, audyt kompatybilności). notifee z `alarmManager` bez zgody
 * „Alarmy i przypomnienia” (Android 12+, na Androidzie 14+ nowe instalacje jej nie mają) NIE planuje wcale —
 * tylko log „Missing SCHEDULE_EXACT_ALARM permission. Trigger not scheduled”. Wtedy zwykły trigger (WorkManager):
 * może przyjść z kilkuminutowym opóźnieniem, ale przyjdzie. Zgoda: Ustawienia → Powiadomienia, przewodnik.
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

/** Czy przypomnienia mogą być dokładne (null = nie dotyczy: web, Android < 12). */
export async function exactAlarmsAllowed(): Promise<boolean | null> {
  try {
    const mod = await import('@notifee/react-native');
    const s = await mod.default.getNotificationSettings();
    if (s.android?.alarm == null || s.android.alarm === mod.AndroidNotificationSetting.NOT_SUPPORTED) return null;
    return s.android.alarm === mod.AndroidNotificationSetting.ENABLED;
  } catch { return null; }
}
