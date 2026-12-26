// 2026-12-26 — przegląd zdrowia: zamrożone dni, sen wokół północy, ból w historii.
import { sleepOfDay, unionMinutes } from '@/utils/sleepMerge';
import { dayComplete, mergeHealthDay } from '@/utils/healthDay';
import { endPain, extendPain, painUnsure } from '@/utils/wellbeing';
import { buildDays } from '@/utils/insights';
import { weightSeries } from '@/utils/weightStats';
import { moodLinks } from '@/utils/moodStats';

const t = (s: string) => new Date(s).getTime();
const on = (day: string) => (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` === day; };
const night: [number, number][] = [[t('2026-12-10T22:40:00'), t('2026-12-10T23:50:00')], [t('2026-12-11T00:10:00'), t('2026-12-11T06:30:00')]];

test('noc przerwana przed północą należy cała do dnia pobudki', () => {
  expect(sleepOfDay(night, on('2026-12-10'))).toBeNull();
  const s = sleepOfDay(night, on('2026-12-11'))!;
  expect(s.main).toMatchObject({ start: night[0][0], end: night[1][1] });
  expect(unionMinutes(s.main.iv)).toBe(450);
});
test('drzemka wchodzi do sumy, ale nie rozciąga „od–do”', () => {
  const s = sleepOfDay([...night, [t('2026-12-11T15:00:00'), t('2026-12-11T16:00:00')]], on('2026-12-11'))!;
  expect(s.blocks).toHaveLength(2);
  expect(s.main.end).toBe(night[1][1]);
});
test('dzień odczytany w południe tego samego dnia trzeba doczytać', () => {
  expect(dayComplete('2026-12-10', undefined)).toBe(false);
  expect(dayComplete('2026-12-10', new Date('2026-12-10T12:00:00').toISOString())).toBe(false);
  expect(dayComplete('2026-12-10', new Date('2026-12-11T13:00:00').toISOString())).toBe(true);
});
test('błąd odczytu kroków zostawia poprzednie kroki, reszta świeża', () => {
  const base = { date: '2026-12-10', steps: 5000, stepsHourlyV: 2, sleepMinutes: 400, restingHeartRate: 60 } as any;
  const r = mergeHealthDay(base, { date: '2026-12-10', steps: null, sleepMinutes: 420, restingHeartRate: null, failed: ['steps'] } as any);
  expect(r).toMatchObject({ steps: 5000, sleepMinutes: 420, restingHeartRate: null });
  expect('failed' in r).toBe(false);
});
test('waga z zegarka sprzed 30 dni zostaje na wykresie', () => {
  expect(weightSeries([{ date: '2026-12-01', kg: 80, at: 'x' }], {}, { '2026-06-01': 84, '2026-12-01': 81 }).map((p) => p.kg)).toEqual([84, 80]);
});

const pain = (p: object = {}) => ({ id: 'p', area: 'head', part: null, kinds: [], days: { '2026-12-01': 2, '2026-12-04': 3 }, endedAt: '2026-12-05', createdAt: '', updatedAt: '', ...p }) as any;
test('edycja starego dnia nie wznawia bólu, który przeszedł', () => {
  expect(extendPain(pain(), '2026-12-02', 4).endedAt).toBe('2026-12-05');
  expect(extendPain(pain(), '2026-12-08').endedAt).toBeNull();
  expect(endPain(pain({ endedAt: null }), '2026-12-02').endedAt).toBe('2026-12-04');
});
test('dzień bez wpisu w trakcie bólu = nie wiadomo, po bólu = 0', () => {
  const p = [pain()];
  const un = painUnsure(p);
  const f = buildDays({ days: ['2026-12-02', '2026-12-04', '2026-12-06'], well: { from: '2026-12-01', byDay: new Map(), pain: new Map([['2026-12-04', 3]]), unsure: un } } as any);
  expect(f.map((x) => x.v.pain)).toEqual([undefined, 3, 0]);
});
test('zależności humoru: dni sprzed pierwszego wydatku się nie liczą, 3 dni to za mało', () => {
  const days = new Map(Array.from({ length: 20 }, (_, i) => { const d = `2026-11-${String(i + 1).padStart(2, '0')}`; return [d, { date: d, mood: i < 10 ? 2 : 4, energy: 3 } as any]; }));
  const ex = [11, 12, 13, 14, 15, 16, 17].map((d) => ({ id: `${d}`, type: 'expense', amount: 30, date: `2026-11-${d}`, note: '', tags: [] })) as any;
  expect(moodLinks(days, ex, {}).find((l) => l.key === 'nospend')).toBeUndefined();
});
