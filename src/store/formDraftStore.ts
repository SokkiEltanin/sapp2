import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { safeStorage } from '@/services/safeStorage';
import { DATE_LOCALE } from '@/i18n';

// Kopia robocza innych formularzy (2026-12-15, ten sam wzorzec co taskDraftStore): nowy wydatek, nowe wydarzenie.
// Zapis przy każdej zmianie, zamknięcie bez „Zapisz” jej nie kasuje; kasuje zapis i „Wyczyść”. Tylko to urządzenie.
export interface FormDraft<T = unknown> { data: T; savedAt: string }

interface FormDraftState {
  drafts: Record<string, FormDraft>;
  save: (key: string, data: unknown) => void;
  clear: (key: string) => void;
}

export const useFormDraftStore = create<FormDraftState>()(
  persist(
    (set) => ({
      drafts: {},
      save: (key, data) => set((st) => ({ drafts: { ...st.drafts, [key]: { data, savedAt: new Date().toISOString() } } })),
      clear: (key) => set((st) => {
        if (!(key in st.drafts)) return st;
        const next = { ...st.drafts };
        delete next[key];
        return { drafts: next };
      }),
    }),
    { name: 'form-draft-v1', storage: createJSONStorage(() => safeStorage) },
  ),
);

export const draftTime = (iso: string) =>
  new Date(iso).toLocaleString(DATE_LOCALE, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
