import { TASK_SNOOZE_ACTION, TASK_REMINDER_PREFIX } from '@/utils/taskReminders';

// Zdarzenia powiadomień w tle (2026-11-14). Notifee przy zamkniętej appce uruchamia
// sam JS (bez ekranów) — handler musi być zarejestrowany przy ładowaniu paczki,
// stąd index.js. Po starcie ekranów hooks/useNotifeeAlertLaunch.ts rejestruje swój
// (z nawigacją) i woła tu `handleBackgroundAction` dla akcji, które nie otwierają appki.
type Detail = { pressAction?: { id?: string }; notification?: { id?: string; title?: string; body?: string; data?: Record<string, unknown> } };

/** true = obsłużone (akcja bez otwierania appki). */
export async function handleBackgroundAction(detail: Detail): Promise<boolean> {
  const id = detail.pressAction?.id;
  const data = detail.notification?.data;
  if (id === 'test-yes' || id === 'test-no') {
    const { answerTest } = await import('./notifyTests');
    return answerTest(id, detail.notification?.id);
  }
  if (id?.startsWith('mood-q-')) {
    const { quickMoodFromNotification } = await import('./moodReminders');
    return quickMoodFromNotification(id, detail.notification?.id);
  }
  if (id?.startsWith('sleep-q-')) {
    const { quickSleepFromNotification } = await import('./moodReminders');
    return quickSleepFromNotification(id, detail.notification?.id);
  }
  if (id === TASK_SNOOZE_ACTION && typeof data?.taskId === 'string') {
    const { snoozeTaskReminder } = await import('./taskReminders');
    await snoozeTaskReminder(data.taskId, detail.notification?.id);
    return true;
  }
  return false;
}

/** Powiadomienie właśnie się pokazało, a sprawa jest już załatwiona (np. na zegarku, kolejka jeszcze nieprzeniesiona) → schowaj.
 *  Wspólne dla appki zamkniętej, w tle i otwartej (2026-12-26: przy żywej appce ta część nie działała). */
export async function handleDelivered(n?: Detail['notification']): Promise<void> {
  const id = n?.id;
  let dropped = false;
  if (id?.startsWith('mood-rem-')) dropped = await (await import('./moodReminders')).dropMoodReminderIfLogged(id);
  else if (id?.startsWith('task-nudge-')) dropped = await (await import('./taskNudge')).dropTaskNudgeIfDone(id);
  else if (id?.startsWith(TASK_REMINDER_PREFIX)) dropped = await (await import('./taskReminders')).dropTaskReminderIfDone(id);
  if (!dropped) await (await import('./history')).logNotification(n); // dzwoneczek
}

export function registerNotifeeBackground(): void {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@notifee/react-native');
    const notifee = mod.default;
    const { EventType } = mod;
    notifee.onBackgroundEvent(async ({ type, detail }: { type: number; detail: Detail }) => {
      try {
        const bg = await import('./bgActivity');
        bg.bgLog('powiadomienie', `${EventType[type] ?? type}: ${detail.notification?.id ?? '?'}`.slice(0, 80));
        bg.flushBgLog().catch(() => {});
      } catch { /* */ }
      if (type === EventType.ACTION_PRESS) await handleBackgroundAction(detail);
      if (type === EventType.DELIVERED) await handleDelivered(detail.notification);
    });
  } catch {
    // brak modułu natywnego (Expo Go) — nic
  }
}
