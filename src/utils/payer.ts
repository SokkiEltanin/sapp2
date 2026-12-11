import type { Expense } from '@/types/finances';

// Kto zapłacił (2026-11-29; pod sprzedaż 2026-12-11): `undefined`/'me' = ja, 'gift' = podarowane, reszta = id osoby
// z store/peopleStore.ts. Osoba ze `shared` (wspólny budżet, np. partnerka) liczy się do wydatków, nie rusza salda.
// Podarowane i cudze pieniądze ZOSTAJĄ w historii (np. akumulator w książce serwisowej), ale nie liczą się do
// moich wydatków (Stałe/Zmienne/Jedzenie, budżety, kategorie, koszty auta) ani salda — jak przelew własny.
export const BUILTIN_PAYERS: { key: string; label: string }[] = [
  { key: 'me', label: 'Ja' },
  { key: 'gift', label: 'Podarowane' },
];

// Kopia „wspólnych” osób z peopleStore (subskrypcja tam). Domyślnie 'partner' — dawne dane sprzed v2
// zanim store się wczyta; po wczytaniu lista jest dokładnie ta z ustawień usera.
let shared = new Set<string>(['partner']);
export function setSharedPayers(ids: string[]): void { shared = new Set(ids); }
export function isSharedPayer(key: string | undefined): boolean { return !!key && shared.has(key); }

export function payerLabel(key: string | undefined, people: { id: string; name: string }[]): string {
  const k = key ?? 'me';
  return BUILTIN_PAYERS.find((p) => p.key === k)?.label ?? people.find((p) => p.id === k)?.name ?? (k === 'partner' ? 'Partner' : 'Inna osoba');
}

/** Zapłacone nie z moich / naszych pieniędzy (podarowane albo osoba spoza wspólnego budżetu). */
export function isOthersMoney(e: Pick<Expense, 'payer'>): boolean {
  return !!e.payer && e.payer !== 'me' && !shared.has(e.payer);
}
