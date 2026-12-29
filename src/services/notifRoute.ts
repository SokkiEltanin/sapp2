import { router } from 'expo-router';
import { openTab } from '@/services/nav';

/** Ekran, którego dotyczy powiadomienie: po stuknięciu w nie i z dzwoneczka (components/HistorySheet.tsx). */
export function openNotification(data: Record<string, unknown> | undefined): void {
  const str = (k: string) => (typeof data?.[k] === 'string' ? (data[k] as string) : '');
  switch (data?.route) {
    case 'subscriptions': router.push('/subscriptions'); break;
    case 'replacements': router.push('/replacements' as any); break;
    case 'vehicles': router.push({ pathname: '/vehicles', params: str('vehicleId') ? { id: str('vehicleId') } : {} } as any); break;
    case 'finances': openTab('/finances'); break;
    // strażnik (2026-11-25) → Ustawienia z otwartym Stanem appki
    case 'health': router.push({ pathname: '/settings', params: { health: '1' } } as any); break;
    // Humor → Daily z otwartym wpisem; „Jak się spało?” → formularz samopoczucia; wczorajsze pytanie dotyczy wczoraj (2026-12-27).
    case 'daily': openTab('/daily', { [data.ask === 'sleep' ? 'wellbeing' : 'mood']: `${Date.now()}_${str('moodDate')}` }); break;
    case 'tasks': openTab('/tasks', str('taskId') ? { task: str('taskId') } : undefined); break;
    default: if (str('route').startsWith('/')) router.push(str('route') as any); // wpis dzwoneczka z własną ścieżką
  }
}
