import { activePains, extendPain, endPain, painByDate, painLabel, painSpanDays, samePlace, isPainActive, cleanWellDays } from '@/utils/wellbeing';
import type { Pain } from '@/types/wellbeing';

const T = '2026-12-01T08:00:00.000Z';
const pain = (o: Partial<Pain>): Pain => ({ id: 'p', area: 'head', part: null, kinds: [], days: {}, endedAt: null, createdAt: T, updatedAt: T, ...o });

describe('samopoczucie: bóle', () => {
  it('trwający ból: do 3 dni bez wpisu, „przeszło” kończy', () => {
    const p = pain({ days: { '2026-12-10': 3 } });
    expect(isPainActive(p, '2026-12-13')).toBe(true);
    expect(isPainActive(p, '2026-12-14')).toBe(false);
    expect(isPainActive(endPain(p, '2026-12-11'), '2026-12-11')).toBe(false);
    expect(activePains([p, pain({ id: 'q', days: { '2026-11-01': 2 } })], '2026-12-12').map((x) => x.id)).toEqual(['p']);
  });
  it('nadal boli: dzień z siłą jak ostatnio, zdejmuje koniec, liczy dni', () => {
    const p = endPain(pain({ days: { '2026-12-10': 4 } }), '2026-12-10');
    const q = extendPain(p, '2026-12-12');
    expect(q.days).toEqual({ '2026-12-10': 4, '2026-12-12': 4 });
    expect(q.endedAt).toBeNull();
    expect(painSpanDays(q)).toBe(3);
    expect(extendPain(q, '2026-12-13', 2).days['2026-12-13']).toBe(2);
  });
  it('siła dnia = najmocniejszy ból', () => {
    const m = painByDate([pain({ days: { a: 2, b: 1 } }), pain({ id: 'q', days: { a: 4 } })]);
    expect(m.get('a')).toBe(4);
    expect(m.get('b')).toBe(1);
  });
  it('podpisy miejsca', () => {
    expect(painLabel(pain({ part: 'ear', side: 'L' }))).toBe('lewe ucho');
    expect(painLabel(pain({ part: 'temple', side: 'P' }))).toBe('prawa skroń');
    expect(painLabel(pain({ area: 'legL', part: 'knee' }))).toBe('lewa noga — kolano');
    expect(painLabel(pain({}))).toBe('głowa — cały obszar');
    expect(painLabel(pain({ area: 'chest', part: 'ribs', side: 'L' }))).toBe('lewe żebra');
  });
  it('to samo miejsce = ten sam ból', () => {
    expect(samePlace({ area: 'head', part: 'ear', side: 'L' }, { area: 'head', part: 'ear', side: 'L' })).toBe(true);
    expect(samePlace({ area: 'head', part: 'ear', side: 'L' }, { area: 'head', part: 'ear', side: 'P' })).toBe(false);
  });
  it('porządek dni z chmury', () => {
    const d = cleanWellDays([{ id: 'x', date: '2026-12-01', sleepQ: 9, feel: 4, createdAt: T, updatedAt: T }, { date: 'zła' } as never]);
    expect(d).toHaveLength(1);
    expect(d[0].id).toBe('w_2026-12-01');
    expect(d[0].sleepQ).toBeUndefined();
    expect(d[0].feel).toBe(4);
  });
});
