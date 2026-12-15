import { accentOf, factRuns } from '@/utils/factText';

describe('factRuns', () => {
  test('znaczniki ** wygrywają', () => {
    expect(factRuns('Po **godzinie** zostaje 44%.')).toEqual([{ t: 'Po ', hi: false }, { t: 'godzinie', hi: true }, { t: ' zostaje 44%.', hi: false }]);
  });
  test('bez znaczników — liczby z jednostką, bez roku w nawiasie', () => {
    const r = factRuns('Yoo (2007): ok. 40% gorzej, sen 7–9 h.').filter((x) => x.hi).map((x) => x.t);
    expect(r).toEqual(['ok. 40%', '7–9 h']);
  });
  test('tysiące ze spacją', () => {
    expect(factRuns('to 1 000 lx.').filter((x) => x.hi).map((x) => x.t)).toEqual(['1 000 lx']);
  });
});

describe('accentOf', () => {
  test('najbardziej nasycony odcień, jasny na ciemnym', () => {
    const c = accentOf({ A: '#F0C6D1', B: '#9D6F7B', C: '#E7A3B5' }, false)!;
    expect(c).toMatch(/^#[0-9A-F]{6}$/);
    expect(parseInt(c.slice(1, 3), 16)).toBeGreaterThan(parseInt(c.slice(5, 7), 16) - 40); // różowy: R wysokie
  });
  test('szara ikona → null', () => {
    expect(accentOf({ A: '#E7E5E4', B: '#A8A29E' }, false)).toBeNull();
  });
});
