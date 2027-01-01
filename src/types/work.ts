// Port z sapp (src/types/index.ts's WorkSettings/Employer) 1:1 w polach, ale JEDNA
// świadoma uproszczona architektura (2026-11-09, user: "Pełny port z sapp od razu"):
// sapp ma Employer JAKO WARSTWĘ NAD osobnym, globalnym WorkSettings — bo ~17 miejsc w
// sapp (dashboard/bank/osiągnięcia) czyta `workSettings.workPrefix` BEZPOŚREDNIO, bez
// pojęcia o liście pracodawców, więc `workService.setActiveEmployer()` zwierciadli pola
// aktywnego pracodawcy do tego osobnego store'a, żeby te miejsca "same" zaczęły liczyć
// nową pracę. sapp2 NIE MA żadnego takiego dotychczasowego konsumenta (Praca nie
// istniała w sapp2 przed tą rundą) — więc `Employer[]` + `activeEmployerId` to JEDYNE
// źródło prawdy, bez osobnego mirrorowanego `WorkSettings` i bez całej migracyjnej
// otoczki wokół niego. Funkcjonalnie 1:1 (wiele pracodawców, nadpisania, potwierdzone
// miesiące, ukrywanie starych).
//
// ŚWIADOMIE NIE PORTOWANE: `WorkShift` (ręczne zmiany bez kalendarza, "clock in/out") i
// cały `useWorkEarnings.ts`'s per-sekundowy, żywy licznik zarobków (setInterval 1Hz,
// aktywna zmiana TERAZ, powiadomienia początek/koniec zmiany) — osobna, znacznie
// większa funkcja (sapp's historia: ten licznik kiedyś sam powodował realny lag przez
// wymuszone re-rendery co sekundę). sapp2 zaczyna od trybu kalendarzowego (kolor/prefiks
// eventu) — statyczne stawka/godziny/historia, bez animowanego "zarabiasz TERAZ"
// zegara. Można dobudować później jako osobna, świadoma runda, jeśli faktycznie
// potrzebne.
// Potrącenie z pensji (2026-12-07, user: "pakiet medyczny LuxMed odejmą od wypłaty, nie będzie osobnej transakcji —
// żeby się to liczyło"). Miesięczne, od miesiąca `since` (za który jest wypłata) do `until` włącznie.
export interface PayDeduction { id: string; name: string; amount: number; since: string; until?: string | null }

export interface ConfirmedMonth {
  salary: number;
  hours: number;
  excluded?: boolean;
}

export interface Employer {
  id: string;
  name: string; // np. "Firma X" — user sam nazywa
  // 'manual' = bez tagowania kalendarza, stawka = monthlySalary ÷ hoursPerMonth
  // bezpośrednio. undefined zachowuje się jak 'calendar'.
  workMode?: 'calendar' | 'manual';
  workColor?: string;   // hex koloru — eventy kalendarza z tym kolorem liczą się jako praca
  workPrefix?: string;  // prefiks tytułu — eventy zaczynające się od tego liczą się jako praca
  monthlySalary: number;
  hoursPerMonth: number;
  rateOverride?: number;  // MARTWE (stare dane, ignorowane) — stała stawka to `rateMode: 'fixed'` + `hourlyRate`
  // Stawka godzinowa (2026-12-19, user: „żeby mógł nadal wpisać, że ktoś ma stawkę na godzinę, albo jest liczona
  // automatycznie z wypłat złapanych albo wpisanych”): 'pay' (domyślnie) = Σ wypłat ÷ Σ godzin (utils/workRate.ts);
  // 'fixed' = `hourlyRate` zł/h na stałe — zarobek na żywo, przewidywana wypłata, zegarek. Etat tego nie używa.
  rateMode?: 'pay' | 'fixed' | 'salary'; // 'salary' = stała pensja (utils/workMonth.ts fixedSalary)
  hourlyRate?: number;
  hoursOverride?: number; // ręczne nadpisanie godzin z poprzedniego miesiąca
  salaryOverride?: number; // ręczne nadpisanie kwoty ostatniej wypłaty
  // Miesiące osobiście POTWIERDZONE przez usera (pensja + godziny). Gdy istnieją,
  // szacowana stawka = Σpensja / Σgodziny po nich (uśrednione po miesiącach, którym
  // user ufa), zamiast zgadywania z samej ostatniej wypłaty.
  confirmedMonths?: Record<string, ConfirmedMonth>; // YYYY-MM
  excludedPayMonths?: string[]; // YYYY-MM wyłączone ze średniej liczonej z wypłat
  // Poprawki zmian z kalendarza (2026-12-17, user: „niech da się zobaczyć i zmodyfikować, co łapie”):
  // id eventu → nie licz (`off`) albo inne godziny. Używane wszędzie przez utils/workEvents.ts `editedShiftHours`.
  // `on` (2026-12-19, user: „z listopada nie łapie”): wydarzenie z godzinami, które NIE pasuje do koloru/prefiksu,
  // a user kazał je liczyć jako pracę (Praca → miesiąc → Inne wydarzenia → „Licz jako pracę”).
  shiftEdits?: Record<string, { off?: boolean; hours?: number; on?: boolean }>;
  // Odrzucone podpowiedzi prefiksu z kalendarza (2026-12-20, utils/workPrefixGuess.ts) — małymi literami.
  prefixGuessOff?: string[];
  hidden?: boolean; // wyłączony z ŁĄCZNYCH statystyk (dane zostają, można odkryć z powrotem)
  // Pensja na rękę wpisana ręcznie, liczona TYLKO do pierwszej prawdziwej wypłaty (2026-12-31, nowa osoba bez historii).
  startSalary?: number;
  // Etat (2026-12-06, utils/etat.ts): stała pensja, liczona po dniach roboczych, nie po godzinach z kalendarza.
  // undefined = 'hourly' (stary tryb: kalendarz/ręczny + stawka).
  payKind?: 'etat' | 'hourly';
  paySenders?: string[];      // nadawcy przelewów = wypłaty tej pracy (senderKey), też rozróżnia byłą/aktualną
  startDate?: string;         // YYYY-MM-DD — od kiedy praca (domyślnie z pierwszej wypłaty)
  endDate?: string | null;    // YYYY-MM-DD — koniec = była praca
  etatFraction?: number;      // 1 = pełny etat (8 h/dzień), 0.75, 0.5
  // Za który miesiąc wypłata (2026-12-22, utils/paycheck.ts): 'prev' (domyślnie) = z dołu, do 10. za poprzedni;
  // 'same' = pod koniec miesiąca, za który się pracuje. Ustawiane z Praca → stuknij wypłatę.
  payTiming?: 'prev' | 'same';
  // Urlop z kalendarza (2027-01-01, utils/workLeave.ts): „[UABC]” albo „[ABC] urlop”. Bez pola = płatny, liczony.
  leavePaid?: boolean;        // false = godziny urlopu nie wchodzą do wypłaty
  leaveDays?: number;         // dni w roku (z zaległymi); brak = tylko ile wykorzystane
  leaveOff?: boolean;         // wyłączone: takie wydarzenia są zwykłymi wydarzeniami (Ustawienia → Kalendarz)
  deductions?: PayDeduction[]; // potrącenia z wypłaty (LuxMed, Multisport…) — utils/payroll.ts
  createdAt: number;
  updatedAt?: number; // synchronizacja (2026-11-13)
}

