import { stepsDays, stepsSummary, stepsHourlyOf, peakHour, stepsKm, strideM } from '../src/utils/stepsStats';

const NOW = new Date(2026, 10, 29, 15, 0);
const iso = (h: number, m = 0, d = 29) => new Date(2026, 10, d, h, m).toISOString();

describe('kroki — dni i podsumowanie', () => {
  const snaps = {
    '2026-11-29': { steps: 3000, stepsHourly: new Array(24).fill(0) },
    '2026-11-28': { steps: 9000 },
    '2026-11-27': { steps: 8500 },
    '2026-11-26': { steps: 4000 },
    '2026-11-24': { steps: 12000 },
  };
  it('7 dni, najstarszy pierwszy, braki = null, godziny tylko pełne 24', () => {
    const d = stepsDays(snaps, NOW, 7);
    expect(d.map((x) => x.key)).toEqual(['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29']);
    expect(d[0].steps).toBeNull();
    expect(d[6].hourly).toHaveLength(24);
    expect(d[5].hourly).toBeNull();
    expect(d[6].wd).toBe('nd');
  });
  it('średnia z dni z danymi, najlepszy, cel, seria (dziś jeszcze trwa)', () => {
    const s = stepsSummary(stepsDays(snaps, NOW, 7), 8000);
    expect(s.avg).toBe(Math.round((3000 + 9000 + 8500 + 4000 + 12000) / 5));
    expect(s.best?.key).toBe('2026-11-24');
    expect(s.goalDays).toBe(3);
    expect(s.streak).toBe(2);
  });
  it('dziś z celem liczy się do serii', () => {
    const s = stepsSummary(stepsDays({ ...snaps, '2026-11-29': { steps: 8000 } }, NOW, 7), 8000);
    expect(s.streak).toBe(3);
  });
  it('brak danych', () => {
    const s = stepsSummary(stepsDays({}, NOW, 7), 8000);
    expect(s.avg).toBeNull();
    expect(s.best).toBeNull();
    expect(s.streak).toBe(0);
  });
});

describe('kroki na godziny z Health Connect', () => {
  it('jedno źródło (największe), rekord dzielony między godziny', () => {
    const watch = { dataOrigin: 'com.samsung.health' };
    const phone = { dataOrigin: 'com.google.android.apps.fitness' };
    const h = stepsHourlyOf([
      { count: 600, startTime: iso(8, 30), endTime: iso(9, 30), metadata: watch },
      { count: 1000, startTime: iso(17, 0), endTime: iso(17, 10), metadata: watch },
      { count: 500, startTime: iso(12, 0), endTime: iso(12, 5), metadata: phone },
    ])!;
    expect(h).toHaveLength(24);
    expect(h[8]).toBe(300);
    expect(h[9]).toBe(300);
    expect(h[17]).toBe(1000);
    expect(h[12]).toBe(0);
    expect(peakHour(h)).toBe(17);
  });
  it('pusto = null, zera = brak szczytu', () => {
    expect(stepsHourlyOf([])).toBeNull();
    expect(peakHour(new Array(24).fill(0))).toBeNull();
  });
});

describe('dystans', () => {
  it('krok z wzrostu, bez wzrostu 0,75 m', () => {
    expect(strideM(180)).toBeCloseTo(0.747, 3);
    expect(strideM(null)).toBe(0.75);
    expect(stepsKm(10000, null)).toBeCloseTo(7.5, 5);
  });
});
