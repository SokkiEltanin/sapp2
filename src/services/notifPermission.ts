import type { NotificationSettings } from '@notifee/react-native';

type Notifee = (typeof import('@notifee/react-native'))['default'];
const ALLOWED = 1; // AuthorizationStatus.AUTHORIZED
const WAIT_MS = 60_000;
let asking: Promise<NotificationSettings> | null = null;

/**
 * Zgoda na powiadomienia: jedyne miejsce, które o nią pyta (2027-01-02, emulator). notifee na Androidzie 13+ pamięta jednego
 * pytającego: gdy przy starcie opłaty, wymiany, gwarancje i zadania pytały naraz, odpowiedź dostawał ostatni, a reszta czekała
 * bez końca i nie planowała NICZEGO, także później dodanych zadań (kolejka `chain` stała). Dlatego najpierw sam odczyt, jedno
 * wspólne pytanie i koniec czekania po minucie (okienko innej zgody też potrafi zgubić odpowiedź).
 */
export async function askNotifPermission(notifee: Notifee): Promise<NotificationSettings> {
  const now = await notifee.getNotificationSettings();
  if (now.authorizationStatus >= ALLOWED) return now;
  if (!asking) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<NotificationSettings>((ok, no) => { timer = setTimeout(() => notifee.getNotificationSettings().then(ok, no), WAIT_MS); });
    asking = Promise.race([notifee.requestPermission(), late]).finally(() => { if (timer) clearTimeout(timer); asking = null; });
  }
  return asking;
}
