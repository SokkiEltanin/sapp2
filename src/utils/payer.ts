import type { Expense } from '@/types/finances';

// Kto zapłacił (2026-11-29): `undefined`/'me' = ja, 'partner' = Olesia (wspólny budżet — liczy się do wydatków,
// nie rusza salda), 'gift' = podarowane, `p_…` = osoba dodana przez usera (store/peopleStore.ts).
// Podarowane i cudze pieniądze ZOSTAJĄ w historii (np. akumulator w książce serwisowej), ale nie liczą się do
// moich wydatków (Stałe/Zmienne/Jedzenie, budżety, kategorie, koszty auta) ani salda — jak przelew własny.
export const BUILTIN_PAYERS: { key: string; label: string }[] = [
  { key: 'me', label: 'Ja' },
  { key: 'partner', label: 'Olesia' },
  { key: 'gift', label: 'Podarowane' },
];

export function payerLabel(key: string | undefined, people: { id: string; name: string }[]): string {
  const k = key ?? 'me';
  return BUILTIN_PAYERS.find((p) => p.key === k)?.label ?? people.find((p) => p.id === k)?.name ?? 'Inna osoba';
}

/** Zapłacone nie z moich / naszych pieniędzy (podarowane albo inna osoba). */
export function isOthersMoney(e: Pick<Expense, 'payer'>): boolean {
  return !!e.payer && e.payer !== 'me' && e.payer !== 'partner';
}
