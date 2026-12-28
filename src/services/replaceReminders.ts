import { Platform } from 'react-native';
import type { ReplaceItem } from '@/types/replacements';
import { planReplaceReminders, replaceSettled, REPLACE_REMINDER_PREFIX, REPLACED_ACTION } from '@/utils/replaceReminders';
import { makeTimestampTrigger } from './alarmTrigger';
import { isSignedOut } from './signedOut';
import { hideSettled } from './staleNotifs';

// Przypomnienia o wymianach (2026-11-13) — plan z utils/replaceReminders.ts →
// natywne triggery notifee (ten sam mechanizm co services/billReminders.ts).
// Wołane przy każdej zmianie listy (app/_layout.tsx): planuje i kasuje zbędne.
const CHANNEL_ID = 'replace-reminders-v1';
let chain: Promise<void> = Promise.resolve();

export function syncReplaceReminders(items: ReplaceItem[]): Promise<void> {
  chain = chain.then(() => doSync(items)).catch(() => {});
  return chain;
}

async function doSync(items: ReplaceItem[]): Promise<void> {
  if (Platform.OS !== 'android') return;
  let mod: typeof import('@notifee/react-native');
  try { mod = await import('@notifee/react-native'); } catch { return; }
  const notifee = mod.default;
  const { AndroidImportance, AuthorizationStatus } = mod;
  const trig = await makeTimestampTrigger(mod);

  const planned = (await isSignedOut()) ? [] : planReplaceReminders(items);
  const wanted = new Set(planned.map((p) => p.id));
  for (const id of await notifee.getTriggerNotificationIds()) {
    if (id.startsWith(REPLACE_REMINDER_PREFIX) && !wanted.has(id)) await notifee.cancelTriggerNotification(id);
  }
  await hideSettled(notifee, (id, data) => id.startsWith(REPLACE_REMINDER_PREFIX) && typeof data.due === 'string'
    && replaceSettled(items, id.slice(REPLACE_REMINDER_PREFIX.length).replace(/__\d+$/, ''), data.due));
  if (planned.length === 0) return;
  const settings = await notifee.requestPermission();
  if (settings.authorizationStatus < AuthorizationStatus.AUTHORIZED) return;
  await notifee.createChannel({ id: CHANNEL_ID, name: 'Wymiany — przypomnienia', importance: AndroidImportance.DEFAULT, sound: 'default' });
  for (const p of planned) {
    await notifee.createTriggerNotification(
      {
        id: p.id, title: p.title, body: p.body,
        data: p.vehicleId ? { route: 'vehicles', vehicleId: p.vehicleId, due: p.due } : { route: 'replacements', itemId: p.itemId, due: p.due },
        android: {
          channelId: CHANNEL_ID,
          pressAction: { id: 'default', launchActivity: 'default' },
          // "Wymienione" wprost z powiadomienia (2026-11-14) — otwiera appkę (pewne:
          // store już wczytany) i zaznacza wymianę dziś; obsługa: hooks/useNotifeeAlertLaunch.ts.
          // Serwis pojazdu (OC, przegląd, olej) bez przycisku — stuknięcie otwiera Pojazdy.
          ...(p.vehicleId ? {} : { actions: [{ title: 'Wymienione', pressAction: { id: REPLACED_ACTION, launchActivity: 'default' } }] }),
        },
      },
      trig(p.fireAt),
    );
  }
}
