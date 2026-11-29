import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { safeStorage } from '@/services/safeStorage';

// Profil (2026-11-17, user: "nie dodaliśmy danych w profilu — imię, data urodzenia itp.").
// Używane: BMI i wiek w panelu ciała (BodySheet), urodziny w "Najbliższych eventach" na
// Dashboardzie (utils/profile.ts). Synchronizowane w dokumencie `prefs` (cloudSync).
export interface Profile {
  name: string;
  birthDate: string | null;  // YYYY-MM-DD
  heightCm: number | null;
  stepsGoal?: number | null; // cel kroków dziennie (2026-11-29, okno kroków); brak = DEFAULT_STEPS_GOAL
}
interface ProfileState extends Profile {
  t: number;
  setProfile: (p: Partial<Profile>) => void;
}

export const useProfileStore = create<ProfileState>()(
  persist(
    (set) => ({
      name: '', birthDate: null, heightCm: null, stepsGoal: null, t: 0,
      setProfile: (p) => set({ ...p, t: Date.now() }),
    }),
    { name: 'profile-v1', storage: createJSONStorage(() => safeStorage), partialize: (s) => ({ name: s.name, birthDate: s.birthDate, heightCm: s.heightCm, stepsGoal: s.stepsGoal, t: s.t }) },
  ),
);
