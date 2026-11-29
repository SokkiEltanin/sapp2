import { hexToHsl, hslToHex, normalizeHex } from '../src/utils/paintColor';

describe('kolor lakieru', () => {
  it('hex → HSL → hex wraca do tego samego (±1 na kanał)', () => {
    for (const hex of ['#4a5059', '#15171a', '#e6e6e3', '#2c3d57', '#a32b2b', '#2f4a3a', '#ffffff', '#000000']) {
      const back = hslToHex(hexToHsl(hex));
      for (const i of [1, 3, 5]) expect(Math.abs(parseInt(back.slice(i, i + 2), 16) - parseInt(hex.slice(i, i + 2), 16))).toBeLessThanOrEqual(1);
    }
  });
  it('wpisany kod: z # albo bez, wielkie litery; zły → null', () => {
    expect(normalizeHex('364151')).toBe('#364151');
    expect(normalizeHex(' #ABCDEF ')).toBe('#abcdef');
    expect(normalizeHex('#12345')).toBeNull();
    expect(normalizeHex('granat')).toBeNull();
  });
});
