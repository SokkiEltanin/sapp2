// Port z sapp (src/types/index.ts's Vehicle/VehicleMaintenance/OdometerReading) —
// "zakładka Pojazdy" (2026-11-09, user: "zależy mi na monitoringu jak w sapp tylko
// lepszym będziemy monitorować samochód przebieg, co robione w nim, ile na paliwo
// (aktualny przebieg, cena i ilość litrów czy LPG czy benzyna czy co tam [to będzie
// w kreatorze pojazdu co pije])").
//
// ULEPSZENIE względem sapp (nie tylko port): sapp trzyma `OdometerReading` (tylko
// {date,km}) ZUPEŁNIE osobno od wydatków na paliwo — `costPerKm()` tylko zgaduje
// koszt z PIERWSZEGO/OSTATNIEGO odczytu i sumy wydatków w tym oknie, nie wie ile
// faktycznie litrów wlano przy KTÓRYM przebiegu. `FuelLog` niżej to NOWY, bogatszy
// rekord — jedno "Zatankuj" w app/vehicles.tsx zapisuje przebieg+typ paliwa+litry+
// kwotę RAZEM (i tworzy powiązany `Expense`, otagowany tagiem pojazdu, więc wpada w
// ISTNIEJĄCE agregaty Finansów za darmo) — to właśnie pozwala policzyć realne
// zużycie L/100km między kolejnymi tankowaniami, czego sapp nie potrafi w ogóle.
//
// Dopasowanie wydatku do pojazdu: tag + automatyka paliwa (główny samochód), a od
// 2026-11-15 także ręcznie (`Expense.vehicleId` / `vehicleOff`, karta "Wydatki
// pojazdu" w app/vehicles.tsx) — patrz utils/vehicleMatch.ts expenseMatchesVehicle. `tireSeason`
// pominięte (przypomnienie o wymianie opon sezonowych — osobna, mniejsza funkcja,
// można dobudować później, nie blokuje reszty).
export type VehicleKind = 'car' | 'motorcycle' | 'scooter' | 'bike' | 'other';
export type FuelType = 'benzyna' | 'diesel' | 'lpg' | 'elektryczny';

export const FUEL_TYPE_LABEL: Record<FuelType, string> = {
  benzyna: 'Benzyna', diesel: 'Diesel', lpg: 'LPG', elektryczny: 'Elektryczny',
};

export const VEHICLE_KIND_LABEL: Record<VehicleKind, string> = {
  car: 'Samochód', motorcycle: 'Motocykl', scooter: 'Skuter', bike: 'Rower', other: 'Inny',
};

// Kind-aware: tylko pojazdy spalinowe/elektryczne mają sens z "co pije" (kreator
// pokazuje ten krok TYLKO dla tych rodzajów — rower pomija go całkiem).
// Lakiery do wyboru (2026-11-29). Kolor bazowy — appka dokłada matowe cieniowanie, więc na kaflu auto jest ciemniejsze.
export const DEFAULT_CAR_PAINT = '#4a5059';
export const CAR_PAINTS: { c: string; l: string }[] = [
  { c: '#4a5059', l: 'Grafit' },
  { c: '#2b2f35', l: 'Ciemnoszary' },
  { c: '#15171a', l: 'Czarny' },
  { c: '#8e959d', l: 'Srebrny' },
  { c: '#c9ccd0', l: 'Jasnosrebrny' },
  { c: '#e6e6e3', l: 'Biały' },
  { c: '#2c3d57', l: 'Granatowy' },
  { c: '#3d5c7d', l: 'Niebieski' },
  { c: '#5e1f25', l: 'Bordowy' },
  { c: '#a32b2b', l: 'Czerwony' },
  { c: '#2f4a3a', l: 'Butelkowa zieleń' },
  { c: '#6e6253', l: 'Beż' },
];

export function vehicleHasFuel(kind: VehicleKind): boolean {
  return kind === 'car' || kind === 'motorcycle' || kind === 'scooter';
}

/** Hulajnoga elektryczna (rodzaj skuter, bryła „hulajnoga”) — bez tankowania, OC, przeglądu i oleju. */
export function isKickScooter(v: Partial<Pick<Vehicle, 'kind' | 'body'>>): boolean {
  return v.kind === 'scooter' && bodyOf({ kind: v.kind, body: v.body }) === 'hulajnoga';
}

/** Czy pojazd się tankuje (2026-12-13): rodzaj z silnikiem, ale nie hulajnoga. */
export function vehicleUsesFuel(v: Pick<Vehicle, 'kind'> & Partial<Pick<Vehicle, 'body'>>): boolean {
  return vehicleHasFuel(v.kind) && !isKickScooter(v);
}

/** Pojazd bez licznika km i tankowań (rower, inny) — Pojazdy pokazują wtedy koszty części i łańcuch. */
export function vehicleHasOdometer(v: Pick<Vehicle, 'kind'> & Partial<Pick<Vehicle, 'body'>>): boolean {
  return v.kind !== 'bike' && v.kind !== 'other';
}

/**
 * Kluczowe terminy wg rodzaju (2026-12-13, user: „nie będziesz robił rozrządu w rowerze ani w skuterze”):
 * auto/motocykl/skuter = przegląd, OC, olej (elektryk bez oleju); hulajnoga, rower, inny = żadnych.
 */
export function maintKindsFor(v: Partial<Pick<Vehicle, 'kind' | 'body' | 'fuelTypes'>>): MaintKind[] {
  if (!v.kind) return ['przeglad', 'oc', 'olej'];
  if (!vehicleHasFuel(v.kind) || isKickScooter(v)) return [];
  const ft = v.fuelTypes ?? [];
  const electric = ft.length > 0 && ft.every((f) => f === 'elektryczny');
  return electric ? ['przeglad', 'oc'] : ['przeglad', 'oc', 'olej'];
}

// Terminy auta (2026-11-29, user: "do kiedy jest przegląd (kiedy był robiony i do kiedy), tak samo OC
// z przypomnieniami, i wymiany oleju"). Trzy "kluczowe" wpisy serwisu mają `kind` — Pojazdy pokazują je
// jako karty Terminy, a Dashboard najbliższy z nich. Stare wpisy bez `kind` rozpoznaje etykieta
// (utils/vehicleDeadlines.ts maintKindOf).
export type MaintKind = 'przeglad' | 'oc' | 'olej';
export const MAINT_KIND_LABEL: Record<MaintKind, string> = {
  przeglad: 'Przegląd techniczny', oc: 'OC', olej: 'Wymiana oleju',
};

/** Co wpis dopisał do istniejącej płatności — usunięcie wpisu zdejmuje dokładnie to (2026-12-27). */
export interface LinkAdded { pin?: boolean; tags?: string[] }

export interface VehicleMaintenance {
  id: string;
  label: string;           // "Wymiana oleju", "Smarowanie łańcucha", custom
  date: string;             // ISO data wykonania (OC: początek polisy)
  intervalMonths?: number;  // interwał przypomnienia (opcjonalny)
  expenseId?: string;       // powiązana transakcja (opcjonalnie)
  kind?: MaintKind;
  dueDate?: string;         // jawne "do kiedy" (przegląd z dowodu, koniec polisy OC) — ma pierwszeństwo przed interwałem
  odometerKm?: number;      // przebieg przy wykonaniu (olej)
  intervalKm?: number;      // co ile km (olej) — termin = wcześniejszy z km i miesięcy
  cost?: number;            // koszt (zł), gdy podany — wydatek w expenseId
  linkedExisting?: boolean; // expenseId to wydatek, który już był (np. z banku) — usunięcie wpisu go nie kasuje
  linkAdded?: LinkAdded;
  // Wymiana oleju (2026-11-29, user: "jaki to olej/filtr i czy było coś wymieniane dodatkowo — filtry kabinowe,
  // oleju, powietrza itp."):
  oil?: string;             // rodzaj oleju, np. "5W-30 Castrol EDGE"
  filter?: string;          // model filtra oleju, np. "Filtron OP 526/1"
  parts?: string[];         // co jeszcze wymieniono przy okazji (OIL_EXTRA_PARTS + własne)
  // Praca przy aucie (2026-11-29, książka serwisowa): gdzie i co dokładnie.
  shop?: string;            // warsztat / kto robił
  note?: string;            // opis
  // Części z paragonu (2026-12-22, user: „kupiłem oleje i filtry wcześniej — żeby nie naliczyło drugi raz; podpiąć
  // cenę oleju jako jednostkowy produkt z paragonu”): koszt = suma pozycji, bez nowego wydatku (paragon już jest).
  items?: MaintItem[];
  /** Kwota wpisana ręcznie, inna niż płatność z banku — synchronizacja kosztów jej nie nadpisuje. */
  ownAmount?: boolean;
}

/** Pozycja paragonu zużyta przy wpisie: `qty` sztuk po `unitPrice` (część zakupu — np. 1 z 2 butelek oleju). */
export interface MaintItem { expenseId: string; name: string; unitPrice: number; qty: number }

/** Rzeczy zwykle wymieniane razem z olejem (do zaznaczenia przy wymianie). */
export const OIL_EXTRA_PARTS = ['Filtr oleju', 'Filtr powietrza', 'Filtr kabinowy', 'Filtr paliwa', 'Filtry LPG', 'Świece'];
/** Typowe interwały części (podpowiedź przy ustawianiu przypomnienia; do zmiany). */
export const PART_INTERVAL_DEFAULTS: Record<string, { months?: number; km?: number }> = {
  'Filtr kabinowy': { months: 12, km: 15000 },
  'Filtr powietrza': { months: 24, km: 30000 },
  'Filtr paliwa': { months: 24, km: 30000 },
  'Filtry LPG': { months: 12, km: 15000 },
  'Świece': { months: 36, km: 60000 },
  'Klocki hamulcowe': { months: 24, km: 30000 },
  'Tarcze hamulcowe': { months: 48, km: 60000 },
  'Pasek klinowy': { months: 48, km: 60000 },
  'Wycieraczki': { months: 12 },
};

// Bogaty rekord tankowania — przebieg+typ+litry+kwota RAZEM (patrz komentarz na
// górze pliku — to jest ULEPSZENIE względem sapp's osobnego OdometerReading).
export interface FuelLog {
  id: string;
  date: string;
  odometerKm: number;
  fuelType: FuelType;
  liters: number;
  amount: number;      // łączna kwota zapłacona (zł)
  expenseId?: string;  // auto-utworzony, otagowany Expense (dla agregatów Finansów)
  // true = podpięty do JUŻ ISTNIEJĄCEGO wydatku (np. złapanego z banku) zamiast
  // tworzyć nowy — usunięcie tankowania NIE kasuje wtedy tego wydatku.
  linkedExisting?: boolean;
  linkAdded?: LinkAdded;
  // Kwota paliwa inna niż płatność (hot dog, kawa) — nie wyrównywać do wydatku (2026-12-27).
  ownAmount?: boolean;
  // Dolewka, NIE do pełna (2026-12-03, user: "miałem pół baku i zatankowałem 17,1 l — skąd
  // aplikacja wie?"). Brak pola = do pełna (stare wpisy). Spalanie liczy się od pełnego do
  // pełnego: litry dolewek doliczane do najbliższego tankowania do pełna (utils/vehicleMatch.ts fuelSegments).
  partial?: boolean;
  /** Stacja (2027-01-02). Brak = appka czyta ją z podpiętej płatności (utils/fuelStations.ts `stationOf`). */
  station?: string;
  /** Rabat na paliwo w zł; `amount` jest już po nim. */
  discount?: number;
}

/** To, co wpisuje formularz tankowania. */
export type FuelInput = Pick<FuelLog, 'date' | 'odometerKm' | 'fuelType' | 'liters' | 'amount' | 'partial' | 'station' | 'discount'>;

// Samodzielny odczyt licznika (pojazdy bez paliwa, np. rower, albo dowolny ręczny
// wpis niezwiązany z tankowaniem) — ten sam kształt co sapp's `OdometerReading`.
export interface OdometerReading {
  id: string;
  date: string;
  km: number;
}

/** Wymiana licznika (utils/odoSwap.ts): `totalKm` = przebieg łączny auta w dniu wymiany, `newKm` = co pokazywał wtedy nowy zegar. */
export interface OdoSwap { id: string; date: string; totalKm: number; newKm: number }

export interface Vehicle {
  id: string;
  name: string;               // "Octavia", "Mój rower"
  kind: VehicleKind;
  tag: string;                 // znormalizowany tag auto-dopasowujący wydatki (np. "rower")
  color: string;                // hex, do chipów/akcentów UI
  // Kolor lakieru auta na Dashboardzie i w podglądzie (2026-11-29, user: "wybór koloru w Pojazdach") — osobno od
  // `color` (chipy UI muszą być jasne na ciemnym tle, a lakier bywa czarny). Brak = DEFAULT_CAR_PAINT.
  paint?: string;
  // Połysk lakieru 0..1 (2026-11-29, user: "poziom matowienia / metaliku"): 0 = mat, 0.5 = satyna, 1 = metalik.
  // Brak = mat (tak było dotąd). W appce = przezroczystość warstwy odblasków (assets/car/octavia-spec.webp).
  gloss?: number;
  // Wygląd auta na kaflu (2026-12-08, user: „inne felgi do wyboru, tryb świateł i ich mocy, z migaczami”).
  // Warstwy w assets/car (octavia-wheel-*, octavia-light-*), patrz CarSpin. Brak = kołpaki srebrne, światła wył.
  rims?: CarRims; rimColor?: CarRimColor; lights?: CarLights; blinker?: CarBlinker;
  // Typ nadwozia na kaflu (2026-12-12): bryła bez logo (assets/car/<typ>-*.webp); brak = 'octavia' (stara Octavia II,
  // jedyna z wyborem felg i światłami). Lista i autorzy modeli: CAR_BODIES niżej.
  body?: CarBody;
  // Od kiedy pojazd jest usera (2026-11-29, user: po "+2857 km w miesiącu" z historii poprzedniego właściciela):
  // średnie km/mies., koszt na km i termin oleju z km liczą się od tej daty; wpisy serwisu sprzed niej są
  // w książce serwisowej jako "przed zakupem" (poza sumami). `ownedKm` = przebieg przy zakupie (odczyt licznika).
  ownedSince?: string;
  ownedKm?: number;
  /** wymiany licznika; wszystkie przebiegi w danych są łączne, nie z zegara (utils/odoSwap.ts) */
  odoSwaps?: OdoSwap[];
  /** dzień sprzedaży (2026-12-28): historia i koszty zostają, znikają przypomnienia, Dashboard i łapanie wydatków po tym dniu */
  soldOn?: string;
  // Przypomnienia dla części (2026-11-29, user: "przypomnienia dla części, np. filtr kabinowy co rok"):
  // nazwa części (jak w `VehicleMaintenance.parts`) → co ile miesięcy / km. Termin od ostatniej wymiany tej części.
  partIntervals?: Record<string, { months?: number; km?: number }>;
  /** Było główne, zanim ustawiono inne — po sprzedaży odzyskuje swoje dawne paliwo (SoldSheet, 2026-12-31). */
  wasMain?: boolean;
  isMainCar?: boolean;          // ten samochód łapie generyczne "wygląda na paliwo" wydatki
  fuelTypes?: FuelType[];       // co pije (kreator) — puste/undefined dla roweru
  maintenance: VehicleMaintenance[];
  fuelLog: FuelLog[];
  odometerLog: OdometerReading[];
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export const activeVehicles = <T extends Partial<Pick<Vehicle, 'soldOn'>>>(vs: T[]): T[] => vs.filter((v) => !v.soldOn);

export type CarRims = 'hub' | 'alu';
export type CarRimColor = 'silver' | 'graphite' | 'black';
export type CarLights = 'auto' | 'off' | 'parking' | 'low' | 'high';
export type CarBlinker = 'off' | 'left' | 'right' | 'hazard';
/** `urgent` = termin przekroczony (auto-awaryjne, carAuto.ts) — liczony przez wołającego, nie zapisywany. */
export type CarLook = Pick<Vehicle, 'rims' | 'rimColor' | 'lights' | 'blinker' | 'body'> & { urgent?: boolean };
/** Kolor felg z domyślnym (2026-12-13, user: „białe felgi brzydkie, domyślnie ciemniejsze”): Klasyk srebrne kołpaki, bryły grafit. */
export const rimColorOf = (l?: CarLook | null): CarRimColor => l?.rimColor ?? ((l?.body ?? 'octavia') === 'octavia' ? 'silver' : 'graphite');
export type CarBody = 'octavia' | 'hatchback' | 'sedan' | 'kombi' | 'liftback' | 'suv' | 'pickup' | 'van'
  | 'motocykl' | 'motorower' | 'skuter' | 'hulajnoga' | 'rower';
// Modele 3D ze Sketchfab (licencje CC-BY / Sketchfab Standard / CC-BY-NC-SA) — znaczki i tablice usunięte przy renderze
// (scripts/car-render/bodies.json). Autor musi być podany w appce (Pojazdy → Edytuj, pod wyborem nadwozia).
// `kind` = rodzaj pojazdu, w którym bryła jest do wyboru (2026-12-13: jednoślady — user: „rower, skuter, motocykl, motor”).
export const CAR_BODIES: { key: CarBody; label: string; kind: VehicleKind; credit?: string }[] = [
  { key: 'hatchback', label: 'Hatchback', kind: 'car', credit: 'Luquita (CC BY)' },
  { key: 'sedan', label: 'Sedan', kind: 'car', credit: 'Ddiaz Design (CC BY-NC-SA)' },
  { key: 'kombi', label: 'Kombi', kind: 'car', credit: 'geyges (Sketchfab Standard)' },
  { key: 'liftback', label: 'Liftback', kind: 'car', credit: 'geyges (Sketchfab Standard)' },
  { key: 'suv', label: 'SUV', kind: 'car', credit: 'David_Holiday (CC BY)' },
  { key: 'pickup', label: 'Pickup', kind: 'car', credit: 'Asadawut.Kaewma (CC BY)' },
  { key: 'van', label: 'Van', kind: 'car', credit: 'geyges (Sketchfab Standard)' },
  { key: 'octavia', label: 'Klasyk', kind: 'car' },
  { key: 'motocykl', label: 'Sportowy', kind: 'motorcycle', credit: 'Hari (Sketchfab Standard)' },
  { key: 'motorower', label: 'Motorower', kind: 'motorcycle', credit: 'clownworldhouse (Sketchfab Standard)' },
  { key: 'skuter', label: 'Skuter', kind: 'scooter', credit: 'Marina Belov (Sketchfab Standard)' },
  { key: 'hulajnoga', label: 'Hulajnoga', kind: 'scooter', credit: 'assetfactory (Sketchfab Standard)' },
  { key: 'rower', label: 'Rower', kind: 'bike', credit: 'Leanid (Sketchfab Standard)' },
];
/** Bryły do wyboru dla rodzaju pojazdu („Inny” = brak modelu). */
export const bodiesFor = (kind: VehicleKind) => CAR_BODIES.filter((b) => b.kind === kind);
/** Bryła pojazdu z domyślną: zapisana, jeśli pasuje do rodzaju; auto bez wyboru = Klasyk (stare auta), reszta = pierwsza z listy. */
export function bodyOf(v: Pick<Vehicle, 'kind' | 'body'>): CarBody | null {
  const list = bodiesFor(v.kind);
  if (!list.length) return null;
  if (v.body && list.some((b) => b.key === v.body)) return v.body;
  return v.kind === 'car' ? 'octavia' : list[0].key;
}
