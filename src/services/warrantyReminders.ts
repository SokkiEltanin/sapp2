import { Platform } from 'react-native';
import { usePopupStore } from '@/store/popupStore';
import type { Warranty } from '@/types/warranty';
import { todayISO } from '@/utils/date';
import { planWarrantyReminders, warrantySettled, WARRANTY_REMINDER_PREFIX } from '@/utils/warranty';
import { makeTimestampTrigger } from './alarmTrigger';
import { isSignedOut } from './signedOut';
import { hideSettled } from './staleNotifs';

// Przypomnienia o gwarancjach i zwrotach (2027-01-01): plan z utils/warranty.ts → triggery notifee, jak services/replaceReminders.ts.
// Wołane przy każdej zmianie listy (hooks/useWarrantyReminderSync.ts) i raz dziennie (services/dueReminders.ts).
const CHANNEL_ID = 'warranty-reminders-v1';
let chain: Promise<void> = Promise.resolve();

export function syncWarrantyReminders(items: Warranty[]): Promise<void> {
  chain = chain.then(() => doSync(items)).catch(() => {});
  return chain;
}

async function doSync(items: Warranty[]): Promise<void> {
  if (Platform.OS !== 'android') return;
  let mod: typeof import('@notifee/react-native');
  try { mod = await import('@notifee/react-native'); } catch { return; }
  const notifee = mod.default;
  const { AndroidImportance, AuthorizationStatus } = mod;
  const trig = await makeTimestampTrigger(mod);
  if (!usePopupStore.persist.hasHydrated()) await usePopupStore.persist.rehydrate();

  const on = usePopupStore.getState().warranties && !(await isSignedOut());
  const planned = on ? planWarrantyReminders(items) : [];
  const wanted = new Set(planned.map((p) => p.id));
  for (const id of await notifee.getTriggerNotificationIds()) {
    if (id.startsWith(WARRANTY_REMINDER_PREFIX) && !wanted.has(id)) await notifee.cancelTriggerNotification(id);
  }
  const today = todayISO();
  await hideSettled(notifee, (id, data) => id.startsWith(WARRANTY_REMINDER_PREFIX) && typeof data.due === 'string'
    && (!on || warrantySettled(items, String(data.warranty), String(data.kind), data.due, today)));
  if (!planned.length) return;
  const settings = await notifee.requestPermission();
  if (settings.authorizationStatus < AuthorizationStatus.AUTHORIZED) return;
  await notifee.createChannel({ id: CHANNEL_ID, name: 'Gwarancje i zwroty', importance: AndroidImportance.DEFAULT, sound: 'default' });
  for (const p of planned) {
    await notifee.createTriggerNotification(
      {
        id: p.id, title: p.title, body: p.body,
        data: { route: 'finances', warranty: p.itemId, kind: p.kind, due: p.due },
        android: { channelId: CHANNEL_ID, pressAction: { id: 'default', launchActivity: 'default' } },
      },
      trig(p.fireAt),
    );
  }
}
