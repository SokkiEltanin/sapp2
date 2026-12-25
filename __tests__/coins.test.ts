import { coinsFor, METALS, MAX_COINS, MAX_STACKS } from '@/utils/coins';

const c = (n: number) => METALS.map((m) => coinsFor(n)[m]).join(' ');   // fioletowe, kryształowe, złote, srebrne, brązowe

test('nominały: 1350 zł = złota, srebrna, brązowa; 0 zł i minus = brak monet', () => {
  expect(c(1350)).toBe('0 0 1 1 1');
  expect(c(0)).toBe('0 0 0 0 0');
  expect(c(-300)).toBe('0 0 0 0 0');
});

test('duże saldo: kryształowe zamieniają się w fioletowe', () => {
  expect(c(24999)).toBe('0 4 4 3 0');
  expect(c(25000)).toBe('1 0 0 0 0');
  expect(c(73632.62)).toBe('2 4 3 0 0');
});

test('zawsze najwyżej trzy stosiki po najwyżej pięć monet', () => {
  for (let n = 0; n < 400000; n += 137) {
    const v = Object.values(coinsFor(n));
    expect(v.filter((x) => x > 0).length).toBeLessThanOrEqual(MAX_STACKS);
    expect(Math.max(...v)).toBeLessThanOrEqual(MAX_COINS);
  }
});
