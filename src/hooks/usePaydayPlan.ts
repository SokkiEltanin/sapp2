import { useMemo } from 'react';
import type { Expense } from '@/types/finances';
import { useBankQueue } from '@/store/bankQueueStore';
import { useCalendarStore } from '@/store/calendarStore';
import { useModule } from '@/store/modulesStore';
import { paydayCfg, usePaydayStore } from '@/store/paydayStore';
import { useSubscriptionsStore } from '@/store/subscriptionsStore';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { useWorkStore } from '@/store/workStore';
import { ymdLocal } from '@/utils/dateMath';
import { fuelPerDay, nextPayday, paydayPlan } from '@/utils/payday';
import { paymentsUntil, type UpcomingPayment } from '@/utils/recurringBills';

/** Plan „do wypłaty” z żywych danych; `null`, gdy `on` jest wyłączone (nic wtedy nie liczymy). */
export function usePaydayPlan(on: boolean, expenses: Expense[], balance: number, upcoming: UpcomingPayment[], now: Date) {
  const st = usePaydayStore();
  const cfg = useMemo(() => paydayCfg(st), [st.off, st.amounts, st.own, st.keep, st.date]); // eslint-disable-line react-hooks/exhaustive-deps
  const workOn = useModule('work'), carOn = useModule('vehicles');
  const employers = useWorkStore((s) => s.employers);
  const events = useCalendarStore((s) => s.events), gcal = useCalendarStore((s) => s.gcalEvents);
  const vehicles = useVehiclesStore((s) => s.vehicles);
  const subs = useSubscriptionsStore((s) => s.subscriptions);
  const pending = useBankQueue((s) => s.pending);
  const payday = useMemo(
    () => (on ? nextPayday(workOn ? employers : [], [...events, ...gcal], expenses, cfg.date, now) : null),
    [on, workOn, employers, events, gcal, expenses, cfg.date, now],
  );
  return useMemo(() => {
    if (!payday) return null;
    const bankOut = pending.filter((p) => p.direction === 'out' && p.currency === 'PLN' && p.fvOverride !== 'transfer').reduce((a, p) => a + p.amount, 0);
    const plan = paydayPlan({
      // Płatność w dniu wypłaty schodzi już z nowych pieniędzy.
      balance, bills: paymentsUntil(upcoming, subs, (d) => d < payday.date), payday: payday.date, today: ymdLocal(now),
      fuelDay: carOn ? fuelPerDay(vehicles, now) : 0, bankOut, cfg,
    });
    return { ...plan, payday, balance };
  }, [payday, pending, balance, upcoming, subs, carOn, vehicles, cfg, now]);
}
export type PaydayView = NonNullable<ReturnType<typeof usePaydayPlan>>;
