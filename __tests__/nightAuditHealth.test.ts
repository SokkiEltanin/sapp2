jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
import { extendPain } from '@/utils/wellbeing';
import { mergeHealthDay } from '@/utils/healthDay';
import { sleepWeek } from '@/utils/sleepStats';
import { dailyMood } from '@/utils/moodStats';
import { currentWeather, parseWeather, staleLabel } from '@/utils/weather';
import { computeInsights, dayInflation, welchP, type DayFeat } from '@/utils/insights';

// Błędy z nocnego audytu zdrowia, humoru i pogody (2026-12-27).
describe('zdrowie — nocny audyt 2026-12-27', () => {
  const pain: any = { id: 'p', area: 'back', part: null, kinds: [], days: { '2026-12-20': 3, '2026-12-21': 2 }, endedAt: '2026-12-21', createdAt: '', updatedAt: '' };
  it('suwak siły w zakończonym bólu go nie wznawia, nowy dzień tak', () => {
    expect(extendPain(pain, '2026-12-21', 4).endedAt).toBe('2026-12-21');
    expect(extendPain(pain, '2026-12-23', 4).endedAt).toBeNull();
  });
  it('dzień z błędem odczytu nie udaje kompletnego', () => {
    const snap: any = { date: '2026-12-20', steps: null, readAt: 'NOWY', failed: ['steps'] };
    expect(mergeHealthDay(null, snap).readAt).toBeUndefined();
    expect(mergeHealthDay({ date: '2026-12-20', steps: 5000, readAt: 'STARY' } as any, snap)).toMatchObject({ steps: 5000, readAt: 'STARY' });
    expect(mergeHealthDay(null, { ...snap, failed: undefined }).readAt).toBe('NOWY');
  });
  it('sama drzemka w dzień to nie noc', () => {
    const h: any = { '2026-12-25': { sleepMinutes: 480, sleepFrom: '23:00', sleepTo: '07:00' }, '2026-12-26': { sleepMinutes: 40, sleepFrom: '15:10', sleepTo: '15:50' } };
    const w = sleepWeek(h, new Date(2026, 11, 27, 10));
    expect([w.count, w.avgMinutes, w.nights[5].minutes]).toEqual([1, 480, 40]);
  });
  it('szybki humor nie wpływa na średnią energii', () => {
    const e = (mood: number, energy: number, tags: string[] = []) => ({ id: `${mood}${energy}`, date: '2026-12-20', mood, energy, tags, createdAt: '', updatedAt: '' });
    expect(dailyMood([e(4, 3), e(5, 5, ['spokojny'])]).get('2026-12-20')).toMatchObject({ mood: 4.5, energy: 5, energyKnown: true });
    expect(dailyMood([e(4, 3)]).get('2026-12-20')!.energyKnown).toBe(false);
  });
  it('stara pogoda: bez minionych godzin, po 3 h oznaczona, po dobie nic', () => {
    const at = new Date(2026, 11, 26, 20, 0).getTime();
    const time = Array.from({ length: 48 }, (_, i) => `2026-12-${26 + Math.floor(i / 24)}T${String(i % 24).padStart(2, '0')}:00`);
    const w = parseWeather({ current: { time: '2026-12-26T20:00', temperature_2m: 1 }, hourly: { time, temperature_2m: time.map((_, i) => i) }, daily: { time: ['2026-12-26', '2026-12-27'] } }, null, 'X', at);
    expect(w.current.feels).toBe(1); // brak odczuwalnej ≠ 0°
    expect(currentWeather(w, at + 1000)).toBe(w);
    const later = currentWeather(w, at + 6 * 3600_000)!;
    expect([later.stale, later.hourly[0].time, later.current.temp, later.daily[0].date]).toEqual([true, '2026-12-27T02:00', 26, '2026-12-27']);
    expect(staleLabel(later)).toBe('dane z 20:00');
    expect(currentWeather(w, at + 25 * 3600_000)).toBeNull();
  });
  it('wzorce: podobne do siebie dni osłabiają dowód, kwoty z samych zer nie dają wzorca', () => {
    const wave = Array.from({ length: 60 }, (_, i) => (Math.floor(i / 10) % 2 ? 1 : 0));
    const flip = Array.from({ length: 60 }, (_, i) => i % 2);
    expect(dayInflation(wave, wave)).toBeGreaterThan(2);
    expect(dayInflation(flip, flip)).toBe(1);
    expect(welchP([1, 2, 3, 2, 1], [3, 4, 3, 4, 5], 4)).toBeGreaterThan(welchP([1, 2, 3, 2, 1], [3, 4, 3, 4, 5]));
    const days: DayFeat[] = Array.from({ length: 40 }, (_, i) => ({ date: `2026-${i < 30 ? 11 : 12}-${String((i % 30) + 1).padStart(2, '0')}`, v: { payday: i % 5 === 0 ? 1 : 0, fastfood: i % 7 === 1 && i % 5 !== 0 ? 40 : 0 } }));
    expect(computeInsights(days).find((x) => x.id === 'payday-fastfood')).toBeUndefined();
  });
});
