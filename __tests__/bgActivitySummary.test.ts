import { summarizeBgDay, dayBounds } from '@/utils/bgActivitySummary';

describe('summarizeBgDay — rejestr pracy w tle', () => {
  const now = new Date(2026, 11, 11, 20);
  const [from, to] = dayBounds(0, now);
  const at = (h: number) => new Date(2026, 11, 11, h).getTime();
  test('sumuje ekran, tło, zadanie, kroki, chmurę i baterię; pomija inne dni', () => {
    const s = summarizeBgDay([
      { t: at(8), k: 'ekran', l: 'na ekranie', ms: 120000, b: 90 },
      { t: at(9), k: 'tlo', l: 'JS żyje w tle', b: 88 },
      { t: at(10), k: 'krok', l: 'chmura', ms: 12000 },
      { t: at(10), k: 'krok', l: 'chmura', ms: 13000 },
      { t: at(10), k: 'zadanie', l: 'odświeżanie w tle', ms: 30000, b: 85 },
      { t: at(11), k: 'chmura', l: 'nasłuch', ms: 60000 },
      { t: at(12), k: 'start', l: 'w tle' },
      { t: at(12) - 86400000, k: 'ekran', l: 'wczoraj', ms: 999999 },
    ], from, to);
    expect(s.screenMs).toBe(120000);
    expect(s.bgAliveTicks).toBe(1);
    expect(s.taskRuns).toBe(1);
    expect(s.steps).toEqual([{ label: 'chmura', n: 2, ms: 25000 }]);
    expect(s.cloudMs).toBe(60000);
    expect(s.startsBg).toBe(1);
    expect([s.batteryFrom, s.batteryTo]).toEqual([90, 85]);
  });
});
