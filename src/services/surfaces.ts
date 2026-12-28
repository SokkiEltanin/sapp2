import { useCalendarStore } from '@/store/calendarStore';
import { useNotesStore } from '@/store/notesStore';
import { useWorkStore } from '@/store/workStore';
import { useExpensesStore } from '@/store/expensesStore';
import { useMoodStore } from '@/store/moodStore';
import { moduleOn } from '@/store/modulesStore';
import { isSignedOut } from './signedOut';
import { syncNoteWidget, syncTasksWidget } from './widgetSync';
import { syncWear, syncWearSignedOut } from './wearSync';

// Dane appki poza appką: widgety i zegarek (2026-12-28). Po „Wyloguj” pokazują „Zaloguj się”, po powrocie konta znów dane.
// Pogoda zostaje: nie należy do konta.
export async function pushWear(): Promise<void> {
  if (await isSignedOut()) return syncWearSignedOut(); // też przy wyłączonym module: zegarek trzyma ostatnie dane
  if (!moduleOn('watch')) return;
  const c = useCalendarStore.getState();
  syncWear(c.tasks, [...c.events, ...c.gcalEvents], {
    employers: moduleOn('work') ? useWorkStore.getState().employers : [],
    expenses: useExpensesStore.getState().expenses,
    mood: moduleOn('mood') ? useMoodStore.getState().entries : [],
  });
}

export async function refreshSurfaces(): Promise<void> {
  await Promise.allSettled([
    syncTasksWidget(useCalendarStore.getState().tasks),
    syncNoteWidget(useNotesStore.getState().notes.find((n) => n.pinned)),
    pushWear(),
  ]);
}
