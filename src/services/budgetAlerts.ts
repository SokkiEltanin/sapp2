import { Platform } from 'react-native';
import { useBudgetsStore } from '@/store/budgetsStore';
import { useExpensesStore } from '@/store/expensesStore';
import { budgetStatuses, newBudgetAlerts, monthKey } from '@/utils/budgets';
import { useThresholdsStore } from '@/store/thresholdsStore';
import { isSignedOut } from './signedOut';
import { askNotifPermission } from './notifPermission';

// Ostrzeżenia budżetowe (2026-11-13): po każdej zmianie wydatków (np. nowy
// paragon albo płatność z banku) sprawdzamy progi 80% i 100% — każdy zgłaszany
// raz w miesiącu (budgetsStore.notified). Natychmiastowe powiadomienie notifee.
const CHANNEL_ID = 'budget-alerts-v1';
let asked = false;
let timer: ReturnType<typeof setTimeout> | null = null;

export function startBudgetAlerts(): () => void {
  const check = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { run().catch(() => {}); }, 1500);
  };
  const u1 = useExpensesStore.subscribe((s, p) => { if (s.expenses !== p.expenses) check(); });
  const u2 = useBudgetsStore.subscribe((s, p) => {
    if (s.budgets === p.budgets) return;
    // Zmieniony limit = nowe liczenie od obecnego stanu (2026-12-27: po podniesieniu limitu milczał do końca miesiąca).
    // Stan, który user właśnie widzi w formularzu, nie jest zgłaszany.
    const changed = s.budgets.filter((b) => { const o = p.budgets.find((x) => x.id === b.id); return o && o.limit !== b.limit; });
    if (changed.length) {
      const now = budgetStatuses(changed, useExpensesStore.getState().expenses);
      useBudgetsStore.getState().resetNotified(changed.map((b) => b.id), now.filter((x) => x.level === 'warn' || x.level === 'over').map((x) => ({ id: x.budget.id, month: monthKey(new Date()), level: x.level as 'warn' | 'over' })));
    }
    check();
  });
  const u3 = useThresholdsStore.subscribe((s, p) => { if (s.t.budgetWarnPct !== p.t.budgetWarnPct) check(); });
  check();
  return () => { u1(); u2(); u3(); if (timer) clearTimeout(timer); };
}

async function run(): Promise<void> {
  const { budgets, notified, markNotified } = useBudgetsStore.getState();
  if (!budgets.length) return;
  const alerts = newBudgetAlerts(budgetStatuses(budgets, useExpensesStore.getState().expenses), notified);
  if (!alerts.length) return;
  const mark = () => { for (const a of alerts) markNotified(a.budgetId, a.month, a.level); };
  if (Platform.OS !== 'android') { mark(); return; }
  if (await isSignedOut()) return;
  let mod: typeof import('@notifee/react-native');
  try { mod = await import('@notifee/react-native'); } catch { return; }
  const notifee = mod.default;
  // Bez zgody nie oznaczamy jako zgłoszone (przepadało na cały miesiąc); o zgodę pytamy raz na uruchomienie.
  const settings = asked ? await notifee.getNotificationSettings() : await askNotifPermission(notifee);
  asked = true;
  if (settings.authorizationStatus < mod.AuthorizationStatus.AUTHORIZED) return;
  mark();
  await notifee.createChannel({ id: CHANNEL_ID, name: 'Budżety — ostrzeżenia', importance: mod.AndroidImportance.DEFAULT });
  for (const a of alerts) {
    await notifee.displayNotification({
      id: `budget_${a.budgetId}`, title: a.title, body: a.body,
      data: { route: 'finances', budget: '1' },
      android: { channelId: CHANNEL_ID, pressAction: { id: 'default', launchActivity: 'default' } },
    });
  }
}
