import { router } from 'expo-router';
import { useNotesStore } from '@/store/notesStore';

// Nowa notatka + przejście do edytora (lista notatek, kafel Dashboardu).
export function openNewNote(pinned = false, folderId: string | null = null): void {
  const n = useNotesStore.getState().create('text', pinned, folderId);
  router.push({ pathname: '/note', params: { id: n.id } } as any);
}
export function openNote(id: string): void {
  router.push({ pathname: '/note', params: { id } } as any);
}

type Route = { name: string; key?: string };
/**
 * Przypięcie z edytora (2027-01-02, user: „przypinasz inną do dashboardu i nie wracasz do dashboardu, tylko cofasz najpierw do
 * notatek, potem do starej notatki”): spod otwartej notatki znikają lista i poprzednie notatki, więc jedno „wstecz” pokazuje
 * ją od razu na kafelku. null = nic do sprzątania albo pod spodem jest inny ekran (Szukaj, Ustawienia).
 */
export function stackAfterPin<T extends Route>(routes: readonly T[]): T[] | null {
  const last = routes[routes.length - 1], under = routes.slice(0, -1), rest = under.filter((r) => r.name !== 'notes' && r.name !== 'note');
  return last?.name === 'note' && rest.length === 1 && under.length > 1 ? [...rest, last] : null;
}
