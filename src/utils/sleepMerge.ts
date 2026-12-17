import type { SleepStageSpan } from '@/types/health';

// Sen bez dublowania (2026-12-17, user: Xiaomi 13 Pro / Mi Fitness pokazuje 11 h 46 min przy 22:17–06:27, jedną noc
// 19 h): niektóre źródła zapisują w Health Connect tę samą noc kilka razy (nakładające się sesje i fazy). Czas snu i
// faz = SUMA PRZEDZIAŁÓW BEZ NAKŁADEK, nie suma rekordów. Bez nakładek (np. Galaxy Watch) wynik jak dawniej.

/** Minuty pokryte przez przedziały [start, end) w ms (nakładki liczone raz). */
export function unionMinutes(iv: [number, number][]): number {
  const s = iv.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  let tot = 0, cs = -Infinity, ce = -Infinity;
  for (const [a, b] of s) {
    if (a > ce) { if (ce > cs) tot += ce - cs; cs = a; ce = b; } else ce = Math.max(ce, b);
  }
  if (ce > cs) tot += ce - cs;
  return Math.round(tot / 60000);
}

/** Fazy: nakładające się odcinki tej samej fazy scalone w jeden. Posortowane po starcie. */
export function mergeStageSpans(spans: SleepStageSpan[]): SleepStageSpan[] {
  const out: SleepStageSpan[] = [];
  const byStage = new Map<SleepStageSpan['stage'], SleepStageSpan[]>();
  for (const sp of spans) { if (sp.end > sp.start) byStage.set(sp.stage, [...(byStage.get(sp.stage) ?? []), sp]); }
  for (const [stage, list] of byStage) {
    list.sort((a, b) => a.start - b.start);
    let cur: SleepStageSpan | null = null;
    for (const sp of list) {
      if (cur && sp.start <= cur.end) cur.end = Math.max(cur.end, sp.end);
      else { if (cur) out.push(cur); cur = { stage, start: sp.start, end: sp.end }; }
    }
    if (cur) out.push(cur);
  }
  return out.sort((a, b) => a.start - b.start);
}

/** Minuty danej fazy ze scalonych odcinków. */
export const stageMinutes = (spans: SleepStageSpan[], stage: SleepStageSpan['stage']) =>
  Math.round(spans.filter((s) => s.stage === stage).reduce((t, s) => t + (s.end - s.start), 0) / 60000);
