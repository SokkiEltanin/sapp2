import type { HealthDaySnapshot } from '@/types/health';
import type { ManualWeight } from '@/store/healthStore';

// Waga — wykres i BMI (2026-12-02, user: "wagę jak klikam: dzień, 30 dni i BMI; w profilu podstawowe dane pod BMI").
// Czyste funkcje dla components/health/WeightPanel.tsx; testy: __tests__/weightStats.test.ts.
// Pomiary: ręczne wpisy (healthStore.manualWeights) + Health Connect (HealthDaySnapshot.weightKg z datą pomiaru
// `weightDate`). Jeden pomiar na dzień — ręczny wygrywa (user poprawia zegarek), z kilku ręcznych ostatni.

export interface WeightPoint { date: string; kg: number; src: 'manual' | 'hc' }

const keyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function weightSeries(manual: ManualWeight[], snaps: Record<string, Pick<HealthDaySnapshot, 'weightKg' | 'weightDate'> | undefined>, log: Record<string, number> = {}): WeightPoint[] {
  const byDay = new Map<string, WeightPoint>();
  for (const [date, kg] of Object.entries(log)) if (kg > 0) byDay.set(date, { date, kg, src: 'hc' });
  for (const s of Object.values(snaps)) {
    if (s?.weightKg && s.weightDate && !byDay.has(s.weightDate)) byDay.set(s.weightDate, { date: s.weightDate, kg: s.weightKg, src: 'hc' });
  }
  for (const m of [...manual].sort((a, b) => a.at.localeCompare(b.at))) {
    if (m.kg > 0) byDay.set(m.date, { date: m.date, kg: m.kg, src: 'manual' });
  }
  return [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export interface WeightRange {
  points: WeightPoint[];   // w zakresie
  last: WeightPoint | null; // najnowszy w ogóle
  change: number | null;   // ostatni w zakresie − pierwszy w zakresie
  min: number | null; max: number | null;
  perWeek: number | null;  // trend (regresja liniowa) w kg / tydzień, gdy ≥ 3 pomiary w ≥ 7 dni
}

const dayNum = (ymd: string) => Math.round(new Date(`${ymd}T12:00:00`).getTime() / 86400000);

export function weightRange(all: WeightPoint[], now: Date, days: number): WeightRange {
  const from = keyOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1)));
  const points = all.filter((p) => p.date >= from);
  const kgs = points.map((p) => p.kg);
  let perWeek: number | null = null;
  if (points.length >= 3 && dayNum(points[points.length - 1].date) - dayNum(points[0].date) >= 7) {
    const xs = points.map((p) => dayNum(p.date)), mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = kgs.reduce((a, b) => a + b, 0) / kgs.length;
    const num = xs.reduce((a, x, i) => a + (x - mx) * (kgs[i] - my), 0), den = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
    perWeek = den > 0 ? Math.round((num / den) * 7 * 10) / 10 : null;
  }
  return {
    points,
    last: all.length ? all[all.length - 1] : null,
    change: points.length >= 2 ? Math.round((points[points.length - 1].kg - points[0].kg) * 10) / 10 : null,
    min: kgs.length ? Math.min(...kgs) : null,
    max: kgs.length ? Math.max(...kgs) : null,
    perWeek,
  };
}

/** Zdrowa waga dla wzrostu (BMI 18,5–24,9), kg zaokrąglone. */
export function healthyRange(heightCm: number | null | undefined): [number, number] | null {
  if (!heightCm || heightCm < 80) return null;
  const m2 = (heightCm / 100) ** 2;
  return [Math.round(18.5 * m2), Math.round(24.9 * m2)];
}

/** Pozycja BMI na skali 15–35 (0..1). */
export const bmiScalePos = (v: number) => Math.min(1, Math.max(0, (v - 15) / 20));

/** Spoczynkowe zapotrzebowanie (Mifflin–St Jeor), kcal/dzień — gdy znane: waga, wzrost, wiek, płeć. */
export function restingKcal(kg: number | null, heightCm: number | null, age: number | null, sex: 'm' | 'f' | null): number | null {
  if (!kg || !heightCm || age == null || !sex) return null;
  return Math.round(10 * kg + 6.25 * heightCm - 5 * age + (sex === 'm' ? 5 : -161));
}
