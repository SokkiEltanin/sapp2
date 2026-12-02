import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { safeStorage } from '@/services/safeStorage';
import { setPayBirthDate } from '@/utils/payCalc';

// Profil (2026-11-17, user: "nie dodaliśmy danych w profilu — imię, data urodzenia itp.").
// Używane: BMI i wiek w panelu ciała (BodySheet), urodziny w "Najbliższych eventach" na
// Dashboardzie (utils/profile.ts). Synchronizowane w dokumencie `prefs` (cloudSync — cały obiekt `cleanProfile`).
// 2026-12-02 (user: "w profilu wszystkie podstawowe dane pod BMI"): płeć (zakres zdrowej wagi / BMR), waga
// docelowa (linia na wykresie wagi), cel snu (okno snu). Nowe pole → `Profile` + `PROFILE_DEFAULTS` + `cleanProfile`.
export type Sex = 'm' | 'f';
export interface Profile {
  name: string;
  birthDate: string | null;  // YYYY-MM-DD
  heightCm: number | null;
  sex: Sex | null;
  targetWeightKg: number | null;
  stepsGoal: number | null;  // cel kroków dziennie (okno kroków); brak = DEFAULT_STEPS_GOAL
  sleepGoalMin: number | null; // cel snu w minutach (okno snu); brak = SLEEP_GOAL_MIN (8 h)
}
export const PROFILE_DEFAULTS: Profile = { name: '', birthDate: null, heightCm: null, sex: null, targetWeightKg: null, stepsGoal: null, sleepGoalMin: null };

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
/** Profil z niepewnego źródła (chmura, stara wersja) — tylko znane pola, złe typy → domyślne. */
export function cleanProfile(v: any): Profile {
  return {
    name: typeof v?.name === 'string' ? v.name : '',
    birthDate: typeof v?.birthDate === 'string' ? v.birthDate : null,
    heightCm: num(v?.heightCm),
    sex: v?.sex === 'm' || v?.sex === 'f' ? v.sex : null,
    targetWeightKg: num(v?.targetWeightKg),
    stepsGoal: num(v?.stepsGoal),
    sleepGoalMin: num(v?.sleepGoalMin),
  };
}

interface ProfileState extends Profile {
  t: number;
  setProfile: (p: Partial<Profile>) => void;
}

export const useProfileStore = create<ProfileState>()(
  persist(
    (set) => ({
      ...PROFILE_DEFAULTS, t: 0,
      setProfile: (p) => set({ ...p, t: Date.now() }),
    }),
    {
      name: 'profile-v1', storage: createJSONStorage(() => safeStorage),
      partialize: (s) => ({ ...cleanProfile(s), t: s.t }),
      merge: (persisted, current) => ({ ...current, ...cleanProfile(persisted), t: (persisted as { t?: number })?.t ?? 0 }),
    },
  ),
);

// Data urodzenia dla liczenia netto (ulga do 26 lat, status studenta) — utils/payCalc.ts.
useProfileStore.subscribe((st) => setPayBirthDate(st.birthDate));
setPayBirthDate(useProfileStore.getState().birthDate);
