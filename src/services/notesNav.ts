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
