import { openTab, openScreen } from '@/services/nav';
import { useBankQueue } from '@/store/bankQueueStore';
import { useExpensesStore } from '@/store/expensesStore';
import { bankEntry } from '@/utils/bankEntry';

/** Ekran, którego dotyczy powiadomienie: po stuknięciu w nie i z dzwoneczka (components/HistorySheet.tsx). */
export function openNotification(data: Record<string, unknown> | undefined): void {
  const str = (k: string) => (typeof data?.[k] === 'string' ? (data[k] as string) : '');
  switch (data?.route) {
    case 'subscriptions': openScreen('/subscriptions'); break;
    case 'replacements': openScreen('/replacements'); break;
    case 'vehicles': openScreen({ pathname: '/vehicles', params: str('vehicleId') ? { id: str('vehicleId') } : {} }); break;
    case 'finances': openTab('/finances', str('warranty') ? { warranty: str('warranty') } : str('budget') ? { budget: '1' } : undefined); break;
    case 'bank': {
      const b = bankEntry(str('bankId'), useBankQueue.getState(), (id) => useExpensesStore.getState().expenses.some((e) => e.id === id));
      if (b.route === '/finances') openTab('/finances', { expense: b.expense! });
      else openScreen(b.route);
      break;
    }
    case 'bank-missed': openScreen({ pathname: '/settings', params: { missed: '1' } }); break;
    // strażnik (2026-11-25) → Ustawienia z otwartym Stanem appki
    case 'health': openScreen({ pathname: '/settings', params: { health: '1' } }); break;
    // Humor i „Jak się spało?” → ten sam formularz humoru (sen jest w nim od 2026-12-21, w Ciele go nie ma); wczorajsze pytanie dotyczy wczoraj.
    case 'daily': openTab('/daily', { mood: `${Date.now()}_${str('moodDate')}` }); break;
    case 'tasks': openTab('/tasks', str('taskId') ? { task: str('taskId') } : undefined); break;
    default: if (str('route').startsWith('/')) openScreen(str('route')); // wpis dzwoneczka z własną ścieżką
  }
}
