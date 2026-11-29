import type { HealthDaySnapshot } from '@/types/health';

// Kroki — szczegóły (2026-11-29, user: "w Daily kroki — ładniej, lepsze wykresy, żeby było klikalne"). Czyste funkcje
// dla okna kroków (components/health/StepsPanel.tsx) i kafla w Daily; testy: __tests__/stepsStats.test.ts.
// Kroki godzinowe liczy services/healthConnectService.ts (`stepsHourlyOf`) z rekordów Health Connect.

export const DEFAULT_STEPS_GOAL = 8000;
const WD = ['nd', 'pn', 'wt', 'śr', 'cz', 'pt', 'sb'];
const keyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export interface StepsDay { key: string; wd: string; dayNum: number; steps: number | null; hourly: number[] | null }

/** Ostatnie `n` dni (najstarszy pierwszy, dziś ostatni). */
export function stepsDays(snaps: Record<string, Pick<HealthDaySnapshot, 'steps' | 'stepsHourly'> | undefined>, now: Date, n: number): StepsDay[] {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (n - 1 - i));
    const k = keyOf(d);
    const s = snaps[k];
    return { key: k, wd: WD[d.getDay()], dayNum: d.getDate(), steps: s?.steps ?? null, hourly: s?.stepsHourly?.length === 24 ? s.stepsHourly : null };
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
  return { avg: data.length ? Math.round(total / data.length) : null, best, goalDays: days.filter(met).length, daysWithData: data.length, streak, total };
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

/**
 * Kroki na godziny (lokalnie) z rekordów Steps Health Connect — tylko ze źródła z największą sumą (zegarek i telefon
 * liczą te same kroki osobno, jak w `stepsBySourceMax`). Rekord przez kilka godzin dzielony proporcjonalnie do czasu.
 */
export function stepsHourlyOf(recs: { count?: number; startTime?: string; endTime?: string; metadata?: unknown }[]): number[] | null {
  if (!recs.length) return null;
  const bySrc = new Map<string, typeof recs>();
  for (const r of recs) { const k = srcOf(r); bySrc.set(k, [...(bySrc.get(k) ?? []), r]); }
  let pick: typeof recs = [], max = -1;
  for (const list of bySrc.values()) { const sum = list.reduce((a, r) => a + (r.count ?? 0), 0); if (sum > max) { max = sum; pick = list; } }
  const out = new Array(24).fill(0);
  for (const r of pick) {
    const n = r.count ?? 0;
    if (!n || !r.startTime) continue;
    const a = new Date(r.startTime).getTime();
    const b = Math.max(a, r.endTime ? new Date(r.endTime).getTime() : a);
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
