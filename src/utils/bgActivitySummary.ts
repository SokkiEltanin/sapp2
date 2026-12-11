import type { BgEntry } from '@/services/bgActivity';

// Podsumowanie rejestru pracy appki na jeden dzień (BgActivitySheet).
export interface BgDaySummary {
  screenMs: number; screenSessions: number;
  bgAliveTicks: number;           // tyknięcia JS w tle (co ~5 min) — ile czasu proces żył z działającym JS
  taskRuns: number; taskMs: number;
  steps: { label: string; n: number; ms: number }[];
  cloudMs: number; cloudN: number;
  notifN: number; startsBg: number; startsFg: number;
  batteryFrom: number | null; batteryTo: number | null;
}

export function dayBounds(dayOffset: number, now: Date = new Date()): [number, number] {
  const a = new Date(now); a.setHours(0, 0, 0, 0); a.setDate(a.getDate() - dayOffset);
  const b = new Date(a); b.setDate(b.getDate() + 1);
  return [a.getTime(), b.getTime()];
}

export function summarizeBgDay(log: BgEntry[], from: number, to: number): BgDaySummary {
  const day = log.filter((e) => e.t >= from && e.t < to);
  const steps = new Map<string, { n: number; ms: number }>();
  const s: BgDaySummary = { screenMs: 0, screenSessions: 0, bgAliveTicks: 0, taskRuns: 0, taskMs: 0, steps: [], cloudMs: 0, cloudN: 0, notifN: 0, startsBg: 0, startsFg: 0, batteryFrom: null, batteryTo: null };
  for (const e of day) {
    if (e.k === 'ekran') { s.screenMs += e.ms ?? 0; s.screenSessions++; }
    else if (e.k === 'tlo') s.bgAliveTicks++;
    else if (e.k === 'zadanie') { s.taskRuns++; s.taskMs += e.ms ?? 0; }
    else if (e.k === 'krok') { const x = steps.get(e.l) ?? { n: 0, ms: 0 }; x.n++; x.ms += e.ms ?? 0; steps.set(e.l, x); }
    else if (e.k === 'chmura') { s.cloudN++; s.cloudMs += e.ms ?? 0; }
    else if (e.k === 'powiadomienie') s.notifN++;
    else if (e.k === 'start') { if (e.l === 'w tle') s.startsBg++; else s.startsFg++; }
    if (e.b != null) { if (s.batteryFrom == null) s.batteryFrom = e.b; s.batteryTo = e.b; }
  }
  s.steps = [...steps].map(([label, v]) => ({ label, ...v })).sort((a, b) => b.ms - a.ms);
  return s;
}
