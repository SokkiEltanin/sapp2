import { AppState, Platform } from 'react-native';
import { logError } from './errorLog';

// Odświeżanie w tle (2026-11-22): system (WorkManager przez expo-background-task) co ~N minut
// budzi sam JS, bez ekranów. Robimy to, co zwykle dzieje się po otwarciu appki: czas z telefonem,
// kolejki z widgetu/zegarka (w tym humor z zegarka → przypomnienie 21:00 się kasuje), świeże dane
// dla zegarka, bateria. Bez chmury (patrz niżej).
// Gdy appka jest na wierzchu — nic (wszystko i tak działa na żywo). Interwał: store/backgroundStore.ts.
export const BG_TASK = 'soen-background-refresh';

async function hydrate(stores: { persist?: { hasHydrated: () => boolean; rehydrate: () => Promise<void> | void } }[]) {
  await Promise.all(stores.map(async (s) => { if (s.persist && !s.persist.hasHydrated()) await s.persist.rehydrate(); }));
}

/** Noc (1:00–4:59): nikt nie patrzy na widget ani zegarek, więc przebieg nie wczytuje danych ani nic nie wysyła — tylko
 *  próbka baterii do wykresu (2026-12-26, bateria). Pierwszy przebieg po północy idzie w całości (2026-12-27): widget
 *  i zegarek dostają nowe „dziś” na rano, zamiast czekać do 6:00–8:00. */
export const isQuietNight = (d = new Date()) => d.getHours() >= 1 && d.getHours() < 5;

export async function runBackgroundRefresh(): Promise<boolean> {
  if (AppState.currentState === 'active') return true;
  const bg = (await import('@/store/backgroundStore')).useBackgroundStore;
  await hydrate([bg] as any);
  const ranToday = new Date(bg.getState().lastRun).toDateString() === new Date().toDateString();
  if (isQuietNight() && ranToday) {
    const s0 = Date.now();
    try { (await import('./watchBattery')).samplePhoneBattery(); } catch { /* wykres to dodatek */ }
    const { bgLog, batteryPct, flushBgLog } = await import('./bgActivity');
    bgLog('zadanie', 'w tle, noc (tylko bateria)', Date.now() - s0, await batteryPct(), s0);
    await flushBgLog();
    return true;
  }
  const [{ useScreenTimeStore }, { useCalendarStore }, { useMoodStore }, { useWorkStore }, { useExpensesStore }, { useMoodReminderStore }, { useDeviceBatteryStore }, { useBackgroundStore }, { useTaskNudgeStore }] = await Promise.all([
    import('@/store/screenTimeStore'), import('@/store/calendarStore'), import('@/store/moodStore'), import('@/store/workStore'),
    import('@/store/expensesStore'), import('@/store/moodReminderStore'), import('@/store/deviceBatteryStore'), import('@/store/backgroundStore'),
    import('@/store/taskNudgeStore'),
  ]);
  await hydrate([useScreenTimeStore, useCalendarStore, useMoodStore, useWorkStore, useExpensesStore, useMoodReminderStore, useDeviceBatteryStore, useBackgroundStore, useTaskNudgeStore] as any);
  let ok = true;
  const { bgLog, batteryPct, flushBgLog } = await import('./bgActivity');
  const t0 = Date.now();
  const step = async (name: string, fn: () => Promise<unknown> | unknown) => {
    const s0 = Date.now();
    try { await fn(); } catch (e) { ok = false; logError(`tło: ${name}`, e); }
    bgLog('krok', name, Date.now() - s0, undefined, s0);
  };

  await step('kolejki', async () => (await import('./widgetToggleDrain')).drainWidgetToggleQueue());
  // Zadanie odhaczone na widgecie/zegarku: zdejmij jego przypomnienie. Widget: „dziś/zaległe” po północy (2026-12-26).
  await step('zadania', async () => {
    const tasks = useCalendarStore.getState().tasks;
    await (await import('./taskReminders')).syncTaskReminders(tasks);
    await (await import('./widgetSync')).syncTasksWidget(tasks);
  });
  await step('humor i zadania wieczorem', async () => (await import('./moodReminders')).syncMoodReminders());
  // Plik nasłuchu trzyma 50 powiadomień i wyrzuca najstarsze (2027-01-02): po urlopie bez otwierania appki ginęły płatności.
  // Tu tylko trafiają do kolejki; łączenie z wydatkami i zapis dalej po otwarciu.
  await step('bank', async () => {
    const { useBankQueue } = await import('@/store/bankQueueStore');
    await hydrate([useBankQueue] as any);
    if (useBankQueue.getState().enabled) await (await import('./bankNotificationDrain')).drainBankNotifications();
  });
  await step('opłaty i wymiany', async () => (await import('./dueReminders')).syncDueReminders());
  await step('czas z telefonem', async () => (await import('./screenTime')).refreshScreenTime(true));
  await step('bateria', async () => {
    const Battery = await import('expo-battery');
    const [lvl, st] = await Promise.all([Battery.getBatteryLevelAsync(), Battery.getBatteryStateAsync()]);
    const w = await (await import('./watchBattery')).readWatchBattery();
    if (lvl >= 0) useDeviceBatteryStore.getState().report({ level: Math.round(lvl * 100), charging: st === Battery.BatteryState.CHARGING || st === Battery.BatteryState.FULL }, w);
    // Próbka telefonu do historii (2026-12-21): bez zegarka (Xiaomi) historia miała wpisy prawie tylko przy otwartej appce.
    (await import('./watchBattery')).samplePhoneBattery();
    const logs = await (await import('./watchBattery')).readBatteryLogs();
    useDeviceBatteryStore.getState().setLogs(logs.phone, logs.watch);
  });
  const { moduleOn } = await import('@/store/modulesStore');
  await step('zegarek', async () => {
    if (moduleOn('watch')) await (await import('./gcalCache')).loadGcalCache(); // moduł wyłączony (2026-12-12)
    await (await import('./surfaces')).pushWear();
  });
  // Chmury w tle NIE ruszamy (2026-12-12, rejestr baterii): krok włączał sieć Firestore i czekał setTimeoutem,
  // a zegary JS w tle stoją — sieć zostawała włączona do następnego wybudzenia (minuty long-pollingu, ~80 tys.
  // pakietów i 1,5 h wake locków na dobę). Zmiany z tła wysyłają się po otwarciu appki.
  useBackgroundStore.getState().markRun(ok);
  bgLog('zadanie', ok ? 'odświeżanie w tle' : 'odświeżanie w tle (z błędem)', Date.now() - t0, await batteryPct(), t0);
  await flushBgLog();
  return ok;
}

/** Rejestracja zadania — wywoływane z index.js przy ładowaniu paczki (także w tle). */
export function defineBackgroundTask(): void {
  if (Platform.OS !== 'android') return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const TaskManager = require('expo-task-manager');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { BackgroundTaskResult } = require('expo-background-task');
    if (TaskManager.isTaskDefined?.(BG_TASK)) return;
    TaskManager.defineTask(BG_TASK, async () => {
      try { return (await runBackgroundRefresh()) ? BackgroundTaskResult.Success : BackgroundTaskResult.Failed; } catch { return BackgroundTaskResult.Failed; }
    });
  } catch { /* stary APK bez modułu */ }
}

/** Włącz/wyłącz zgodnie z ustawieniem (0 = wyłączone). */
export async function applyBackgroundSchedule(minutes: number): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    const BT = await import('expo-background-task');
    const TaskManager = await import('expo-task-manager');
    const registered = await TaskManager.isTaskRegisteredAsync(BG_TASK);
    if (registered) await BT.unregisterTaskAsync(BG_TASK);
    if (minutes > 0) await BT.registerTaskAsync(BG_TASK, { minimumInterval: Math.max(15, minutes) });
  } catch (e) { logError('tło: harmonogram', e); }
}
