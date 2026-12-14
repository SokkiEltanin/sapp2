import { isDarkAt, resolveCarLights } from '@/utils/carAuto';

const daily = [{ date: '2026-12-14', sunrise: '2026-12-14T07:38', sunset: '2026-12-14T15:24' }];

describe('isDarkAt', () => {
  it('uses weather sunrise/sunset', () => {
    expect(isDarkAt(daily, new Date(2026, 11, 14, 12, 0))).toBe(false);
    expect(isDarkAt(daily, new Date(2026, 11, 14, 15, 30))).toBe(true);
    expect(isDarkAt(daily, new Date(2026, 11, 14, 7, 0))).toBe(true);
  });
  it('falls back to a month table without weather', () => {
    expect(isDarkAt(null, new Date(2026, 5, 20, 20, 0))).toBe(false);
    expect(isDarkAt(null, new Date(2026, 11, 14, 17, 0))).toBe(true);
    expect(isDarkAt([], new Date(2026, 11, 14, 11, 0))).toBe(false);
  });
});

describe('resolveCarLights', () => {
  it('auto lights follow darkness, manual wins', () => {
    expect(resolveCarLights(undefined, undefined, true, false)).toEqual({ lights: 'low', blinker: 'off' });
    expect(resolveCarLights('auto', undefined, false, false).lights).toBe('off');
    expect(resolveCarLights('high', undefined, false, false).lights).toBe('high');
    expect(resolveCarLights('off', undefined, true, false).lights).toBe('off');
  });
  it('hazard when overdue unless a blinker is chosen', () => {
    expect(resolveCarLights(undefined, 'off', false, true).blinker).toBe('hazard');
    expect(resolveCarLights(undefined, 'left', false, true).blinker).toBe('left');
  });
});
