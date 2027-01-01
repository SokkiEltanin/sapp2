import { ymd } from '@/utils/date';

// Opłaty i wymiany mają zaplanowane tylko NAJBLIŻSZE przypomnienie. Plan powstawał przy starcie ekranów, więc w appce
// nieubijanej tygodniami przychodziło pierwsze i koniec (2026-12-27). Raz na dzień liczy go też powrót do appki i tło.
let lastDay = '';
// Podróż (2026-12-31): plan to chwile bezwzględne, więc po zmianie strefy „9:00” przyszłoby o 3:00 w nocy. Inna strefa = wszystko od nowa.
let lastZone = new Date().getTimezoneOffset();
export async function syncDueReminders(force = false): Promise<void> {
  const day = ymd(new Date()), zone = new Date().getTimezoneOffset();
  if (zone !== lastZone) { lastZone = zone; try { await replanAll(); } catch (e) { lastZone = NaN; throw e; } return; }
  if (!force && day === lastDay) return;
  lastDay = day;
  try { await plan(); } catch (e) { lastDay = ''; throw e; } // nieudana próba nie zabiera całego dnia
}

/** Świeża zgoda na powiadomienia: wszystko, co planowało się bez niej, liczymy od nowa (2026-12-27). */
export async function replanAll(): Promise<void> {
  const [{ syncMoodReminders }, { syncTaskReminders }, { useCalendarStore }] = await Promise.all([import('./moodReminders'), import('./taskReminders'), import('@/store/calendarStore')]);
  await syncMoodReminders();
  await syncTaskReminders(useCalendarStore.getState().tasks);
  await syncDueReminders(true);
}

async function plan(): Promise<void> {
  const [subs, reps, cars, exp, th, mods, war] = (await Promise.all([
    import('@/store/subscriptionsStore').then((m) => m.useSubscriptionsStore), import('@/store/replacementsStore').then((m) => m.useReplacementsStore),
    import('@/store/vehiclesStore').then((m) => m.useVehiclesStore), import('@/store/expensesStore').then((m) => m.useExpensesStore),
    import('@/store/thresholdsStore').then((m) => m.useThresholdsStore), import('@/store/modulesStore').then((m) => m.useModulesStore),
    import('@/store/warrantyStore').then((m) => m.useWarrantyStore),
  ]));
  for (const st of [subs, reps, cars, exp, th, mods, war]) if (!st.persist.hasHydrated()) await st.persist.rehydrate();
  const [{ syncBillReminders }, { syncReplaceReminders }, { carMaintItems, carReminderItems }, { moduleOn }] = await Promise.all([
    import('./billReminders'), import('./replaceReminders'), import('@/utils/replacements'), import('@/store/modulesStore'),
  ]);
  await (await import('./warrantyReminders')).syncWarrantyReminders(war.getState().items);
  await syncBillReminders(subs.getState().subscriptions, exp.getState().expenses);
  await syncReplaceReminders([...reps.getState().items, ...(moduleOn('vehicles') ? carReminderItems(carMaintItems(cars.getState().vehicles)) : [])]);
}
