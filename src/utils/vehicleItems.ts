import type { Expense, ReceiptItem } from '@/types/finances';
import type { MaintItem, Vehicle } from '@/types/vehicles';
import { normText } from '@/utils/categoryRules';
import { PARTS_CATEGORY } from '@/utils/vehicleMatch';

// Części z paragonu do wpisu serwisowego (2026-12-22, user: „kupiłem oleje i filtry wcześniej — przy wymianie żeby
// nie naliczyło drugi raz; podpiąć cenę oleju jako jednostkowy produkt z paragonu”). Wpis trzyma, ile sztuk z której
// pozycji zużył; koszt wpisu = suma, wydatek zostaje ten jeden — paragon. Pozostałe sztuki („zostało 1 z 2”) liczone
// ze wszystkich wpisów wszystkich pojazdów. Widok: components/vehicles/ReceiptItemsPicker.tsx.

export const itemKey = (x: { expenseId: string; name: string }) => `${x.expenseId}#${x.name}`;
const r2 = (n: number) => Math.round(n * 100) / 100;
export const itemsCost = (xs: MaintItem[]) => r2(xs.reduce((s, x) => s + x.unitPrice * x.qty, 0));

/** Sztuki: całe liczby (butelki, filtry); ułamek (np. 4,5 l z dystrybutora) = jedna „sztuka” całej pozycji. */
export function unitsOf(it: Pick<ReceiptItem, 'quantity' | 'price' | 'unitPrice'>): { units: number; unitPrice: number } {
  const q = it.quantity;
  if (Number.isInteger(q) && q >= 1) return { units: q, unitPrice: r2(it.price / q) };
  return { units: 1, unitPrice: r2(it.price) };
}

/** Ile sztuk pozycji zużyły wpisy (poza `exceptEntryId` — wpis właśnie poprawiany). */
export function usedUnits(vehicles: Pick<Vehicle, 'maintenance'>[], exceptEntryId?: string | null): Map<string, number> {
  const out = new Map<string, number>();
  for (const v of vehicles) for (const m of v.maintenance) {
    if (m.id === exceptEntryId) continue;
    for (const x of m.items ?? []) out.set(itemKey(x), (out.get(itemKey(x)) ?? 0) + x.qty);
  }
  return out;
}

// słowa, po których pozycja wygląda na część / płyn do auta (na górę listy)
const CAR_WORDS = ['olej', 'oil', 'filtr', 'filter', 'swiec', 'wycieracz', 'plyn', 'zarow', 'akumul', 'klock', 'tarcz', 'pasek', 'opon', 'adblue', 'castrol', 'mobil', 'shell', 'elf', 'liqui', 'motul', 'valvoline', 'filtron', 'mann', 'bosch', 'knecht', 'denso', 'ngk'];

export interface ItemCand { expenseId: string; name: string; date: string; store: string; unitPrice: number; units: number; left: number; car: boolean }

/** Pozycje paragonów do wyboru: niejedzeniowe, niewykluczone, z ostatnich `days` dni, z wolnymi sztukami. */
export function receiptItemCandidates(expenses: Expense[], vehicles: Pick<Vehicle, 'maintenance'>[], opts: { q?: string; exceptEntryId?: string | null; now?: Date; days?: number } = {}): ItemCand[] {
  const used = usedUnits(vehicles, opts.exceptEntryId);
  const from = new Date((opts.now ?? new Date()).getTime() - (opts.days ?? 730) * 86400000).toISOString().slice(0, 10);
  const nq = normText((opts.q ?? '').trim());
  const out: ItemCand[] = [];
  for (const e of expenses) {
    if (e.type !== 'expense' || !e.receiptItems?.length || (e.date ?? '') < from) continue;
    // Dwa wiersze tej samej pozycji (2 × „Olej 5W30 1L”) = suma sztuk.
    const rows = new Map<string, ReceiptItem>();
    for (const it of e.receiptItems) {
      if (it.excluded || it.foodSubcat || !(it.price > 0)) continue;
      const cur = rows.get(it.name);
      rows.set(it.name, cur ? { ...cur, price: r2(cur.price + it.price), quantity: unitsOf(cur).units + unitsOf(it).units } : it);
    }
    for (const it of rows.values()) {
      const n = normText(it.name);
      if (nq && !normText(`${it.name} ${e.storeName ?? ''}`).includes(nq)) continue;
      const { units, unitPrice } = unitsOf(it);
      const left = units - (used.get(itemKey({ expenseId: e.id, name: it.name })) ?? 0);
      if (left <= 0) continue;
      out.push({ expenseId: e.id, name: it.name, date: e.date.slice(0, 10), store: e.storeName ?? '', unitPrice, units, left,
        car: it.nonFoodCategory === PARTS_CATEGORY || CAR_WORDS.some((w) => n.includes(w)) });
    }
  }
  return out.sort((a, b) => Number(b.car) - Number(a.car) || b.date.localeCompare(a.date)).slice(0, 80);
}
