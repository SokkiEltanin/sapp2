import type { Expense } from '@/types/finances';
import { vehicleUsesFuel, type FuelType, type Vehicle } from '@/types/vehicles';
import { expenseMatchesVehicle, isFuelItemName, mainCarId } from '@/utils/vehicleMatch';

// Tankowanie z paragonu (2026-12-28): litry, kwota paliwa (bez hot doga) i rodzaj z pozycji paragonu ze stacji.
export interface ReceiptFuel { liters: number; amount: number; type: FuelType | null; discount?: number }

const typeOf = (name: string): FuelType | null =>
  /\blpg\b|autogaz/i.test(name) ? 'lpg'
    : /diesel|\bon\b|olej\s+nap/i.test(name) ? 'diesel'
      : /\bpb\s?\d*\b|\bbenz\s?\d|benzyn|eurosuper|super|\be?(95|98|100)\b|verva|efecta|v-?power/i.test(name) ? 'benzyna' : null;
const r2 = (n: number) => Math.round(n * 100) / 100;

/** null = na paragonie nie ma paliwa albo ilość nie wygląda na litry (cena za litr spoza 1,5–15 zł). */
export function receiptFuel(e: Pick<Expense, 'receiptItems' | 'notFuel'> | null | undefined): ReceiptFuel | null {
  if (!e || e.notFuel) return null;
  const sums = new Map<FuelType | null, { liters: number; amount: number; discount: number }>();
  for (const it of e.receiptItems ?? []) {
    if (it.excluded || !(it.price > 0) || !(it.quantity > 0) || !isFuelItemName(it.name) || /adblue/i.test(it.name)) continue;
    const perLiter = (it.price + (it.discount ?? 0)) / it.quantity;
    if (perLiter < 1.5 || perLiter > 15) continue;
    const t = typeOf(it.name), s = sums.get(t) ?? { liters: 0, amount: 0, discount: 0 };
    sums.set(t, { liters: s.liters + it.quantity, amount: s.amount + it.price, discount: s.discount + (it.discount ?? 0) });
  }
  const top = [...sums].sort((a, b) => b[1].amount - a[1].amount)[0];
  return top ? { type: top[0], liters: r2(top[1].liters), amount: r2(top[1].amount), ...(top[1].discount > 0 ? { discount: r2(top[1].discount) } : {}) } : null;
}

/** Do którego auta: jak dotąd (tag, przypięcie, główne auto), a bez niego albo gdy nie jeździ na tym paliwie, jedyny pojazd, który jeździ. */
export function receiptFuelVehicle(e: Expense, vehicles: Vehicle[]): Vehicle | null {
  const type = receiptFuel(e)?.type, mine = vehicles.filter((v) => vehicleUsesFuel(v)), mainId = mainCarId(vehicles);
  if (vehicles.some((v) => v.fuelLog.some((f) => f.expenseId === e.id))) return null;
  const hit = mine.find((v) => expenseMatchesVehicle(e, v, mainId)) ?? null;
  const tagged = !!hit?.tag && (e.tags ?? []).some((t) => t.toLowerCase() === hit.tag.toLowerCase());
  if (!type || e.vehicleId || tagged || hit?.fuelTypes?.includes(type) || (hit && !hit.fuelTypes?.length)) return hit;
  const others = mine.filter((v) => !v.soldOn && !e.vehicleOff?.includes(v.id) && v.fuelTypes?.includes(type));
  return others.length === 1 ? others[0] : hit;
}
