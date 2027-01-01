import { router } from 'expo-router';
import { openTab } from '@/services/nav';
import { useBankQueue } from '@/store/bankQueueStore';
import { useExpensesStore } from '@/store/expensesStore';
import { bankEntry } from '@/utils/bankEntry';

/** Ekran, którego dotyczy powiadomienie: po stuknięciu w nie i z dzwoneczka (components/HistorySheet.tsx). */
export function openNotification(data: Record<string, unknown> | undefined): void {
  const str = (k: string) => (typeof data?.[k] === 'string' ? (data[k] as string) : '');
  switch (data?.route) {
    case 'subscriptions': router.push('/subscriptions'); break;
    case 'replacements': router.push('/replacements' as any); break;
    case 'vehicles': router.push({ pathname: '/vehicles', params: str('vehicleId') ? { id: str('vehicleId') } : {} } as any); break;
    case 'finances': openTab('/finances', str('warranty') ? { warranty: str('warranty') } : str('budget') ? { budget: '1' } : undefined); break;
    case 'bank': {
      const b = bankEntry(str('bankId'), useBankQueue.getState(), (id) => useExpensesStore.getState().expenses.some((e) => e.id === id));
      if (b.route === '/finances') openTab('/finances', { expense: b.expense! });
      else router.push(b.route as any);
      break;
    }
    case 'bank-missed': router.push({ pathname: '/settings', params: { missed: '1' } } as any); break;
    // strażnik (2026-11-25) → Ustawienia z otwartym Stanem appki
    case 'health': router.push({ pathname: '/settings', params: { health: '1' } } as any); break;
    // Humor i „Jak się spało?” → ten sam formularz humoru (sen jest w nim od 2026-12-21, w Ciele go nie ma); wczorajsze pytanie dotyczy wczoraj.
    case 'daily': openTab('/daily', { mood: `${Date.now()}_${str('moodDate')}` }); break;
    case 'tasks': openTab('/tasks', str('taskId') ? { task: str('taskId') } : undefined); break;
    default: if (str('route').startsWith('/')) router.push(str('route') as any); // wpis dzwoneczka z własną ścieżką
  }
}
