import { isRealPain, type Pain } from '@/types/wellbeing';
import { painIn, sheetKeys, sheetOf, isTorsoView, type Level } from './body3d';
import { painLabel } from './wellbeing';

// Historia ciała (2026-12-26): mapa z okresu („gdzie boli najczęściej”) i skoki po dniach z zapisem.
// Czyste funkcje (__tests__/bodyHistory.test.ts), widok: components/wellbeing/WellbeingHistorySheet.tsx.

export interface PlaceStat { label: string; pain: Pain; days: number; last: string; avg: number; soft: boolean }

/** Miejsca z okresu od `from` (null = od początku): ile dni, kiedy ostatnio, średnia siła. Najczęstsze pierwsze. */
export function placeStats(pains: Pain[], from: string | null): PlaceStat[] {
  const m = new Map<string, { pain: Pain; days: Map<string, number>; soft: boolean }>();
  for (const p of pains) {
    const soft = !isRealPain(p);
    const key = `${soft ? p.sense : ''}|${painLabel(p)}`;
    for (const [d, l] of Object.entries(p.days)) {
      if (from && d < from) continue;
      const g = m.get(key) ?? { pain: p, days: new Map<string, number>(), soft };
      g.days.set(d, Math.max(g.days.get(d) ?? 0, l)); // dwa epizody tego samego dnia = jeden dzień
      m.set(key, g);
    }
  }
  return [...m.values()].map(({ pain, days, soft }) => ({
    label: painLabel(pain), pain, soft, days: days.size, last: [...days.keys()].sort().pop()!, avg: [...days.values()].reduce((a, b) => a + b, 0) / days.size,
  })).sort((a, b) => b.days - a.days || b.last.localeCompare(a.last));
}

/** Natężenie na mapie okresu: najczęstsze miejsce = 5, reszta proporcjonalnie (min. 1). */
export function heat(stats: PlaceStat[]): { p: Pain; level: number }[] {
  const max = Math.max(1, ...stats.map((s) => s.days));
  return stats.map((s) => ({ p: s.pain, level: Math.max(1, Math.ceil((s.days / max) * 5)) }));
}

/** Czy ból należy do oglądanego przybliżenia (całe ciało = wszystko). */
export function inLevel(level: Level, sex: 'f' | 'm', p: Pain): boolean {
  if (level.view === 'body' || level.view === 'muscles' || (level.view === 'organs' && !level.from)) return true;
  if (isTorsoView(level.view) && level.from && p.area === level.from) return true; // też miejsca, których nie ma na ludziku
  return sheetKeys(level.view, sex).some((k) => (sheetOf(k)?.parts ?? []).some((id) => painIn(level, id, p)));
}

/** Najbliższy dzień z zapisem przed / po `cur` (null = nie ma). */
export function nearEntry(dates: Iterable<string>, cur: string, dir: -1 | 1): string | null {
  let best: string | null = null;
  for (const d of dates) {
    if (dir < 0 ? d >= cur : d <= cur) continue;
    if (best == null || (dir < 0 ? d > best : d < best)) best = d;
  }
  return best;
}
