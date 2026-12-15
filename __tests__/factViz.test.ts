import { VIZ_BY_FACT, barPct } from '../src/utils/factViz';
import { FACT_BY_ID } from '../src/utils/facts';

describe('wykresy ciekawostek', () => {
  it('każdy wykres należy do istniejącej ciekawostki i ma poprawne dane', () => {
    for (const [id, v] of Object.entries(VIZ_BY_FACT)) {
      const f = FACT_BY_ID[id];
      expect(f).toBeDefined();
      expect(v.title.length).toBeGreaterThan(2);
      if (v.at != null) expect(v.at).toBeLessThan(f.body.length);
      if (v.k === 'bars') {
        expect(v.items.length).toBeGreaterThanOrEqual(1);
        for (const it of v.items) expect(it.v).toBeGreaterThan(0);
        if (v.hi != null) expect(v.hi).toBeLessThan(v.items.length);
        v.items.forEach((_, i) => { const p = barPct(v, i); expect(p).toBeGreaterThan(0); expect(p).toBeLessThanOrEqual(100.0001); });
      } else if (v.k === 'waffle') {
        expect(v.v).toBeGreaterThanOrEqual(1);
        expect(v.v).toBeLessThanOrEqual(100);
      } else {
        expect(v.items.length).toBeGreaterThanOrEqual(2);
        expect(v.items.length).toBeLessThanOrEqual(4);
        // kolumny są wąskie: dłuższe słowo łamie się w pół (np. „Goodeno-ugh”)
        const maxWord = v.items.length >= 4 ? 10 : 13;
        for (const it of v.items) for (const word of `${it.y} ${it.l}`.split(' ')) expect([id, word, word.length <= maxWord]).toEqual([id, word, true]);
        if (v.hi != null) expect(v.hi).toBeLessThan(v.items.length);
      }
    }
  });
  it('skala log: najmniejszy słupek nadal widoczny, największy pełny', () => {
    const v = VIZ_BY_FACT['m2-genom'];
    expect(barPct(v, 0)).toBeCloseTo(100);
    expect(barPct(v, 1)).toBeGreaterThan(3);
  });
});
