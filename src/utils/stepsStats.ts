import type { HealthDaySnapshot } from '@/types/health';

// Kroki — szczegóły (2026-11-29, user: "w Daily kroki — ładniej, lepsze wykresy, żeby było klikalne"). Czyste funkcje
// dla okna kroków (components/health/StepsPanel.tsx) i kafla w Daily; testy: __tests__/stepsStats.test.ts.
// Kroki godzinowe liczy services/healthConnectService.ts (`stepsHourlyOf`) z rekordów Health Connect.

export const DEFAULT_STEPS_GOAL = 8000;
const WD = ['nd', 'pn', 'wt', 'śr', 'cz', 'pt', 'sb'];
const keyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** hourlyState: 'ok' = są godziny, 'none' = źródło zapisuje tylko sumy (nie da się), 'pending' = jeszcze nie czytane. */
export interface StepsDay { key: string; wd: string; dayNum: number; steps: number | null; hourly: number[] | null; hourlyState: 'ok' | 'none' | 'pending' }

/** Ostatnie `n` dni (najstarszy pierwszy, dziś ostatni). */
export function stepsDays(snaps: Record<string, Pick<HealthDaySnapshot, 'steps' | 'stepsHourly' | 'stepsHourlyV'> | undefined>, now: Date, n: number): StepsDay[] {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (n - 1 - i));
    const k = keyOf(d);
    const s = snaps[k];
    // Godziny ze starej wersji (przed STEPS_HOURLY_V) mogły być "rozsmarowane" po dobie — nie pokazujemy ich.
    const fresh = s?.stepsHourlyV === STEPS_HOURLY_V;
    const ok = fresh && s?.stepsHourly?.length === 24;
    return {
      key: k, wd: WD[d.getDay()], dayNum: d.getDate(), steps: s?.steps ?? null,
      hourly: ok ? s!.stepsHourly! : null, hourlyState: ok ? 'ok' : fresh ? 'none' : 'pending',
    };
  });
}

export interface StepsSummary {
  avg: number | null;
  best: StepsDay | null;
  goalDays: number;   // dni z celem
  daysWithData: number;
  streak: number;     // dni z rzędu z celem, do dziś (albo do wczoraj, gdy dziś jeszcze nie)
  total: number;
}

export function stepsSummary(days: StepsDay[], goal: number): StepsSummary {
  const data = days.filter((d) => d.steps != null && d.steps > 0) as (StepsDay & { steps: number })[];
  const total = data.reduce((a, d) => a + d.steps, 0);
  const best = data.length ? data.reduce((a, b) => (b.steps > a.steps ? b : a)) : null;
  const met = (d: StepsDay) => (d.steps ?? 0) >= goal;
  let i = days.length - 1;
  if (i >= 0 && !met(days[i])) i--; // dziś jeszcze trwa
  let streak = 0;
  for (; i >= 0 && met(days[i]); i--) streak++;
  // Dzisiejszy dzień jeszcze trwa — 300 kroków o 8:00 ciągnęło średnią w dół (2026-12-27).
  const full = data.filter((d) => d !== days[days.length - 1]);
  const forAvg = full.length ? full : data;
  return { avg: forAvg.length ? Math.round(forAvg.reduce((a, d) => a + d.steps, 0) / forAvg.length) : null, best, goalDays: days.filter(met).length, daysWithData: data.length, streak, total };
}

/** Długość kroku z wzrostu (≈ 0,415 × wzrost), bez wzrostu 0,75 m. */
export const strideM = (heightCm: number | null | undefined) => (heightCm && heightCm > 100 ? (heightCm * 0.415) / 100 : 0.75);
export const stepsKm = (steps: number, heightCm?: number | null) => (steps * strideM(heightCm)) / 1000;
/** Minuty marszu przy ~100 krokach/min. */
export const stepsMinutes = (steps: number) => Math.round(steps / 100);

/** Najbardziej aktywna godzina (indeks 0–23) albo null. */
export function peakHour(hourly: number[] | null): number | null {
  if (!hourly) return null;
  let best = -1, at = -1;
  hourly.forEach((v, h) => { if (v > best) { best = v; at = h; } });
  return best > 0 ? at : null;
}

const srcOf = (r: any): string => (typeof r?.metadata?.dataOrigin === 'string' ? r.metadata.dataOrigin : 'unknown');

/** Rekord dłuższy niż 2 h to suma (np. „cały dzień”), nie przebieg — nie da się z niego wziąć godzin. */
const FINE_MAX_MS = 2 * 3600_000;
// Wersja odczytu dnia z Health Connect: inna = dzień czytany ponownie (useHealthSync). 2 = godziny tylko z drobnych
// rekordów; 3 (2026-12-02) = też data pomiaru wagi (`weightDate`); 4 (2026-12-17) = sen bez nakładek (utils/sleepMerge.ts);
// 5 (2026-12-27) = nakładające się odcinki jednej appki liczą się raz, też w godzinach.
export const STEPS_HOURLY_V = 5;

/**
 * Kroki na godziny (lokalnie) z rekordów Steps Health Connect. Tylko rekordy krótsze niż 2 h (2026-11-30, user:
 * "w każdej godzinie, nawet w nocy, tyle samo kroków" — źródło zapisywało jeden rekord na cały dzień, a dzielenie go
 * po czasie dawało równe słupki). Z kilku źródeł z drobnymi rekordami — to z największą sumą (zegarek i telefon
 * liczą te same kroki). Brak drobnych rekordów = null (godzin nie ma, zamiast udawać).
 */
export function stepsHourlyOf(recs: { count?: number; startTime?: string; endTime?: string; metadata?: unknown }[]): number[] | null {
  const span = (r: { startTime?: string; endTime?: string }) => {
    const a = new Date(r.startTime ?? '').getTime();
    const b = r.endTime ? new Date(r.endTime).getTime() : a;
    return [a, Math.max(a, b)] as const;
  };
  const fine = recs.filter((r) => {
    if (!r.count || !r.startTime) return false;
    const [a, b] = span(r);
    return Number.isFinite(a) && b - a <= FINE_MAX_MS;
  });
  if (!fine.length) return null;
  const bySrc = new Map<string, typeof recs>();
  for (const r of fine) { const k = srcOf(r); bySrc.set(k, [...(bySrc.get(k) ?? []), r]); }
  // Nakładki przycięte tak samo jak w sumie dnia (healthConnectService stepsBySourceMax).
  const clip = (list: typeof recs) => {
    const xs = list.map((r) => { const [a, b] = span(r); return { a, b, n: r.count ?? 0 }; }).sort((x, y) => x.a - y.a || y.b - x.b);
    const out: { a: number; b: number; n: number }[] = [];
    let end = -Infinity;
    for (const x of xs) {
      if (x.b <= x.a) { if (x.a >= end) { out.push(x); end = x.a + 1; } continue; }
      const a = Math.max(x.a, end);
      if (x.b > a) out.push({ a, b: x.b, n: (x.n * (x.b - a)) / (x.b - x.a) });
      end = Math.max(end, x.b);
    }
    return out;
  };
  let pick: { a: number; b: number; n: number }[] = [], max = -1;
  for (const list of bySrc.values()) { const c = clip(list); const sum = c.reduce((s, r) => s + r.n, 0); if (sum > max) { max = sum; pick = c; } }
  const out = new Array(24).fill(0);
  for (const { a, b, n } of pick) {
    if (b - a < 1000) { out[new Date(a).getHours()] += n; continue; }
    let t = a;
    while (t < b) {
      const d = new Date(t);
      const hourEnd = new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1).getTime();
      const seg = Math.min(b, hourEnd) - t;
      out[d.getHours()] += (n * seg) / (b - a);
      t = Math.min(b, hourEnd);
    }
  }
  return out.map((v) => Math.round(v));
}
