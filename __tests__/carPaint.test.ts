jest.mock('@/theme/mode', () => ({ isLight: false }));
import { renderPaint } from '@/utils/carPaint';

const L = (h: string) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return (Math.max(...v) + Math.min(...v)) / 510; };

describe('renderPaint', () => {
  test('ciemne jaśnieją, jasne bez zmian', () => {
    expect(L(renderPaint('#15171a'))).toBeGreaterThan(L('#15171a') + 0.1);
    expect(renderPaint('#c9ccd0')).toBe('#c9ccd0');
    expect(renderPaint('#e6e6e3')).toBe('#e6e6e3');
  });
  test('odcień zostaje (bordo dalej czerwone)', () => {
    const o = renderPaint('#5e1f25');
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(o.slice(i, i + 2), 16));
    expect(r).toBeGreaterThan(g + 40); expect(r).toBeGreaterThan(b + 40);
  });
  test('jasny motyw: mocniej, też średnio ciemne', () => {
    expect(L(renderPaint('#3a4a63', true))).toBeGreaterThan(L(renderPaint('#3a4a63', false)) + 0.05);
    expect(renderPaint('#6b7280', false)).toBe('#6b7280');
    expect(L(renderPaint('#6b7280', true))).toBeGreaterThan(L('#6b7280'));
    expect(renderPaint('#c9ccd0', true)).toBe('#c9ccd0');
  });
  test('zły format bez zmian', () => expect(renderPaint('red')).toBe('red'));
});
