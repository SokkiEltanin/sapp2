import { useMemo } from 'react';
import { useExpensesStore } from '@/store/expensesStore';
import { useCalendarStore } from '@/store/calendarStore';
import { useNotesStore } from '@/store/notesStore';
import { useGoodThingsStore } from '@/store/goodThingsStore';
import { useMoodStore } from '@/store/moodStore';
import { useCollectionStore } from '@/store/collectionStore';
import { useWorkStore } from '@/store/workStore';
import { useModulesStore } from '@/store/modulesStore';
import { usePopupStore } from '@/store/popupStore';
import { yearsAgo, type AgoDay } from '@/utils/yearAgo';

const NONE: AgoDay[] = [];

/** Ten sam dzień w poprzednich latach (utils/yearAgo.ts); wyłącznik w Ustawieniach → Ekrany i moduły. */
export function useYearsAgo(today: string): AgoDay[] {
  const on = usePopupStore((st) => st.yearAgo);
  const mods = useModulesStore((st) => st.on);
  const expenses = useExpensesStore((st) => st.expenses);
  const own = useCalendarStore((st) => st.events);
  const gcal = useCalendarStore((st) => st.gcalEvents);
  const tasks = useCalendarStore((st) => st.tasks);
  const notes = useNotesStore((st) => st.notes);
  const good = useGoodThingsStore((st) => st.items);
  const moods = useMoodStore((st) => st.entries);
  const health = useCollectionStore((st) => st.healthLog);
  const employers = useWorkStore((st) => st.employers);
  return useMemo(() => (on ? yearsAgo({
    expenses, events: [...own, ...gcal], notes, tasks, employers,
    good: mods.mood !== false ? good : [], moods: mods.mood !== false ? moods : [], health: mods.watch !== false ? health : {},
  }, today) : NONE), [on, mods, expenses, own, gcal, tasks, notes, good, moods, health, employers, today]);
}
