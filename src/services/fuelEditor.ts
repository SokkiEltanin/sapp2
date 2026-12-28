import { create } from 'zustand';
import { useExpensesStore } from '@/store/expensesStore';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { usePopupStore } from '@/store/popupStore';
import { moduleOn } from '@/store/modulesStore';
import { receiptFuel, receiptFuelVehicle } from '@/utils/receiptFuel';
import { zl } from '@/utils/money';
import type { Vehicle } from '@/types/vehicles';

// Formularz tankowania otwierany spoza ekranu Pojazdów (2026-12-28): jeden globalny w app/_layout.tsx, bo formularz wydatku
// znika chwilę po zapisie razem ze wszystkim, co w nim siedzi.
interface Req { vehicle: Vehicle; prefill: { expenseId: string; amount: number; date: string; label: string } }
export const useFuelEditor = create<{ req: Req | null }>(() => ({ req: null }));
export const closeFuelEditor = () => useFuelEditor.setState({ req: null });

/** Zapisany paragon ze stacji → tankowanie z litrami i kwotą; brakuje tylko przebiegu. false = nie dotyczy. */
export function fuelFromReceipt(expenseId: string, delayMs = 350): boolean {
  if (!usePopupStore.getState().fuel || !moduleOn('vehicles')) return false;
  const e = useExpensesStore.getState().expenses.find((x) => x.id === expenseId);
  if (!e || e.type !== 'expense' || !receiptFuel(e)) return false;
  const vehicle = receiptFuelVehicle(e, useVehiclesStore.getState().vehicles);
  if (!vehicle) return false;
  const prefill = { expenseId, amount: e.amount, date: e.date, label: `${e.storeName || 'Paragon'} · ${zl(e.amount)}` };
  setTimeout(() => useFuelEditor.setState({ req: { vehicle, prefill } }), delayMs); // po zjechaniu arkusza wydatku
  return true;
}
