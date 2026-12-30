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

describe('ciekawostki po angielsku (2026-12-30)', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { EN, EN_WORDS } = require('../src/i18n/en');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { tr } = require('../src/i18n/translate').makeTranslator(EN, EN_WORDS);
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { FACTS_EN } = require('../src/i18n/en/facts');
  const PL = /[ąćęłńóśźż]|\b(tys|mln|mld|dnia|dni|rocznie|dziennie|lata|lat|razy|przy|bez|oraz|jest|nie|ponad|godziny|minuty|od|na|z)\b/i;
  it('wykresy: podpisy i liczby bez polskich resztek', () => {
    const bad: string[] = [];
    for (const [id, v] of Object.entries(VIZ_BY_FACT)) {
      const all = [v.title, ...(v.k === 'bars' ? v.items.flatMap((i) => [i.l, i.t]) : v.k === 'line' ? v.items.flatMap((i) => [i.y, i.l]) : [v.l, v.t ?? '', v.rest ?? ''])];
      for (const s of all) { const e = tr(s); if (PL.test(e) || /\p{L}.*\d,\d(?!\d\d)|\d,\d(?!\d\d).*\p{L}/u.test(e)) bad.push(`${id}: ${s} → ${e}`); }
    }
    expect(bad).toEqual([]);
  });
  it('liczby na wykresie w angielskim zapisie', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { numEn } = require('../src/utils/factViz');
    expect(['8,4', '70 900', '~12 000', '~70 000 nm', '−20 to −48%', '1,8 kg'].map(numEn)).toEqual(['8.4', '70,900', '~12,000', '~70,000 nm', '−20 to −48%', '1.8 kg']);
  });
  it('źródła bez polskich wstawek', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { srcEn } = require('../src/i18n/en/facts/src');
    const bad = Object.values(FACT_BY_ID).map((f) => srcEn(f.src) as string)
      .filter((s) => s.split(/[\s(]+/).some((w) => /[ąćęłńśźż]/i.test(w) && !/^\p{Lu}/u.test(w)) || / i | w | z |\b(dla|oraz|raport|badani\w*|dane|normy|muzeum|uniwersytet|instytut|podręcznik\w*|przegląd|pomiar|historia|wytyczne|artykuł|strona|rekord|wyniki|replikacja|aukcja|fizyka|norma|regulamin|marzec|komisji|patenty|nr)\b/i.test(s));
    expect(bad).toEqual([]);
  });
  it('treść bez polskich liter (poza nazwami własnymi)', () => {
    const bad: string[] = [];
    const OK = ['t2-malpa']; // cytuje polskie słowo „małpa”
    for (const [id, f] of Object.entries(FACTS_EN) as [string, [string, string, string[]]][]) for (const p of [f[0], f[1], ...f[2]]) {
      const w = p.split(/\s+/).filter((x) => /[ąćęłńśźż]/i.test(x) && !/^[^\p{L}]*\p{Lu}/u.test(x));
      if (w.length && !OK.includes(id)) bad.push(`${id}: ${w.join(' ')}`);
    }
    expect(bad).toEqual([]);
  });
});
