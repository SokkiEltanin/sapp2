import { ymd } from '@/utils/date';

// Opłaty i wymiany mają zaplanowane tylko NAJBLIŻSZE przypomnienie. Plan powstawał przy starcie ekranów, więc w appce
// nieubijanej tygodniami przychodziło pierwsze i koniec (2026-12-27). Raz na dzień liczy go też powrót do appki i tło.
let lastDay = '';
export async function syncDueReminders(force = false): Promise<void> {
  const day = ymd(new Date());
  if (!force && day === lastDay) return;
  lastDay = day;
  const [subs, reps, cars, exp, th, mods] = (await Promise.all([
    import('@/store/subscriptionsStore').then((m) => m.useSubscriptionsStore), import('@/store/replacementsStore').then((m) => m.useReplacementsStore),
    import('@/store/vehiclesStore').then((m) => m.useVehiclesStore), import('@/store/expensesStore').then((m) => m.useExpensesStore),
    import('@/store/thresholdsStore').then((m) => m.useThresholdsStore), import('@/store/modulesStore').then((m) => m.useModulesStore),
  ]));
  for (const st of [subs, reps, cars, exp, th, mods]) if (!st.persist.hasHydrated()) await st.persist.rehydrate();
  const [{ syncBillReminders }, { syncReplaceReminders }, { carMaintItems, carReminderItems }, { moduleOn }] = await Promise.all([
    import('./billReminders'), import('./replaceReminders'), import('@/utils/replacements'), import('@/store/modulesStore'),
  ]);
  await syncBillReminders(subs.getState().subscriptions, exp.getState().expenses);
  await syncReplaceReminders([...reps.getState().items, ...(moduleOn('vehicles') ? carReminderItems(carMaintItems(cars.getState().vehicles)) : [])]);
}
