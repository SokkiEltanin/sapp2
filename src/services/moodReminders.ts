import { moduleOn } from '@/store/modulesStore';
import { Platform } from 'react-native';
import { tr } from '@/i18n';
import { MOOD_REMINDER_PREFIX, MOOD_QUICK, MOOD_QUICK_PREFIX, planSleepReminders, sleepReminderDate, SLEEP_REMINDER_PREFIX, SLEEP_QUICK, SLEEP_QUICK_PREFIX } from '@/utils/moodReminder';
import { useWellbeingStore } from '@/store/wellbeingStore';
import { useMoodStore } from '@/store/moodStore';
import { useMoodReminderStore } from '@/store/moodReminderStore';
import { useCalendarStore } from '@/store/calendarStore';
import { useTaskNudgeStore } from '@/store/taskNudgeStore';
import { eveningPlans } from '@/utils/eveningPlan';
import { makeTimestampTrigger } from './alarmTrigger';
import { isSignedOut } from './signedOut';
import { hideSettled } from './staleNotifs';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { OWNER_KEY } from '@/utils/ownerKey';

// Wieczorne przypomnienie o humorze (2026-11-18, user: "zachęcić do wpisu, jak nie został
// wpisany danego dnia"). Na 7 dni do przodu, tylko dni bez wpisu — wpis kasuje dzisiejsze
// (hooks/useMoodReminderSync.ts przelicza po każdej zmianie). Przyciski Słabo/OK/Dobrze
// zapisują humor w tle, bez otwierania appki (services/notifeeBackground.ts).
const CHANNEL_ID = 'mood-reminders-v1';
const SLEEP_CHANNEL_ID = 'sleep-reminders-v1';   // osobny kanał: da się wyciszyć sam poranek
let chain: Promise<void> = Promise.resolve();

/** Humor + zadania razem: wpis humoru rozdziela połączone powiadomienie, odhaczone zadanie skraca jego treść. */
export function syncMoodReminders(): Promise<void> {
  chain = chain.then(doSync).catch(() => {}).then(async () => (await import('./taskNudge')).syncTaskNudges());
  return chain;
}

async function doSync(): Promise<void> {
  if (Platform.OS !== 'android') return;
  let mod: typeof import('@notifee/react-native');
  try { mod = await import('@notifee/react-native'); } catch { return; }
  const notifee = mod.default;
  const { AndroidImportance, AuthorizationStatus } = mod;
  const trig = await makeTimestampTrigger(mod);
  await hydrateForSync();
  const cfg = useMoodReminderStore.getState();
  // moduł Humor wyłączony (2026-12-12) → żadnych przypomnień (istniejące kasowane niżej)
  const planned = (await loadEvening()).mood;
  const sleepPlan = moduleOn('mood') && (await hasOwner()) ? planSleepReminders(useWellbeingStore.getState().days, new Date(), { enabled: cfg.sleepOn, hour: cfg.sleepHour, minute: cfg.sleepMinute }) : [];
  const wanted = new Set([...planned, ...sleepPlan].map((p) => p.id));
  for (const id of await notifee.getTriggerNotificationIds()) {
    if ((id.startsWith(MOOD_REMINDER_PREFIX) || id.startsWith(SLEEP_REMINDER_PREFIX)) && !wanted.has(id)) await notifee.cancelTriggerNotification(id);
  }
  const slept = new Set(useWellbeingStore.getState().days.filter((d) => d.sleepQ != null).map((d) => d.date));
  const logged = new Set(useMoodStore.getState().entries.map((e) => e.date));
  await hideSettled(notifee, (id) => (id.startsWith(SLEEP_REMINDER_PREFIX) && slept.has(id.slice(SLEEP_REMINDER_PREFIX.length)))
    || (id.startsWith(MOOD_REMINDER_PREFIX) && logged.has(id.slice(MOOD_REMINDER_PREFIX.length))));
  if (!planned.length && !sleepPlan.length) return;
  const st = await notifee.getNotificationSettings();
  if (st.authorizationStatus < AuthorizationStatus.AUTHORIZED) return;
  if (sleepPlan.length) await notifee.createChannel({ id: SLEEP_CHANNEL_ID, name: 'Sen — poranne pytanie', importance: AndroidImportance.DEFAULT, sound: 'default' });
  for (const p of sleepPlan) {
    await notifee.createTriggerNotification(
      {
        id: p.id, title: 'Jak się spało?', body: p.body,
        data: { route: 'daily', ask: 'sleep', moodDate: p.date },
        android: {
          channelId: SLEEP_CHANNEL_ID,
          color: '#A3E635',
          pressAction: { id: 'default', launchActivity: 'default' },
          actions: SLEEP_QUICK.map((q) => ({ title: q.label, pressAction: { id: SLEEP_QUICK_PREFIX + q.level } })),
        },
      },
      trig(p.fireAt),
    );
  }
  if (!planned.length) return;
  await notifee.createChannel({ id: CHANNEL_ID, name: 'Humor — wieczorne przypomnienie', importance: AndroidImportance.DEFAULT, sound: 'default' });
  for (const p of planned) {
    const text = [p.body, p.extra].filter(Boolean).map((x) => tr(x!)).join('\n');
    await notifee.createTriggerNotification(
      {
        id: p.id, title: 'Jak minął dzień?', body: text,
        data: { route: 'daily', moodDate: p.date },
        android: {
          channelId: CHANNEL_ID,
          color: '#A3E635',
          pressAction: { id: 'default', launchActivity: 'default' },
          ...(p.extra ? { style: { type: mod.AndroidStyle.BIGTEXT, text } } : {}),
          // bez launchActivity → zapis w tle, appka się nie otwiera
          actions: MOOD_QUICK.map((q) => ({ title: q.label, pressAction: { id: MOOD_QUICK_PREFIX + q.level } })),
        },
      },
      trig(p.fireAt),
    );
  }
}

/** Przycisk w powiadomieniu → wpis humoru (energia średnia). Działa przy zamkniętej appce. */
export async function quickMoodFromNotification(actionId: string, notificationId?: string): Promise<boolean> {
  if (!actionId.startsWith(MOOD_QUICK_PREFIX)) return false;
  const level = Number(actionId.slice(MOOD_QUICK_PREFIX.length));
  if (!(level >= 1 && level <= 5)) return false;
  const st = useMoodStore;
  if (!st.persist.hasHydrated()) await st.persist.rehydrate();
  // Wieczorne powiadomienie stuknięte rano dotyczy wczoraj — data z id, nie z zegara (2026-12-26).
  const day = notificationId?.startsWith(MOOD_REMINDER_PREFIX) ? notificationId.slice(MOOD_REMINDER_PREFIX.length, MOOD_REMINDER_PREFIX.length + 10) : undefined;
  addQuickMood(level, day && /^\d{4}-\d\d-\d\d$/.test(day) ? day : undefined);
  try {
    const notifee = (await import('@notifee/react-native')).default;
    if (notificationId) await notifee.cancelDisplayedNotification(notificationId);
  } catch { /* brak modułu */ }
  await syncMoodReminders();
  return true;
}

/** Przycisk „Jak się spało?” → jakość snu dnia z powiadomienia. Działa przy zamkniętej appce. */
export async function quickSleepFromNotification(actionId: string, notificationId?: string): Promise<boolean> {
  const level = Number(actionId.slice(SLEEP_QUICK_PREFIX.length));
  if (!actionId.startsWith(SLEEP_QUICK_PREFIX) || !(level >= 1 && level <= 5)) return false;
  if (!useWellbeingStore.persist.hasHydrated()) await useWellbeingStore.persist.rehydrate();
  useWellbeingStore.getState().setDay(sleepReminderDate(notificationId) ?? ymd(new Date()), { sleepQ: level });
  try {
    const notifee = (await import('@notifee/react-native')).default;
    if (notificationId) await notifee.cancelDisplayedNotification(notificationId);
  } catch { /* brak modułu */ }
  await syncMoodReminders();
  return true;
}
/** W tle (odświeżanie, przycisk) store'y mogą być niewczytane: plan z domyślnych ustawień skasowałby
 *  poranne pytania, a bez wpisów pytałby o ocenione już dni. */
async function hydrateForSync(): Promise<void> {
  if (!useCalendarStore.persist.hasHydrated()) await useCalendarStore.persist.rehydrate();
  if (!useTaskNudgeStore.persist.hasHydrated()) await useTaskNudgeStore.persist.rehydrate();
  if (!useWellbeingStore.persist.hasHydrated()) await useWellbeingStore.persist.rehydrate();
  if (!useMoodStore.persist.hasHydrated()) await useMoodStore.persist.rehydrate();
  if (!useMoodReminderStore.persist.hasHydrated()) await useMoodReminderStore.persist.rehydrate();
}

/** Konto usunięte albo wylogowane: nie pyta co wieczór „Jak minął dzień?” (2026-12-27). */
async function hasOwner(): Promise<boolean> {
  try { return (await AsyncStorage.getItem(OWNER_KEY)) != null && !(await isSignedOut()); } catch { return true; }
}

/** Wieczorne przypomnienia o humorze i zadaniach, połączone albo osobne (Ustawienia → Powiadomienia). */
export async function loadEvening() {
  await hydrateForSync();
  if (!(await hasOwner())) return { mood: [], tasks: [] };
  return eveningPlans({
    entries: useMoodStore.getState().entries, tasks: useCalendarStore.getState().tasks, now: new Date(),
    mood: useMoodReminderStore.getState(), nudge: useTaskNudgeStore.getState(), moodModule: moduleOn('mood'),
  });
}

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Szybki wpis: humor `level` (1–5), energia średnia, bez tagów — kafel Daily i powiadomienie. */
export function addQuickMood(level: number, date?: string): void {
  const now = new Date();
  const t = now.toISOString();
  useMoodStore.getState().addEntry({ id: `mood_${now.getTime()}_${Math.random().toString(36).slice(2, 8)}`, date: date ?? ymd(now), mood: level, energy: 3, tags: [], createdAt: t, updatedAt: t });
}

/** Powiadomienie o humorze się pokazało: jeśli humor z dziś już jest (np. z zegarka) — schowaj je. */
export async function dropMoodReminderIfLogged(notificationId: string): Promise<boolean> {
  const st = useMoodStore;
  if (!st.persist.hasHydrated()) await st.persist.rehydrate();
  try { await (await import('./widgetToggleDrain')).drainWidgetToggleQueue(); } catch { /* kolejka opcjonalna */ }
  const today = ymd(new Date());
  if (!st.getState().entries.some((e) => e.date === today)) return false;
  try {
    const notifee = (await import('@notifee/react-native')).default;
    await notifee.cancelDisplayedNotification(notificationId);
  } catch { /* brak modułu */ }
  await syncMoodReminders();
  return true;
}
