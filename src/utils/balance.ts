import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Expense } from '@/types/finances';
import { bankPaidOf } from './bankNotification';

// Saldo = STAN KONTA BANKOWEGO, nie "wszystkie pieniądze jakie w ogóle mam" (user,
// 2026-11-01: "chcę saldo żeby odzwierciedlało ile mam na koncie w banku"). Sapp
// śledził kartę i gotówkę jako dwa osobne pulе — sapp2 świadomie NIE portuje pulu
// gotówki (user nie prosił o jego podgląd, tylko o to żeby NIE ruszał salda banku) —
// gotówka jest po prostu wyłączona z sumy, nie liczona gdzie indziej.
// Stary klucz — od 2026-11-13 saldo żyje w store/balanceStore.ts (synchronizowane);
// tu tylko odczyt do jednorazowej migracji.
const OFFSET_KEY = 'account_balance_offset_v1';

/** null = nigdy nie wpisane (2026-12-31: zero z migracji odhaczało „Wpisz saldo” w Przewodniku każdemu). */
export async function getBalanceOffset(): Promise<number | null> {
  try {
    const raw = await AsyncStorage.getItem(OFFSET_KEY);
    const n = raw != null ? parseFloat(raw) : NaN;
    return isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

// Czy ten wydatek/przychód realnie rusza saldo konta: TYLKO gdy zapłaciłem JA
// (domyślnie, `payer` nieustawiony = ja) i NIE gotówką (karta/BLIK/przelew idą przez
// bank, gotówka nie). Zapłacone przez Olesię nigdy nie rusza mojego salda, niezależnie
// od metody płatności.
export function affectsBalance(e: Expense): boolean {
  return (e.payer ?? 'me') === 'me' && e.paymentMethod !== 'cash';
}

/**
 * Ile naprawdę zeszło z konta. Pozycja odznaczona w płatności z banku zmniejsza KOSZT (`amount`), ale nie to, co bank
 * pobrał (2026-12-27: odznaczenie podnosiło saldo). Tylko wydatki dodane od `FULL_PAID_FROM`: starsze user wyrównał już
 * ręcznie („Ustaw aktualne saldo”), więc przeliczenie wstecz zepsułoby mu dobre saldo.
 */
export const FULL_PAID_FROM = '2026-12-28';
export function accountOut(e: Expense): number {
  if (e.type !== 'expense' || !e.bankMatched || e.originalCurrency || !e.receiptItems?.length || (e.createdAt ?? '') < FULL_PAID_FROM) return e.amount;
  return Math.max(e.amount, bankPaidOf(e));
}

export function accountBalance(expenses: Expense[], offset: number): number {
  let net = 0;
  for (const e of expenses) {
    if (!affectsBalance(e) || e.payroll) continue; // potrącenie z wypłaty: pieniądze nie przeszły przez konto
    net += e.type === 'income' ? e.amount : -accountOut(e);
  }
  return offset + net;
}
