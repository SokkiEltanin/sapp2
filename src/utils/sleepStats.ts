import type { HealthDaySnapshot, SleepStageKind } from '@/types/health';

// Szczegóły snu (2026-11-13, user: "kafelek snu w daily... fazy... po kliknięciu
// wszystkie szczegóły snu, które możemy zebrać"). Czyste wyliczenia z
// HealthDaySnapshot (Health Connect) — UI w Daily + components/health/SleepSheet.
export const SLEEP_GOAL_MIN = 8 * 60;

export const PHASE_META: Record<SleepStageKind, { label: string; norm: [number, number] }> = {
  deep: { label: 'Głęboki', norm: [13, 23] },
  rem: { label: 'REM', norm: [20, 25] },
  light: { label: 'Płytki', norm: [45, 60] },
  awake: { label: 'Wybudzenia', norm: [0, 10] },
};
export const PHASE_ORDER: SleepStageKind[] = ['deep', 'light', 'rem', 'awake'];

// Wybór źródła nocy z Health Connect (2026-11-15, user: "czemu czasami mi snu nie
// pokazuje tak fajnie z danymi"). Wcześniej wygrywało najdłuższe źródło — gdy
// telefon (tryb snu / Digital Wellbeing) zapisał dłuższą sesję BEZ faz, wypierała
// noc z zegarka z fazami. Teraz źródło z fazami wygrywa, o ile pokrywa ≥ 60 %
// najdłuższej sesji (krótka drzemka z fazami nie zastąpi całej nocy).
export interface SleepSourceAgg { min: number; deep: number; rem: number; light: number; awake: number }
export function pickSleepSource<T extends SleepSourceAgg>(sources: T[]): T | null {
  const valid = sources.filter((s) => s.min > 0);
  if (!valid.length) return null;
  const longest = valid.reduce((a, b) => (b.min > a.min ? b : a));
  const staged = valid.filter((s) => s.deep + s.rem + s.light + s.awake > 0 && s.min >= longest.min * 0.6);
  if (!staged.length) return longest;
  return staged.reduce((a, b) => (b.min > a.min ? b : a));
}

export interface PhaseStat { kind: SleepStageKind; min: number; pct: number; status: 'low' | 'ok' | 'high' }
export interface SleepSummary {
  total: number;       // od zaśnięcia do pobudki (min)
  asleep: number;      // bez wybudzeń
  efficiency: number | null; // % snu w czasie w łóżku
  phases: PhaseStat[];
  hasPhases: boolean;
}

export function sleepSummary(s: HealthDaySnapshot): SleepSummary | null {
  if (s.sleepMinutes == null) return null;
  const mins: Record<SleepStageKind, number> = {
    deep: s.sleepDeepMin ?? 0, light: s.sleepLightMin ?? 0, rem: s.sleepRemMin ?? 0, awake: s.sleepAwakeMin ?? 0,
  };
  const staged = PHASE_ORDER.reduce((a, k) => a + mins[k], 0);
  const hasPhases = staged > 0;
  const base = hasPhases ? staged : s.sleepMinutes;
  const phases = PHASE_ORDER.map((kind) => {
    const pct = base > 0 ? Math.round((mins[kind] / base) * 100) : 0;
    const [lo, hi] = PHASE_META[kind].norm;
    return { kind, min: mins[kind], pct, status: (pct < lo ? 'low' : pct > hi ? 'high' : 'ok') as PhaseStat['status'] };
  });
  const asleep = s.sleepMinutes - mins.awake;
  return {
    total: s.sleepMinutes,
    asleep,
    efficiency: hasPhases && s.sleepMinutes > 0 ? Math.round((asleep / s.sleepMinutes) * 100) : null,
    phases,
    hasPhases,
  };
}

const keyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const fmtClock = (m: number) => { const x = ((Math.round(m) % 1440) + 1440) % 1440; return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };

/** Sama drzemka w dzień (zegarek w nocy na ładowarce) — pokazujemy, ale to nie noc: bez średnich i długu (2026-12-27). */
const napOnly = (x: { minutes: number | null; from: string | null }) => x.minutes != null && x.minutes < 180 && !!x.from && toMin(x.from) >= 540 && toMin(x.from) < 1200;

export interface SleepNight { date: string; minutes: number | null; from: string | null; to: string | null }
export interface SleepWeek {
  nights: SleepNight[];          // 7 dni, najstarszy pierwszy, dziś ostatni
  avgMinutes: number | null;
  avgBedtime: string | null;     // "23:40"
  avgWake: string | null;
  debtMin: number;               // suma braków do 8 h z nocy z danymi
  count: number;
}

export function sleepWeek(history: Record<string, HealthDaySnapshot>, now: Date = new Date()): SleepWeek {
  const nights: SleepNight[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const s = history[keyOf(d)];
    nights.push({ date: keyOf(d), minutes: s?.sleepMinutes ?? null, from: s?.sleepFrom ?? null, to: s?.sleepTo ?? null });
  }
  const withData = nights.filter((n) => n.minutes != null && !napOnly(n)) as (SleepNight & { minutes: number })[];
  const avgMinutes = withData.length ? Math.round(withData.reduce((a, n) => a + n.minutes, 0) / withData.length) : null;
  // Godzina zaśnięcia: przesunięcie o 12 h, żeby 23:30 i 00:30 uśredniły się do 00:00, nie 12:00.
  const beds = withData.filter((n) => n.from).map((n) => (toMin(n.from!) + 720) % 1440);
  const wakes = withData.filter((n) => n.to).map((n) => toMin(n.to!));
  const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  return {
    nights,
    avgMinutes,
    avgBedtime: beds.length ? fmtClock(avg(beds) - 720) : null,
    avgWake: wakes.length ? fmtClock(avg(wakes)) : null,
    debtMin: withData.reduce((a, n) => a + Math.max(0, SLEEP_GOAL_MIN - n.minutes), 0),
    count: withData.length,
  };
}

export const fmtDur = (m: number) => `${Math.floor(m / 60)}h ${String(Math.round(m % 60)).padStart(2, '0')}m`;

// "+35 min vs średnia" / "−1h 10m vs średnia" (średnia z innych nocy tygodnia).
export function vsAverage(today: number, week: SleepWeek): string | null {
  const others = week.nights.slice(0, -1).filter((n) => n.minutes != null && !napOnly(n)).map((n) => n.minutes!);
  if (others.length < 2) return null;
  const avg = others.reduce((a, b) => a + b, 0) / others.length;
  const d = Math.round(today - avg);
  if (Math.abs(d) < 10) return 'jak zwykle';
  const abs = Math.abs(d);
  const txt = abs >= 60 ? `${Math.floor(abs / 60)}h ${String(abs % 60).padStart(2, '0')}m` : `${abs} min`;
  return `${d > 0 ? '+' : '−'}${txt} vs tydzień`;
}

// Kolory faz (Daily + SleepSheet) — jak w aplikacjach snu: głęboki ciemny
// indygo → płytki niebieski → REM jasny cyjan, wybudzenia pomarańczowe.
export const PHASE_COLOR: Record<SleepStageKind, string> = {
  deep: '#5B5BD6', light: '#4C8DF6', rem: '#38BDF8', awake: '#F59E0B',
};

// ── Okno snu 7 / 30 nocy (2026-12-02, user: "rozbudować jak najbardziej okno snu") ─────────────────────────────
// Noce z fazami do wykresu (stukanie/przeciąganie), pory zaśnięcia i pobudki na wspólnej osi (18:00 → 14:00),
// podsumowanie zakresu: średnio, pory, regularność zasypiania, noce z celem, dług snu. Cel: profileStore.sleepGoalMin.
const WD_PL = ['nd', 'pn', 'wt', 'śr', 'cz', 'pt', 'sb'];
export const SLEEP_AXIS_START = 18 * 60; // oś pór snu od 18:00…
export const SLEEP_AXIS_LEN = 20 * 60;   // …do 14:00 następnego dnia

export interface SleepNightX {
  key: string; wd: string; dayNum: number;
  minutes: number | null; from: string | null; to: string | null;
  deep: number; light: number; rem: number; awake: number; hasPhases: boolean;
  /** pozycje na osi pór snu (minuty od 18:00), null gdy brak godzin */
  bedPos: number | null; wakePos: number | null;
}

const axisPos = (hhmm: string) => (toMin(hhmm) - SLEEP_AXIS_START + 1440) % 1440;

/** Ostatnie `n` nocy (najstarsza pierwsza, dzisiejsza ostatnia). Noc = snapshot dnia pobudki. */
export function sleepNights(snaps: Record<string, HealthDaySnapshot | undefined>, now: Date, n: number): SleepNightX[] {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (n - 1 - i));
    const k = keyOf(d);
    const s = snaps[k];
    const deep = s?.sleepDeepMin ?? 0, light = s?.sleepLightMin ?? 0, rem = s?.sleepRemMin ?? 0, awake = s?.sleepAwakeMin ?? 0;
    const bedPos = s?.sleepFrom ? axisPos(s.sleepFrom) : null;
    let wakePos = s?.sleepTo ? axisPos(s.sleepTo) : null;
    if (bedPos != null && wakePos != null && wakePos < bedPos) wakePos += 1440;
    return {
      key: k, wd: WD_PL[d.getDay()], dayNum: d.getDate(),
      minutes: s?.sleepMinutes ?? null, from: s?.sleepFrom ?? null, to: s?.sleepTo ?? null,
      deep, light, rem, awake, hasPhases: deep + light + rem > 0,
      bedPos: bedPos != null ? Math.min(SLEEP_AXIS_LEN, bedPos) : null,
      wakePos: wakePos != null ? Math.min(SLEEP_AXIS_LEN, wakePos) : null,
    };
  });
}

export interface SleepRangeStats {
  count: number;
  avg: number | null;
  avgBed: string | null;
  avgWake: string | null;
  /** średnie odchylenie pory zaśnięcia od średniej (min) — im mniej, tym regularniej */
  bedSpread: number | null;
  goalNights: number;
  debt: number;
  best: SleepNightX | null;
  worst: SleepNightX | null;
}

export function sleepRangeStats(nights: SleepNightX[], goalMin: number): SleepRangeStats {
  const data = nights.filter((x) => x.minutes != null && x.minutes > 0 && !napOnly(x)) as (SleepNightX & { minutes: number })[];
  const avg = data.length ? Math.round(data.reduce((a, x) => a + x.minutes, 0) / data.length) : null;
  const beds = data.filter((x) => x.from).map((x) => (toMin(x.from!) + 720) % 1440);
  const wakes = data.filter((x) => x.to).map((x) => toMin(x.to!));
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  const bedMean = beds.length ? mean(beds) : null;
  return {
    count: data.length,
    avg,
    avgBed: bedMean != null ? fmtClock(bedMean - 720) : null,
    avgWake: wakes.length ? fmtClock(mean(wakes)) : null,
    bedSpread: bedMean != null && beds.length >= 2 ? Math.round(mean(beds.map((b) => Math.abs(b - bedMean)))) : null,
    goalNights: data.filter((x) => x.minutes >= goalMin).length,
    debt: data.reduce((a, x) => a + Math.max(0, goalMin - x.minutes), 0),
    best: data.length ? data.reduce((a, b) => (b.minutes > a.minutes ? b : a)) : null,
    worst: data.length ? data.reduce((a, b) => (b.minutes < a.minutes ? b : a)) : null,
  };
}
