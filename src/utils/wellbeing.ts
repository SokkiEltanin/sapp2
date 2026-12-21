// Samopoczucie i bóle — czyste funkcje (__tests__/wellbeing.test.ts). Model: types/wellbeing.ts.
import { AREA_BY_ID, type Pain, type WellDay } from '@/types/wellbeing';

export const wellDayId = (date: string) => `w_${date}`;

const shift = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Ból bez wpisu „nadal boli” przez tyle dni = uznany za miniony (nie wisi w nieskończoność). */
export const PAIN_STALE_DAYS = 3;

export const painDates = (p: Pain) => Object.keys(p.days).sort();
export const painFirst = (p: Pain) => painDates(p)[0] ?? p.createdAt.slice(0, 10);
export const painLast = (p: Pain) => { const d = painDates(p); return d[d.length - 1] ?? p.createdAt.slice(0, 10); };
export const painLevelNow = (p: Pain) => p.days[painLast(p)] ?? 1;

/** Trwający ból: nie „przeszło” i ostatni dzień nie starszy niż PAIN_STALE_DAYS. */
export function isPainActive(p: Pain, today: string): boolean {
  if (p.endedAt) return false;
  return painLast(p) >= shift(today, -PAIN_STALE_DAYS);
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
  return { ...p, days: { ...p.days, [today]: level ?? painLevelNow(p) }, endedAt: null, updatedAt: now };
}

/** „Przeszło” dziś. */
export function endPain(p: Pain, today: string, now = new Date().toISOString()): Pain {
  return { ...p, endedAt: today, updatedAt: now };
}

/** Siła bólu tego dnia: najmocniejszy z bólów (0 = nic nie bolało, gdy są jakiekolwiek wpisy). */
export function painByDate(pains: Pain[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const p of pains) for (const [d, l] of Object.entries(p.days)) out.set(d, Math.max(out.get(d) ?? 0, l));
  return out;
}

/** „Lewe ucho”, „głowa — cały obszar”, „lewa noga — kolano”. */
export function painLabel(p: Pain): string {
  const area = AREA_BY_ID[p.area];
  if (!area) return 'ból';
  const part = p.part ? area.parts.find((x) => x.id === p.part) : null;
  if (!part) return `${area.label.toLowerCase()} — cały obszar`;
  const limb = p.area === 'armL' || p.area === 'armR' || p.area === 'legL' || p.area === 'legR';
  if (limb) return `${area.label.toLowerCase()} — ${part.label}`;
  if (!p.side) return part.label;
  if (p.side === 'LP') return `${part.label} — obie strony`;
  const w = p.side === 'L' ? { f: 'lewa', n: 'lewe', m: 'lewy' } : { f: 'prawa', n: 'prawe', m: 'prawy' };
  return `${w[part.g ?? 'm']} ${part.label}`;
}

/** Ten sam obszar + część + strona = ten sam ból (dodanie drugi raz przedłuża zamiast dublować). */
export function samePlace(a: Pick<Pain, 'area' | 'part' | 'side'>, b: Pick<Pain, 'area' | 'part' | 'side'>): boolean {
  return a.area === b.area && (a.part ?? null) === (b.part ?? null) && (a.side ?? null) === (b.side ?? null);
}

/** Porządek wpisów dnia z chmury / starszej wersji: bez śmieci, wartości w 1..5. */
export function cleanWellDays(xs: WellDay[]): WellDay[] {
  const lvl = (v: unknown) => (typeof v === 'number' && v >= 1 && v <= 5 ? v : undefined);
  return (Array.isArray(xs) ? xs : []).filter((d) => d && typeof d.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.date))
    .map((d) => ({ ...d, id: wellDayId(d.date), sleepQ: lvl(d.sleepQ), feel: lvl(d.feel), symptoms: Array.isArray(d.symptoms) ? d.symptoms : [] }));
}

export function cleanPains(xs: Pain[]): Pain[] {
  return (Array.isArray(xs) ? xs : []).filter((p) => p && typeof p.id === 'string' && AREA_BY_ID[p.area] && p.days && typeof p.days === 'object')
    .map((p) => ({ ...p, kinds: Array.isArray(p.kinds) ? p.kinds : [] }));
}

/** Rano (do 12:00) kafel pyta o sen i samopoczucie, humor dopiero od 12:00. */
export const MOOD_FROM_HOUR = 12;
export const isMorning = (d = new Date()) => d.getHours() < MOOD_FROM_HOUR;
