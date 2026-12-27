// Samopoczucie i bóle — czyste funkcje (__tests__/wellbeing.test.ts). Model: types/wellbeing.ts.
import { AREA_BY_ID, HAND_DETAIL, SENSE_BY_ID, isRealPain, senseOf, toothLabel, type Pain, type WellDay } from '@/types/wellbeing';

export const wellDayId = (date: string) => `w_${date}`;

export const shiftDate = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Zgłoszenie bólu (2026-12-21, user: „ból ustaje, chyba że przy następnym wpisie pytać, czy nadal boli”): otwarte, aż
 *  user przy kolejnym wpisie potwierdzi albo zamknie — bez potwierdzenia zamyka je `closeUnconfirmed`. Limit tylko na
 *  zapomniane (nikt nie otwierał formularza przez miesiąc): wtedy nie pytamy już o nie. */
export const PAIN_STALE_DAYS = 30;

export const painDates = (p: Pain) => Object.keys(p.days).sort();
export const painFirst = (p: Pain) => { const d = painDates(p)[0] ?? p.createdAt.slice(0, 10); return p.since && p.since < d ? p.since : d; };
export const painLast = (p: Pain) => { const d = painDates(p); return d[d.length - 1] ?? p.createdAt.slice(0, 10); };
export const painLevelNow = (p: Pain) => p.days[painLast(p)] ?? 1;

/** Otwarte zgłoszenie: nie „przeszło” i ostatni wpis nie starszy niż PAIN_STALE_DAYS. */
export function isPainActive(p: Pain, today: string): boolean {
  if (p.endedAt) return false;
  return painLast(p) >= shiftDate(today, -PAIN_STALE_DAYS);
}

/** Bóle do pytania „nadal boli?” (trwające, jeszcze bez wpisu dziś) i już potwierdzone dziś. */
export function activePains(pains: Pain[], today: string): Pain[] {
  return pains.filter((p) => isPainActive(p, today)).sort((a, b) => painLast(b).localeCompare(painLast(a)) || b.updatedAt.localeCompare(a.updatedAt));
}

/** Ile dni trwa (od pierwszego do ostatniego wpisu, włącznie). */
export function painSpanDays(p: Pain): number {
  const a = new Date(`${painFirst(p)}T12:00:00`).getTime(), b = new Date(`${painLast(p)}T12:00:00`).getTime();
  return Math.round((b - a) / 86400000) + 1;
}

/** „Nadal boli”: wpis na dziś (siła jak ostatnio albo podana); zdejmuje „przeszło”. */
export function extendPain(p: Pain, today: string, level?: number, now = new Date().toISOString()): Pain {
  // Poprawka starszego dnia w historii nie wznawia bólu, który później przeszedł.
  // Zmiana siły dnia, który już jest wpisany (suwak w historii), też nie (2026-12-27).
  const reopened = !p.endedAt || (p.days[today] == null && (today >= p.endedAt || today > painLast(p)));
  return { ...p, days: { ...p.days, [today]: level ?? painLevelNow(p) }, endedAt: reopened ? null : p.endedAt, updatedAt: now };
}

/** „Cofnij” zmiany bólów (2026-12-21, user: „jak niechcący coś zaznaczę, mogę to odznaczyć”): wpisy `ids` wracają do
 *  wersji z `prev` (nowy updatedAt, żeby synchronizacja też je cofnęła); nowe, których w `prev` nie było, znikają. */
export function revertPains(cur: Pain[], prev: Pain[], ids: string[], now = new Date().toISOString()): Pain[] {
  const set = new Set(ids);
  return [...cur.filter((p) => !set.has(p.id)), ...prev.filter((p) => set.has(p.id)).map((p) => ({ ...p, updatedAt: now }))];
}

/** Id wpisów, które zmiana `prev` → `next` dodała, zmieniła albo usunęła. */
export function changedPainIds(prev: Pain[], next: Pain[]): string[] {
  const ids = next.filter((p) => !prev.includes(p)).map((p) => p.id);
  return [...new Set([...ids, ...prev.filter((p) => !next.some((x) => x.id === p.id)).map((p) => p.id)])];
}

/** „Przeszło” dziś. */
export function endPain(p: Pain, today: string, now = new Date().toISOString()): Pain {
  return { ...p, endedAt: today > painLast(p) ? today : painLast(p), updatedAt: now };
}

/** Bóle niepotwierdzone przy wpisie z `today` (otwarte, bez wpisu dziś) — zamknięte z datą ostatniego dnia z bólem. */
export function closeUnconfirmed(pains: Pain[], today: string, now = new Date().toISOString()): Pain[] {
  return pains.map((p) => (isPainActive(p, today) && p.days[today] == null && painLast(p) < today ? { ...p, endedAt: painLast(p), updatedAt: now } : p));
}

/** Siła bólu tego dnia: najmocniejszy z bólów (0 = nic nie bolało, gdy są jakiekolwiek wpisy). */
export function painByDate(pains: Pain[]): Map<string, number> {
  const out = new Map<string, number>();
  // tylko ból — swędzenie, drętwienie itp. nie robią „dnia z bólem”
  for (const p of pains) if (isRealPain(p)) for (const [d, l] of Object.entries(p.days)) out.set(d, Math.max(out.get(d) ?? 0, l));
  return out;
}

/** Dni w trakcie bólu bez wpisu (między pierwszym a ostatnim dniem, i po ostatnim, póki trwa) — nie wiadomo, czy bolało. */
export function painUnsure(pains: Pain[]): Partial<Record<'pain' | BodyFeat, Set<string>>> {
  const out: Partial<Record<'pain' | BodyFeat, Set<string>>> = {};
  for (const p of pains) {
    const keys = [isRealPain(p) ? 'pain' as const : null, bodyFeatOf(p)].filter((k): k is 'pain' | BodyFeat => !!k);
    const last = p.endedAt ? painLast(p) : shiftDate(painLast(p), PAIN_STALE_DAYS);
    for (let d = painFirst(p), i = 0; d <= last && i < 400; d = shiftDate(d, 1), i++) {
      if (p.days[d] == null) for (const k of keys) (out[k] ??= new Set()).add(d);
    }
  }
  return out;
}

/** Miejsca bólu do wzorców (2026-12-22, user: „podłączyć ciało pod schematy zależności na dashboardzie”):
 *  głowa (ból głowy, bez zębów/oczu/uszu…), plecy i kark, nogi, a osobno swędzenie (dowolne miejsce).
 *  Brzuch i zęby (2026-12-23): brzuch = cały obszar, okolice i narządy brzucha, bez mięśni (zakwasy) i bez miednicy. */
export type BodyFeat = 'headache' | 'backPain' | 'legPain' | 'bellyPain' | 'toothache' | 'itch';
const BELLY_MUSCLES = new Set(['abs', 'oblique']);
const HEAD_PARTS = new Set([null, 'forehead', 'temple', 'crown', 'occiput']);
export function bodyFeatOf(p: Pain): BodyFeat | null {
  if (senseOf(p) === 'itch') return 'itch';
  if (!isRealPain(p)) return null;
  if (p.area === 'head' && HEAD_PARTS.has(p.part ?? null)) return 'headache';
  if (p.area === 'upperBack' || p.area === 'lowerBack' || (p.area === 'neck' && p.part === 'nape')) return 'backPain';
  if (p.area === 'legL' || p.area === 'legR') return 'legPain';
  if (p.area === 'belly' && !BELLY_MUSCLES.has(p.part ?? '')) return 'bellyPain';
  if (p.area === 'head' && p.part === 'teeth') return 'toothache';
  return null;
}
/** Siła wg miejsca dzień po dniu (najmocniejszy wpis). */
export function bodyFeatsByDate(pains: Pain[]): Record<BodyFeat, Map<string, number>> {
  const out: Record<BodyFeat, Map<string, number>> = { headache: new Map(), backPain: new Map(), legPain: new Map(), bellyPain: new Map(), toothache: new Map(), itch: new Map() };
  for (const p of pains) {
    const k = bodyFeatOf(p);
    if (k) for (const [d, l] of Object.entries(p.days)) out[k].set(d, Math.max(out[k].get(d) ?? 0, l));
  }
  return out;
}

const sideWord = (side: 'L' | 'P', g?: 'f' | 'n') => (side === 'L' ? { f: 'lewa', n: 'lewe', m: 'lewy' } : { f: 'prawa', n: 'prawe', m: 'prawy' })[g ?? 'm'];

/** „Lewe ucho”, „głowa — cały obszar”, „lewa noga — kolano”, „lewa ręka — kciuk”, „ząb: prawa górna szóstka”. */
export function painLabel(p: Pain): string {
  const area = AREA_BY_ID[p.area];
  if (!area) return 'ból';
  const part = p.part ? area.parts.find((x) => x.id === p.part) : null;
  if (!part) return `${area.label.toLowerCase()} — cały obszar`;
  if (p.part === 'teeth' && p.teeth?.length) return p.teeth.length === 1 ? `ząb: ${toothLabel(p.teeth[0])}` : `zęby: ${[...p.teeth].sort((a, b) => a - b).join(', ')}`;
  const limb = p.area === 'armL' || p.area === 'armR' || p.area === 'legL' || p.area === 'legR';
  if (limb) return `${area.label.toLowerCase()} — ${p.detail && HAND_DETAIL[p.detail] ? HAND_DETAIL[p.detail] : part.label}`;
  if (!p.side) return part.label;
  if (p.side === 'LP') return `${part.label} — obie strony`;
  return `${sideWord(p.side, part.g)} ${part.label}`;
}

type Place = Pick<Pain, 'area' | 'part' | 'side' | 'detail' | 'teeth' | 'sense'>;
const teethKey = (t?: number[]) => (t?.length ? [...t].sort((a, b) => a - b).join(',') : '');
/** To samo miejsce (obszar + część + strona + palec / zęby) = ten sam ból (drugi raz przedłuża zamiast dublować). */
export function samePlace(a: Place, b: Place): boolean {
  return a.area === b.area && (a.part ?? null) === (b.part ?? null) && (a.side ?? null) === (b.side ?? null) && senseOf(a) === senseOf(b)
    && (a.detail ?? null) === (b.detail ?? null) && teethKey(a.teeth) === teethKey(b.teeth);
}

/** Porządek wpisów dnia z chmury / starszej wersji: bez śmieci, wartości w 1..5. */
export function cleanWellDays(xs: WellDay[]): WellDay[] {
  const lvl = (v: unknown) => (typeof v === 'number' && v >= 1 && v <= 5 ? v : undefined);
  return (Array.isArray(xs) ? xs : []).filter((d) => d && typeof d.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.date))
    .map((d) => ({ ...d, id: wellDayId(d.date), sleepQ: lvl(d.sleepQ), feel: lvl(d.feel), symptoms: Array.isArray(d.symptoms) ? d.symptoms : [] }));
}

export function cleanPains(xs: Pain[]): Pain[] {
  return (Array.isArray(xs) ? xs : []).filter((p) => p && typeof p.id === 'string' && AREA_BY_ID[p.area] && p.days && typeof p.days === 'object')
    .map((p) => ({ ...p, sense: p.sense && SENSE_BY_ID[p.sense] && p.sense !== 'pain' ? p.sense : undefined, kinds: Array.isArray(p.kinds) ? p.kinds : [], teeth: Array.isArray(p.teeth) ? p.teeth.filter((n) => Number.isInteger(n) && n >= 11 && n <= 48) : undefined }));
}

/** Rano (do 12:00) kafel pyta o sen i samopoczucie, humor dopiero od 12:00. */
export const MOOD_FROM_HOUR = 12;
export const isMorning = (d = new Date()) => d.getHours() < MOOD_FROM_HOUR;
