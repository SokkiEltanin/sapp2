import { buildDays, computeInsights, coverage } from '@/utils/insights';

// Wzorce z nowych danych (2026-12-21): bez humoru też coś wychodzi; samopoczucie i ból.
const days = Array.from({ length: 28 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`);
const wd = (d: string) => new Date(`${d}T12:00:00`).getDay();

describe('wzorce: nowe dane', () => {
  it('bez humoru: weekend = więcej wydatków', () => {
    const byDay = new Map(days.map((d, i) => [d, { total: wd(d) % 6 === 0 ? 120 + (i % 3) * 5 : 40 + (i % 4) * 3, sweets: 0, fastfood: 0, shop: 0 }]));
    const ins = computeInsights(buildDays({ days, spend: { from: days[0], byDay } }));
    const w = ins.find((x) => x.id === 'weekend-spend');
    expect(w).toBeDefined();
    expect(w!.text).toMatch(/^W weekendy wydajesz średnio/);
    expect(w!.tone).toBe('bad');
  });
  it('wypłata: dzień wpływu i 2 dni po = więcej zakupów', () => {
    const pay = ['2026-12-01', '2026-12-10', '2026-12-20'];
    const near = new Set(pay.flatMap((p) => { const d = Number(p.slice(8)); return [d, d + 1, d + 2]; }));
    const byDay = new Map(days.map((d, i) => [d, { total: 50, sweets: 0, fastfood: 0, shop: near.has(Number(d.slice(8))) ? 150 + (i % 3) * 10 : 20 + (i % 5) * 2 }]));
    const ins = computeInsights(buildDays({ days, spend: { from: days[0], byDay }, paydays: pay }));
    expect(ins.find((x) => x.id === 'payday-shop')).toBeDefined();
  });
  it('ból: od pierwszego wpisu brak bólu = 0; w dni z bólem mniej kroków', () => {
    const pain = new Map<string, number>();
    const health: Record<string, [number | null, number | null]> = {};
    days.forEach((d, i) => {
      const hurts = i % 3 === 0;
      if (hurts) pain.set(d, 3);
      health[d] = [hurts ? 2500 + i * 10 : 9000 - i * 10, null];
    });
    const f = buildDays({ days, health, well: { from: days[0], byDay: new Map(), pain } });
    expect(f[1].v.pain).toBe(0);
    const p = computeInsights(f).find((x) => x.id === 'pain-steps');
    expect(p).toBeDefined();
    expect(p!.text).toMatch(/^W dni z bólem robisz średnio/);
    expect(coverage(f).zdrowie).toBe(10);
  });
  it('telefon po 22:00 → gorsza ocena snu następnej nocy (lag 1)', () => {
    const screen: Record<string, any> = {};
    const screenCats: Record<string, any> = {};
    const byDay = new Map<string, { sleepQ?: number }>();
    days.forEach((d, i) => {
      const late = i % 2 === 0;
      screen[d] = { total: 200, fun: 50, unlocks: 40, night: 0 };
      screenCats[d] = { lateEve: late ? 60 : 0, social: 0, video: 0, games: 0, chat: 0 };
      if (days[i + 1]) byDay.set(days[i + 1], { sleepQ: late ? 2 : 4 + (i % 4 === 1 ? 1 : 0) });
    });
    const ins = computeInsights(buildDays({ days, screen, screenCats, well: { from: days[0], byDay, pain: new Map() } }));
    const x = ins.find((y) => y.id === 'lateEve-sleepQ');
    expect(x).toBeDefined();
    expect(x!.hi.mean).toBeLessThan(x!.lo.mean);
    expect(x!.tone).toBe('bad');
  });
});
