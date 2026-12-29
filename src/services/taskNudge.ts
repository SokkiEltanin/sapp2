import { Platform } from 'react-native';
import { TASK_NUDGE_PREFIX } from '@/utils/taskNudge';
import { useCalendarStore } from '@/store/calendarStore';
import { makeTimestampTrigger } from './alarmTrigger';
import { hideSettled } from './staleNotifs';
import { completedDay } from '@/utils/taskProgress';

// Wieczorna zachęta do zadań (2026-11-29): "Seria N dni — zrób jedno zadanie" tylko w dni bez odhaczonego zadania.
// Odhaczenie kasuje dzisiejsze (hooks/useTaskNudgeSync.ts przelicza po każdej zmianie zadań). Stuknięcie otwiera
// Zadania na podpowiedzianym zadaniu (route 'tasks' + taskId, hooks/useNotifeeAlertLaunch.ts).
const CHANNEL_ID = 'task-nudge-v1';
let chain: Promise<void> = Promise.resolve();

export function syncTaskNudges(): Promise<void> {
  chain = chain.then(doSync).catch(() => {});
  return chain;
}

async function doSync(): Promise<void> {
  if (Platform.OS !== 'android') return;
  let mod: typeof import('@notifee/react-native');
  try { mod = await import('@notifee/react-native'); } catch { return; }
  const notifee = mod.default;
  const { AndroidImportance, AuthorizationStatus } = mod;
  const trig = await makeTimestampTrigger(mod);
  const planned = (await (await import('./moodReminders')).loadEvening()).tasks;
  const wanted = new Set(planned.map((p) => p.id));
  for (const id of await notifee.getTriggerNotificationIds()) {
    if (id.startsWith(TASK_NUDGE_PREFIX) && !wanted.has(id)) await notifee.cancelTriggerNotification(id);
  }
  const doneDays = new Set(useCalendarStore.getState().tasks.map((t) => completedDay(t)));
  await hideSettled(notifee, (id) => id.startsWith(TASK_NUDGE_PREFIX) && doneDays.has(id.slice(TASK_NUDGE_PREFIX.length)));
  if (!planned.length) return;
  const st = await notifee.getNotificationSettings();
  if (st.authorizationStatus < AuthorizationStatus.AUTHORIZED) return;
  await notifee.createChannel({ id: CHANNEL_ID, name: 'Zadania — wieczorna zachęta', importance: AndroidImportance.DEFAULT, sound: 'default' });
  for (const p of planned) {
    await notifee.createTriggerNotification(
      {
        id: p.id, title: p.title, body: p.body,
        data: { route: 'tasks', ...(p.taskId ? { taskId: p.taskId } : {}) },
        android: { channelId: CHANNEL_ID, color: '#FB923C', pressAction: { id: 'default', launchActivity: 'default' } },
      },
      trig(p.fireAt),
    );
  }
}

/** Zachęta właśnie się pokazała, a zadanie odhaczono w międzyczasie (widget / zegarek) — schowaj ją. */
export async function dropTaskNudgeIfDone(notificationId: string): Promise<boolean> {
  const st = useCalendarStore;
  if (!st.persist.hasHydrated()) await st.persist.rehydrate();
  try { await (await import('./widgetToggleDrain')).drainWidgetToggleQueue(); } catch { /* kolejka opcjonalna */ }
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  if (!st.getState().tasks.some((t) => completedDay(t) === today)) return false;
  try {
    const notifee = (await import('@notifee/react-native')).default;
    await notifee.cancelDisplayedNotification(notificationId);
  } catch { /* brak modułu */ }
  return true;
  await (await import('./moodReminders')).syncMoodReminders();
}
