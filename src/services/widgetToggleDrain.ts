import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { useCalendarStore } from '@/store/calendarStore';
import { syncTasksWidget } from './widgetSync';
import { applyWearSteps } from '@/utils/wearSteps';
import { wearMoodEntries } from '@/utils/wearMood';
import { useMoodStore } from '@/store/moodStore';

// Odhaczenia z widgetu (2026-11-13): natywny provider przy tapie w kółko dopisuje
// id do widget_toggle_queue.json i od razu chowa wiersz; TU, przy otwarciu appki,
// zadanie dostaje status 'done' w prawdziwym store'ze (ten sam zapis co tap w
// liście Zadań), potem widget dostaje świeży snapshot.
const FILE = `${FileSystem.documentDirectory ?? ''}widget_toggle_queue.json`;
// Kroki odhaczone na zegarku (2026-11-16, plugins/withWearSync.js → "/sapp2/step").
const STEP_FILE = `${FileSystem.documentDirectory ?? ''}wear_step_queue.json`;

async function drainSteps(): Promise<boolean> {
  const info = await FileSystem.getInfoAsync(STEP_FILE);
  if (!info.exists) return false;
  const raw = await FileSystem.readAsStringAsync(STEP_FILE);
  await FileSystem.writeAsStringAsync(STEP_FILE, '[]').catch(() => {});
  let msgs: unknown = [];
  try { msgs = JSON.parse(raw); } catch { return false; }
  if (!Array.isArray(msgs) || !msgs.length) return false;
  const st = useCalendarStore.getState();
  const changes = applyWearSteps(st.tasks, msgs);
  for (const [id, subtasks] of changes) st.updateTask(id, { subtasks });
  return changes.size > 0;
}

// Humor z zegarka (2026-11-21) — utils/wearMood.ts.
const MOOD_FILE = `${FileSystem.documentDirectory ?? ''}wear_mood_queue.json`;
async function drainMood(): Promise<void> {
  const info = await FileSystem.getInfoAsync(MOOD_FILE);
  if (!info.exists) return;
  // Store humoru musi być już wczytany z pamięci — inaczej dopisalibyśmy do pustej listy. Wczytanie PRZED odczytem
  // kolejki: wpis z zegarka, który doszedł w trakcie, ginął przy czyszczeniu pliku (2026-12-27).
  const p = (useMoodStore as any).persist;
  if (p && !p.hasHydrated()) await p.rehydrate();
  const raw = await FileSystem.readAsStringAsync(MOOD_FILE);
  await FileSystem.writeAsStringAsync(MOOD_FILE, '[]').catch(() => {});
  let msgs: unknown = [];
  try { msgs = JSON.parse(raw); } catch { msgs = []; }
  if (!Array.isArray(msgs) || !msgs.length) return;
  const add = wearMoodEntries(useMoodStore.getState().entries, msgs);
  if (add.length) useMoodStore.getState().addEntries(add);
}

// Wspólna obietnica: drugie powiadomienie z tej samej godziny czeka na koniec, zamiast wrócić, zanim odhaczenia się zapiszą (2026-12-31).
let running: Promise<void> | null = null;
export function drainWidgetToggleQueue(): Promise<void> {
  return (running ??= drain().finally(() => { running = null; }));
}

async function drain(): Promise<void> {
  if (Platform.OS !== 'android' || !FileSystem.documentDirectory) return;
  try {
    await drainMood().catch(() => {});
    // Zadania muszą być wczytane, zanim wyczyścimy kolejkę — przy wolnym starcie odhaczenie ginęło (2026-12-27).
    const p = (useCalendarStore as any).persist;
    if (p && !p.hasHydrated()) await p.rehydrate();
    // Najpierw kroki z zegarka (niezależnie od kolejki odhaczeń).
    if (await drainSteps().catch(() => false)) syncTasksWidget(useCalendarStore.getState().tasks).catch(() => {});
    const info = await FileSystem.getInfoAsync(FILE);
    if (!info.exists) return;
    const raw = await FileSystem.readAsStringAsync(FILE);
    await FileSystem.writeAsStringAsync(FILE, '[]').catch(() => {});
    let ids: unknown = [];
    try { ids = JSON.parse(raw); } catch { return; }
    if (!Array.isArray(ids) || ids.length === 0) return;
    const st = useCalendarStore.getState();
    // Kiedy odhaczone = ostatni zapis kolejki, nie otwarcie appki rano (seria i „dziś zrobione”, 2026-12-26).
    const now = new Date(info.modificationTime ? Math.min(Date.now(), info.modificationTime * 1000) : Date.now()).toISOString();
    for (const id of ids) {
      const t = st.tasks.find((x) => x.id === String(id));
      if (t && t.status === 'pending') st.updateTask(t.id, { status: 'done', completedAt: now });
    }
    syncTasksWidget(useCalendarStore.getState().tasks).catch(() => {});
  } catch { /* kolejka opcjonalna */ }
}
