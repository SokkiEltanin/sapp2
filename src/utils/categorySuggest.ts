import type { Expense } from '@/types/finances';

// Podpowiedzi kategorii w formularzu wydatku (2026-12-29): jedno stuknięcie zamiast rozwijania listy. Najpierw to, co było
// w tym sklepie, potem najczęstsze z ostatnich miesięcy, na końcu kolejność z listy. Nic się nie wybiera samo.
const DAYS = 180;
type Counts = Map<string, number>;
export interface CategoryHabits { all: Counts; byStore: Map<string, Counts> }

export const storeKey = (name: string | undefined) => (name ?? '').trim().toLowerCase().split(/\s+/)[0];
const ranked = (m: Counts | undefined) => (m ? [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t) : []);

export function categoryHabits(expenses: Expense[], pick: (e: Expense) => string | undefined, now = new Date()): CategoryHabits {
  const from = new Date(now.getTime() - DAYS * 86_400_000).toISOString().slice(0, 10);
  const out: CategoryHabits = { all: new Map(), byStore: new Map() };
  for (const e of expenses) {
    const tag = e.type === 'expense' ? pick(e) : undefined;
    if (!tag) continue;
    if (e.date >= from) out.all.set(tag, (out.all.get(tag) ?? 0) + 1);
    const k = storeKey(e.storeName); // sklep bez limitu dni: rzadki wydatek ma pamiętać kategorię sprzed roku
    if (!k) continue;
    const m = out.byStore.get(k) ?? new Map<string, number>();
    m.set(tag, (m.get(tag) ?? 0) + 1);
    out.byStore.set(k, m);
  }
  return out;
}

/** Do `max` kategorii z listy użytkownika. Wybrana spoza podpowiedzi staje na początku, wybrana z podpowiedzi zostaje na swoim miejscu. */
export function suggestCategories(h: CategoryHabits, store: string, known: string[], current?: string, max = 5): string[] {
  const list = [...new Set([...ranked(h.byStore.get(storeKey(store))), ...ranked(h.all), ...known])].filter((t) => known.includes(t)).slice(0, max);
  return current && !list.includes(current) ? [current, ...list.slice(0, max - 1)] : list;
}
