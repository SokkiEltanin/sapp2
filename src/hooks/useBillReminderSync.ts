import { useEffect, useMemo, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { syncDueReminders } from '@/services/dueReminders';
import { useExpensesStore } from '@/store/expensesStore';
import { nextUnpaidDue } from '@/utils/recurringBills';
import { useSubscriptionsStore } from '@/store/subscriptionsStore';
import { syncBillReminders } from '@/services/billReminders';
import { useBillReminderStore } from '@/store/billReminderStore';
import { useThresholdsStore } from '@/store/thresholdsStore';

// Synchronizuje przypomnienia o Stałych opłatach z listą subskrypcji
// (2026-11-11) — po wczytaniu store'u z AsyncStorage i przy każdej zmianie.
// Czekamy na hydrację: przed nią lista jest pusta, więc sync skasowałby
// wszystkie zaplanowane przypomnienia (i zaplanował je chwilę później od nowa).
// Przy każdym starcie appki dokłada też przypomnienie na KOLEJNY cykl, gdy
// poprzednie już się odpaliło.
export function useBillReminderSync() {
  const subscriptions = useSubscriptionsStore((st) => st.subscriptions);
  const [hydrated, setHydrated] = useState(() => useSubscriptionsStore.persist.hasHydrated());

  useEffect(() => {
    if (hydrated) return;
    return useSubscriptionsStore.persist.onFinishHydration(() => setHydrated(true));
  }, [hydrated]);

  // Godzina przypomnień z Ustawień (progi) też przelicza plan.
  const together = useBillReminderStore((st) => st.together);
  const reminderHour = useThresholdsStore((st) => st.t.reminderHour);
  // Opłacone już w tym cyklu (2026-12-09) — przeliczamy tylko, gdy zmieni się, KTÓRE są opłacone (nie przy każdym wydatku).
  const expenses = useExpensesStore((st) => st.expenses);
  const paidKey = useMemo(() => {
    const now = new Date();
    return subscriptions.map((s) => nextUnpaidDue(expenses, s, now, subscriptions).due).join();
  }, [subscriptions, expenses]);
  useEffect(() => {
    if (!hydrated) return;
    syncBillReminders(subscriptions, useExpensesStore.getState().expenses);
  }, [hydrated, subscriptions, reminderHour, paidKey, together]);

  // Powrót do appki, która żyje od dawna: plan na nowy dzień (opłaty i wymiany).
  useEffect(() => {
    if (!hydrated || Platform.OS !== 'android') return;
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') syncDueReminders().catch(() => {}); });
    return () => sub.remove();
  }, [hydrated]);
}
