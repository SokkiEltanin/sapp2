import { Platform } from 'react-native';
import type { Task } from '@/types/calendar';
import { planTaskReminders, snoozeFields, TASK_REMINDER_PREFIX, TASK_DONE_ACTION, TASK_SNOOZE_ACTION } from '@/utils/taskReminders';
import { useCalendarStore } from '@/store/calendarStore';
import { tr } from '@/i18n';
import { makeTimestampTrigger } from './alarmTrigger';
import { isSignedOut } from './signedOut';

// Przypomnienia o zadaniach z godziną (2026-11-14) — plan z utils/taskReminders.ts →
// natywne triggery notifee (ten sam mechanizm co services/replaceReminders.ts).
// Wołane przy każdej zmianie zadań (hooks/useTaskReminderSync.ts). Przycisk
// "Zrobione" obsługuje hooks/useNotifeeAlertLaunch.ts.
const CHANNEL_ID = 'task-reminders-v1';
// Alarm na pełny ekran (2026-11-25, user: "zaplanować coś na dziś na 15 i żeby był alarm pełnoekranowy
// albo zwykły"): dźwięk budzika i wibrację robi natywny AlarmActivity (plugins/withFullScreenAlert.js). Ale na
// ODBLOKOWANYM telefonie Android pokazuje tylko baner, bez Activity — kanał bez dźwięku był wtedy zupełnie cichy
// (2026-12-26), więc v2 ma dźwięk i wibrację. Kanału nie da się zmienić po utworzeniu, stąd nowy id.
const ALARM_CHANNEL_ID = 'task-alarm-v2';
const ALARM_COLOR = '#FB923C';
let chain: Promise<void> = Promise.resolve();

export function syncTaskReminders(tasks: Task[]): Promise<void> {
  chain = chain.then(() => doSync(tasks)).catch(() => {});
  return chain;
}

async function doSync(tasks: Task[]): Promise<void> {
  if (Platform.OS !== 'android') return;
  let mod: typeof import('@notifee/react-native');
  try { mod = await import('@notifee/react-native'); } catch { return; }
  const notifee = mod.default;
  const { AndroidImportance, AndroidCategory, AndroidVisibility, AuthorizationStatus } = mod;
  const trig = await makeTimestampTrigger(mod);

  const planned = (await isSignedOut()) ? [] : planTaskReminders(tasks);
  const wanted = new Set(planned.map((p) => p.id));
  for (const id of await notifee.getTriggerNotificationIds()) {
    if (id.startsWith(TASK_REMINDER_PREFIX) && !wanted.has(id)) await notifee.cancelTriggerNotification(id);
  }
  // Już pokazane przypomnienie zadania odhaczonego gdzie indziej (widget, zegarek, komputer) — schowaj.
  const closed = new Set(tasks.filter((t) => t.status === 'done' || t.status === 'deleted').map((t) => `${TASK_REMINDER_PREFIX}${t.id}`));
  // …i zadania przesuniętego na później (alarm z 15:00 wisiał po zmianie terminu na jutro).
  const moved = new Set(planned.filter((p) => p.fireAt > Date.now() + 60_000 && !p.again).map((p) => p.id));
  for (const d of await notifee.getDisplayedNotifications().catch(() => [])) if (d.id && (closed.has(d.id) || moved.has(d.id))) await notifee.cancelDisplayedNotification(d.id);
  if (planned.length === 0) return;
  const settings = await notifee.requestPermission();
  if (settings.authorizationStatus < AuthorizationStatus.AUTHORIZED) return;
  await notifee.createChannel({ id: CHANNEL_ID, name: 'Zadania — przypomnienia', importance: AndroidImportance.HIGH, sound: 'default', vibration: true });
  const alarms = planned.filter((p) => p.alarm);
  const { hasAlarmActivity, setAlarmPayload, canUseFullScreenIntent, ALARM_ACTIVITY } = await import('./lockScreen');
  // Bez zgody na pełny ekran (Android 14+) Activity nie wstanie nigdy → zwykły alarm z dźwiękiem w kółko.
  const nativeAlarm = alarms.length > 0 && hasAlarmActivity() && (await canUseFullScreenIntent()) !== false;
  if (alarms.length > 0) {
    await notifee.createChannel({
      id: ALARM_CHANNEL_ID, name: 'Zadania — alarm na pełny ekran', importance: AndroidImportance.HIGH,
      sound: 'default', vibration: true, visibility: AndroidVisibility.PUBLIC,
    });
    await notifee.deleteChannel('task-alarm-v1').catch(() => {});
    // Opis dla natywnego ekranu alarmu. Pola główne = najbliższy alarm (tak czyta go APK sprzed 2026-12-15);
    // `list` = WSZYSTKIE zaplanowane z godzinami — nowy AlarmActivity bierze z niej wpis, którego pora właśnie
    // minęła, więc dwa alarmy pod rząd bez otwierania appki pokazują każdy swój tytuł (było: drugi = tytuł pierwszego).
    if (nativeAlarm) {
      const next = alarms[0];
      setAlarmPayload({
        title: next.title, body: next.body, kicker: tr('Zadanie'), color: ALARM_COLOR, sound: true, vibrate: true, notifId: next.id,
        list: alarms.slice(0, 30).map((a) => ({ at: a.fireAt, title: a.title, body: a.body, notifId: a.id })),
      });
    }
  }
  for (const p of planned) {
    const actions = [
      { title: 'Zrobione', pressAction: { id: TASK_DONE_ACTION, launchActivity: 'default' } },
      // Bez launchActivity — obsługa w tle (snoozeTaskReminder), appka się nie otwiera.
      { title: 'Za godzinę', pressAction: { id: TASK_SNOOZE_ACTION } },
    ];
    const android: Record<string, unknown> = p.alarm
      ? {
        channelId: ALARM_CHANNEL_ID,
        importance: AndroidImportance.HIGH,
        visibility: AndroidVisibility.PUBLIC,
        category: AndroidCategory.ALARM,
        color: ALARM_COLOR,
        ongoing: true,
        actions,
        ...(nativeAlarm
          ? { fullScreenAction: { id: 'default', launchActivity: ALARM_ACTIVITY }, pressAction: { id: 'default', launchActivity: ALARM_ACTIVITY } }
          : { fullScreenAction: { id: 'default', launchActivity: 'default' }, pressAction: { id: 'default', launchActivity: 'default' }, loopSound: true }),
      }
      : { channelId: CHANNEL_ID, pressAction: { id: 'default', launchActivity: 'default' }, actions };
    await notifee.createTriggerNotification(
      {
        id: p.id, title: p.title, body: p.body,
        data: { route: 'tasks', taskId: p.taskId },
        android: android as any,
      },
      trig(p.fireAt),
    );
  }
}

/** Przypomnienie się pokazało: zadanie odhaczone na widgecie/zegarku → przenieś kolejkę i schowaj. */
export async function dropTaskReminderIfDone(notificationId: string): Promise<boolean> {
  const st = useCalendarStore;
  if (!st.persist.hasHydrated()) await st.persist.rehydrate();
  try { await (await import('./widgetToggleDrain')).drainWidgetToggleQueue(); } catch { /* kolejka opcjonalna */ }
  const t = st.getState().tasks.find((x) => x.id === notificationId.slice(TASK_REMINDER_PREFIX.length));
  if (t && t.status !== 'done' && t.status !== 'deleted') return false;
  try { await (await import('@notifee/react-native')).default.cancelDisplayedNotification(notificationId); } catch { /* brak modułu */ }
  await syncTaskReminders(st.getState().tasks); // następne wystąpienie powtarzalnego
  return true;
}

/**
 * "Za godzinę" (2026-11-14): przypomnienie wraca za 60 min. Działa też w tle i przy
 * zamkniętej appce (rejestracja w index.js → services/notifeeBackground.ts).
 */
export async function snoozeTaskReminder(taskId: string, notificationId?: string): Promise<void> {
  const st = useCalendarStore;
  if (!st.persist.hasHydrated()) await st.persist.rehydrate();
  const task = st.getState().tasks.find((t) => t.id === taskId);
  try {
    const notifee = (await import('@notifee/react-native')).default;
    if (notificationId) await notifee.cancelDisplayedNotification(notificationId);
  } catch {}
  if (!task || task.status === 'done' || task.status === 'deleted') return;
  st.getState().updateTask(taskId, { ...snoozeFields(new Date()), updatedAt: new Date().toISOString() });
  await syncTaskReminders(st.getState().tasks);
}
