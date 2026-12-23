// Samopoczucie (2026-12-21, user: „rano jak ci się spało zamiast humoru — jakość snu i samopoczucie;
// formularz z ludzikiem (kobieta/mężczyzna z profilu), najpierw obszar, potem konkretna część albo cały
// obszar; przedłużanie bólu, że nadal boli, rodzaj bólu; historia jak w humorze”).
// Dwa rodzaje wpisów, oba synchronizowane (services/cloudSync.ts sync_wellbeing / sync_pains):
//   WellDay — jeden na dzień (id `w_<data>`): jakość snu, samopoczucie, objawy, notatka.
//   Pain    — epizod bólu: miejsce + rodzaj + siła dzień po dniu (`days`), „przeszło” = `endedAt`.
// Logika: utils/wellbeing.ts (testy), ludzik: components/wellbeing/BodyMap.tsx.

export interface WellDay {
  id: string;            // w_<RRRR-MM-DD>
  date: string;
  sleepQ?: number;       // 1..5 jak się spało
  feel?: number;         // 1..5 jak się czujesz (ciało)
  symptoms?: string[];   // klucze SYMPTOMS
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export type BodyView = 'front' | 'back';
export type AreaId =
  | 'head' | 'neck' | 'chest' | 'belly' | 'pelvis'
  | 'upperBack' | 'lowerBack' | 'glutes'
  | 'armL' | 'armR' | 'legL' | 'legR';
export type Side = 'L' | 'P' | 'LP';

export interface Pain {
  id: string;
  area: AreaId;
  part: string | null;          // null = cały obszar
  side?: Side;                  // tylko dla części parzystych (ucho, oko, kolano w obszarze głowy/tułowia)
  detail?: string;              // dłoń: HAND_DETAIL (wnętrze, grzbiet, który palec)
  teeth?: number[];             // part 'teeth': numery FDI (11–48), puste = zęby ogólnie
  since?: string;               // od kiedy boli (data), gdy zaczęło się przed pierwszym wpisem
  sense?: Sense;                // co się czuje: brak (albo 'pain') = ból (2026-12-21, user: „jak coś swędzi, nie tylko boli”)
  kinds: string[];              // klucze PAIN_KINDS
  days: Record<string, number>; // data → siła 1..5 (dni, w które bolało)
  endedAt?: string | null;      // data „przeszło”
  note?: string;
  createdAt: string;
  updatedAt: string;
}

// `g` = rodzaj części parzystej do „lewy/lewa/lewe” (f żeński, n nijaki i mnogi, brak = męski).
// `organ` = narząd: stuka się go w widoku „Narządy” (utils/body3d ORGAN_PLACE), nie jako przycisk pod ludzikiem.
// `muscle` = grupa mięśni z widoku „Mięśnie” (utils/body3d MUSCLE_PLACE), też nie jako przycisk.
export interface BodyPart { id: string; label: string; sided?: boolean; g?: 'f' | 'n'; sex?: 'f' | 'm'; organ?: true; muscle?: true }
export interface BodyArea { id: AreaId; label: string; views: BodyView[]; parts: BodyPart[] }

const ARM: BodyPart[] = [
  { id: 'shoulder', label: 'bark' }, { id: 'upperArm', label: 'ramię' }, { id: 'elbow', label: 'łokieć' },
  { id: 'forearm', label: 'przedramię' }, { id: 'wrist', label: 'nadgarstek' }, { id: 'hand', label: 'dłoń' }, { id: 'fingers', label: 'palce' },
  { id: 'delt', label: 'mięsień naramienny', muscle: true }, { id: 'biceps', label: 'biceps', muscle: true }, { id: 'triceps', label: 'triceps', muscle: true },
];
const LEG: BodyPart[] = [
  { id: 'hip', label: 'biodro' }, { id: 'thigh', label: 'udo' }, { id: 'knee', label: 'kolano' }, { id: 'shin', label: 'piszczel' },
  { id: 'calf', label: 'łydka' }, { id: 'ankle', label: 'kostka' }, { id: 'foot', label: 'stopa' }, { id: 'heel', label: 'pięta' }, { id: 'toes', label: 'palce stóp' },
  { id: 'quads', label: 'mięsień czworogłowy', muscle: true }, { id: 'adductors', label: 'przywodziciele', muscle: true }, { id: 'hamstrings', label: 'tył uda (dwugłowy)', muscle: true },
];

export const BODY_AREAS: BodyArea[] = [
  { id: 'head', label: 'Głowa', views: ['front', 'back'], parts: [
    { id: 'forehead', label: 'czoło' }, { id: 'temple', label: 'skroń', sided: true, g: 'f' }, { id: 'crown', label: 'czubek głowy' },
    { id: 'occiput', label: 'tył głowy' }, { id: 'eye', label: 'oko', sided: true, g: 'n' }, { id: 'ear', label: 'ucho', sided: true, g: 'n' },
    { id: 'sinus', label: 'nos i zatoki' }, { id: 'cheek', label: 'policzek' }, { id: 'mouth', label: 'usta' }, { id: 'chin', label: 'broda', g: 'f' }, { id: 'teeth', label: 'zęby' }, { id: 'jaw', label: 'szczęka', sided: true, g: 'f' },
  ] },
  { id: 'neck', label: 'Szyja', views: ['front', 'back'], parts: [
    { id: 'throat', label: 'gardło' }, { id: 'nape', label: 'kark' }, { id: 'neckSide', label: 'bok szyi', sided: true },
  ] },
  { id: 'chest', label: 'Klatka piersiowa', views: ['front'], parts: [
    { id: 'sternum', label: 'mostek' }, { id: 'heart', label: 'okolica serca', organ: true }, { id: 'breast', label: 'pierś', sided: true, g: 'f' },
    { id: 'ribs', label: 'żebra', sided: true, g: 'n' }, { id: 'lungs', label: 'płuca / oddech', organ: true },
    { id: 'trachea', label: 'tchawica', organ: true }, { id: 'esophagus', label: 'przełyk', organ: true },
    { id: 'pec', label: 'mięsień piersiowy', sided: true, muscle: true },
  ] },
  { id: 'belly', label: 'Brzuch', views: ['front'], parts: [
    { id: 'stomach', label: 'żołądek (nadbrzusze)' }, { id: 'rightUpper', label: 'prawe podżebrze' }, { id: 'leftUpper', label: 'lewe podżebrze' },
    { id: 'navel', label: 'okolica pępka' }, { id: 'lowerBelly', label: 'podbrzusze' }, { id: 'bellySide', label: 'bok brzucha', sided: true },
    { id: 'liver', label: 'wątroba', organ: true }, { id: 'gallbladder', label: 'woreczek żółciowy', organ: true }, { id: 'spleen', label: 'śledziona', organ: true },
    { id: 'pancreas', label: 'trzustka', organ: true }, { id: 'intestine', label: 'jelito cienkie', organ: true }, { id: 'colon', label: 'jelito grube', organ: true },
    { id: 'appendix', label: 'wyrostek robaczkowy', organ: true },
    { id: 'abs', label: 'mięśnie brzucha', muscle: true }, { id: 'oblique', label: 'mięśnie skośne', sided: true, g: 'n', muscle: true },
  ] },
  { id: 'pelvis', label: 'Miednica', views: ['front'], parts: [
    { id: 'groin', label: 'pachwina', sided: true, g: 'f' }, { id: 'bladder', label: 'pęcherz' },
    { id: 'period', label: 'ból miesiączkowy', sex: 'f' }, { id: 'ovary', label: 'jajnik', sided: true, sex: 'f' },
    { id: 'intimate', label: 'okolice intymne' },
  ] },
  { id: 'upperBack', label: 'Górne plecy', views: ['back'], parts: [
    { id: 'shoulderBlade', label: 'łopatka', sided: true, g: 'f' }, { id: 'betweenBlades', label: 'między łopatkami' }, { id: 'thoracicSpine', label: 'kręgosłup (środek)' },
    { id: 'traps', label: 'kaptur (czworoboczny)', muscle: true }, { id: 'lats', label: 'mięsień najszerszy grzbietu', sided: true, muscle: true },
  ] },
  { id: 'lowerBack', label: 'Dolne plecy', views: ['back'], parts: [
    { id: 'lumbar', label: 'lędźwie / krzyż' }, { id: 'kidney', label: 'nerka', sided: true, g: 'f' }, { id: 'lumbarSide', label: 'bok pleców', sided: true },
    { id: 'erectors', label: 'prostowniki grzbietu', g: 'n', muscle: true },
  ] },
  { id: 'glutes', label: 'Pośladki', views: ['back'], parts: [
    { id: 'buttock', label: 'pośladek', sided: true }, { id: 'tailbone', label: 'kość ogonowa' }, { id: 'sciatic', label: 'rwa kulszowa', sided: true, g: 'f' },
    { id: 'gluteus', label: 'mięsień pośladkowy', sided: true, muscle: true },
  ] },
  { id: 'armL', label: 'Lewa ręka', views: ['front', 'back'], parts: ARM },
  { id: 'armR', label: 'Prawa ręka', views: ['front', 'back'], parts: ARM },
  { id: 'legL', label: 'Lewa noga', views: ['front', 'back'], parts: LEG },
  { id: 'legR', label: 'Prawa noga', views: ['front', 'back'], parts: LEG },
];
/** Dłoń i stopa w widoku 3D (2026-12-21, stopa 2026-12-23): część `hand` / `fingers` / `foot` / `toes` + dokładne miejsce. */
export const HAND_DETAIL: Record<string, string> = {
  palm: 'wnętrze dłoni', handBack: 'grzbiet dłoni', thumb: 'kciuk', index: 'palec wskazujący', middle: 'palec środkowy', ring: 'palec serdeczny', pinky: 'mały palec',
  instep: 'grzbiet stopy', sole: 'podeszwa', arch: 'łuk stopy', ball: 'przodostopie', bigToe: 'paluch',
  toe2: 'drugi palec stopy', toe3: 'trzeci palec stopy', toe4: 'czwarty palec stopy', toe5: 'mały palec stopy',
};
/** Zęby w numeracji FDI: ćwiartka (1 prawa góra, 2 lewa góra, 3 lewa dół, 4 prawa dół) + ząb od jedynki (1) do ósemki (8). */
export const TOOTH_NAMES: Record<number, string> = { 1: 'jedynka', 2: 'dwójka', 3: 'kieł', 4: 'czwórka', 5: 'piątka', 6: 'szóstka', 7: 'siódemka', 8: 'ósemka' };
export function toothLabel(n: number): string {
  const q = Math.floor(n / 10), t = n % 10;
  return `${q === 1 || q === 4 ? 'prawa' : 'lewa'} ${q <= 2 ? 'górna' : 'dolna'} ${TOOTH_NAMES[t] ?? t}`;
}
export const SINCE_OPTS: { days: number; label: string }[] = [
  { days: 0, label: 'dziś' }, { days: 1, label: 'wczoraj' }, { days: 3, label: 'kilka dni' }, { days: 7, label: 'tydzień' },
  { days: 14, label: '2 tygodnie' }, { days: 30, label: 'miesiąc i dłużej' },
];
export const AREA_BY_ID = Object.fromEntries(BODY_AREAS.map((a) => [a.id, a])) as Record<AreaId, BodyArea>;

export const PAIN_KINDS: { id: string; label: string }[] = [
  { id: 'dull', label: 'tępy' }, { id: 'sharp', label: 'kłujący' }, { id: 'throb', label: 'pulsujący' },
  { id: 'burn', label: 'piekący' }, { id: 'press', label: 'uciskający' }, { id: 'radiate', label: 'promieniujący' },
  { id: 'cramp', label: 'skurcze' }, { id: 'doms', label: 'zakwasy' }, { id: 'numb', label: 'drętwienie' }, { id: 'stiff', label: 'sztywność' },
];
/** Własny rodzaj bólu (2026-12-21, user: „z możliwością dodania/usuwania własnego”) — id niesie etykietę, więc
 *  stary wpis czyta się nawet po usunięciu rodzaju z listy albo na innym urządzeniu. */
export const customKindId = (label: string) => `c:${label}`;
export function kindLabel(id: string): string | undefined {
  return PAIN_KINDS.find((k) => k.id === id)?.label ?? (id.startsWith('c:') ? id.slice(2) : undefined);
}
/** Co czujesz w danym miejscu. Tylko „ból” liczy się jako ból (kafel na czerwono, wzorce, dni z bólem). */
export type Sense = 'pain' | 'itch' | 'numb' | 'stiff' | 'other';
export const SENSES: { id: Sense; label: string; verb: string }[] = [
  { id: 'pain', label: 'ból', verb: 'boli' }, { id: 'itch', label: 'swędzenie', verb: 'swędzi' },
  { id: 'numb', label: 'drętwienie', verb: 'drętwieje' }, { id: 'stiff', label: 'sztywność', verb: 'sztywnieje' },
  { id: 'other', label: 'dyskomfort', verb: 'dokucza' },
];
export const senseOf = (p: { sense?: Sense }): Sense => p.sense ?? 'pain';
export const isRealPain = (p: { sense?: Sense }) => senseOf(p) === 'pain';
export const SENSE_BY_ID = Object.fromEntries(SENSES.map((x) => [x.id, x])) as Record<Sense, (typeof SENSES)[number]>;
/** Rodzaje bólu, które są osobnym odczuciem (SENSES) — w pasku rodzajów ukryte, stare wpisy czytają się dalej. */
export const KINDS_AS_SENSE = new Set(['numb', 'stiff']);
export const SENSE_LEVELS: Record<number, string> = { 1: 'lekko', 2: 'średnio', 3: 'mocno', 4: 'bardzo mocno', 5: 'nie do wytrzymania' };
export const levelLabels = (sense: Sense) => (sense === 'pain' ? PAIN_LEVELS : SENSE_LEVELS);
export const PAIN_LEVELS: Record<number, string> = { 1: 'lekki', 2: 'średni', 3: 'mocny', 4: 'bardzo mocny', 5: 'nie do wytrzymania' };

export const SYMPTOMS: { id: string; label: string }[] = [
  { id: 'tired', label: 'zmęczenie' }, { id: 'cold', label: 'katar' }, { id: 'cough', label: 'kaszel' }, { id: 'fever', label: 'gorączka' },
  { id: 'nausea', label: 'mdłości' }, { id: 'dizzy', label: 'zawroty głowy' }, { id: 'allergy', label: 'alergia' },
  { id: 'appetite', label: 'brak apetytu' }, { id: 'digest', label: 'trawienie' },
  { id: 'weak', label: 'osłabienie' },
];

export const SLEEP_LABELS: Record<number, string> = { 1: 'Fatalnie', 2: 'Słabo', 3: 'Tak sobie', 4: 'Dobrze', 5: 'Świetnie' };
export const FEEL_LABELS: Record<number, string> = { 1: 'Bardzo źle', 2: 'Słabo', 3: 'Tak sobie', 4: 'Dobrze', 5: 'Świetnie' };
