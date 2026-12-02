import { weightSeries, weightRange, healthyRange, bmiScalePos, restingKcal } from '../src/utils/weightStats';

const NOW = new Date(2026, 11, 2, 12);
const mw = (date: string, kg: number, at: string) => ({ date, kg, at });

describe('waga — pomiary', () => {
  it('jeden punkt na dzień, ręczny wygrywa z zegarkiem, z kilku ręcznych ostatni', () => {
    const pts = weightSeries(
      [mw('2026-11-20', 80, '2026-11-20T07:00:00Z'), mw('2026-11-20', 79.6, '2026-11-20T20:00:00Z'), mw('2026-11-25', 79, '2026-11-25T07:00:00Z')],
      {
        '2026-11-21': { weightKg: 79.8, weightDate: '2026-11-18' },
        '2026-11-22': { weightKg: 79.8, weightDate: '2026-11-18' }, // ten sam pomiar w kolejnych snapshotach
        '2026-11-25': { weightKg: 79.4, weightDate: '2026-11-25' },
        '2026-11-26': { weightKg: 79.4, weightDate: null },          // stary snapshot bez daty — pomijany
      },
    );
    expect(pts).toEqual([
      { date: '2026-11-18', kg: 79.8, src: 'hc' },
      { date: '2026-11-20', kg: 79.6, src: 'manual' },
      { date: '2026-11-25', kg: 79, src: 'manual' },
    ]);
  });
  it('zakres 30 dni: zmiana, min/max, trend na tydzień', () => {
    const pts = [
      { date: '2026-10-01', kg: 85, src: 'manual' as const },
      { date: '2026-11-05', kg: 81, src: 'manual' as const },
      { date: '2026-11-12', kg: 80.3, src: 'manual' as const },
      { date: '2026-11-19', kg: 79.6, src: 'manual' as const },
      { date: '2026-11-26', kg: 78.9, src: 'manual' as const },
    ];
    const r = weightRange(pts, NOW, 30);
    expect(r.points).toHaveLength(4);
    expect(r.change).toBe(-2.1);
    expect(r.min).toBe(78.9);
    expect(r.perWeek).toBe(-0.7);
    expect(r.last?.kg).toBe(78.9);
  });
  it('za mało pomiarów = bez trendu', () => {
    expect(weightRange([{ date: '2026-12-01', kg: 80, src: 'hc' }], NOW, 30).perWeek).toBeNull();
  });
});

describe('BMI i zapotrzebowanie', () => {
  it('zdrowa waga dla wzrostu, skala, Mifflin–St Jeor', () => {
    expect(healthyRange(180)).toEqual([60, 81]);
    expect(healthyRange(null)).toBeNull();
    expect(bmiScalePos(25)).toBe(0.5);
    expect(bmiScalePos(40)).toBe(1);
    expect(restingKcal(80, 180, 30, 'm')).toBe(1780);
    expect(restingKcal(60, 165, 30, 'f')).toBe(1320);
    expect(restingKcal(80, 180, 30, null)).toBeNull();
  });
});
