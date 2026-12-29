import type { useBankQueue } from '@/store/bankQueueStore';
import { zl } from './money';

type Bank = Pick<ReturnType<typeof useBankQueue.getState>, 'pending' | 'history'>;

export const bankTitle = (h: { store: string; amount: number; currency: string }): string =>
  `${h.store || 'Płatność'} · ${h.currency === 'PLN' ? zl(h.amount) : `${h.amount.toFixed(2).replace('.', ',')} ${h.currency}`}`;

/** Wpis dzwoneczka z banku: co się z płatnością stało do teraz i gdzie ją otworzyć. */
export function bankEntry(id: string | undefined, b: Bank, expenseIds: (id: string) => boolean): { status: string; route: '/bank-review' | '/bank-history' | '/finances'; expense?: string } {
  if (b.pending.some((p) => p.id === id)) return { status: 'czeka na zatwierdzenie', route: '/bank-review' };
  const h = b.history.find((x) => x.id === id);
  if (h?.undone) return { status: 'cofnięte', route: '/bank-history' };
  if (h?.expenseId) return expenseIds(h.expenseId) ? { status: 'zapisane w Finansach', route: '/finances', expense: h.expenseId } : { status: 'usunięte z Finansów', route: '/bank-history' };
  return { status: h ? 'odrzucone' : 'z banku', route: '/bank-history' };
}
