import { sleepNights, sleepRangeStats, SLEEP_AXIS_LEN } from '../src/utils/sleepStats';
import type { HealthDaySnapshot } from '../src/types/health';

const NOW = new Date(2026, 11, 2, 12, 0);
const snap = (date: string, min: number, from: string, to: string, ph?: [number, number, number, number]): HealthDaySnapshot => ({
  date, steps: null, sleepMinutes: min, sleepFrom: from, sleepTo: to,
  sleepDeepMin: ph?.[0] ?? null, sleepLightMin: ph?.[1] ?? null, sleepRemMin: ph?.[2] ?? null, sleepAwakeMin: ph?.[3] ?? null,
  weightKg: null, restingHeartRate: null, hydrationMl: null,
});

describe('okno snu — noce i zakres', () => {
  const snaps = {
    '2026-12-02': snap('2026-12-02', 467, '22:25', '06:12', [100, 246, 115, 6]),
    '2026-12-01': snap('2026-12-01', 420, '23:40', '06:40'),
    '2026-11-30': snap('2026-11-30', 510, '00:30', '09:00'),
  };
  it('noce najstarsza pierwsza, fazy, pozycje na osi 18:00→14:00', () => {
    const n = sleepNights(snaps, NOW, 7);
    expect(n.map((x) => x.key)[6]).toBe('2026-12-02');
    expect(n[6].hasPhases).toBe(true);
    expect(n[6].bedPos).toBe(4 * 60 + 25);          // 22:25 = 4 h 25 min po 18:00
    expect(n[6].wakePos).toBe(12 * 60 + 12);        // 06:12 = 12 h 12 min po 18:00
    expect(n[4].bedPos).toBe(6 * 60 + 30);          // 00:30 po północy
    expect(n[0].minutes).toBeNull();
    expect(n[0].bedPos).toBeNull();
    expect(n.every((x) => (x.wakePos ?? 0) <= SLEEP_AXIS_LEN)).toBe(true);
  });
  it('średnia, pory przez północ, noce z celem, dług, regularność', () => {
    const r = sleepRangeStats(sleepNights(snaps, NOW, 7), 480);
    expect(r.count).toBe(3);
    expect(r.avg).toBe(Math.round((467 + 420 + 510) / 3));
    expect(r.avgBed).toBe('23:32');                 // 22:25, 23:40, 00:30 → ok. 23:32
    expect(r.goalNights).toBe(1);
    expect(r.debt).toBe(13 + 60);
    expect(r.best?.key).toBe('2026-11-30');
    expect(r.worst?.key).toBe('2026-12-01');
    expect(r.bedSpread).toBeGreaterThan(30);
  });
  it('brak danych', () => {
    const r = sleepRangeStats(sleepNights({}, NOW, 7), 480);
    expect(r.avg).toBeNull();
    expect(r.avgBed).toBeNull();
    expect(r.bedSpread).toBeNull();
  });
});
