import { placeStats, heat, nearEntry, inLevel } from '@/utils/bodyHistory';
import { bodyWords, globalSearch } from '@/utils/globalSearch';

const P = (id: string, area: string, part: string | null, days: Record<string, number>, x: any = {}): any => ({ id, area, part, kinds: [], days, createdAt: '2026-12-01', updatedAt: '', ...x });
const pains = [
  P('a', 'belly', 'stomach', { '2026-12-01': 2, '2026-12-02': 4 }, { kinds: ['cramp'] }),
  P('b', 'belly', 'stomach', { '2026-12-02': 3, '2026-12-20': 2 }),
  P('c', 'legL', 'knee', { '2026-11-05': 1 }),
  P('d', 'head', 'temple', { '2026-12-10': 3 }, { side: 'P' }),
  P('e', 'armL', 'hand', { '2026-12-11': 3 }, { sense: 'itch' }),
];
const empty: any = { expenses: [], notes: [], tasks: [], subscriptions: [], replacements: [], vehicles: [] };

describe('historia ciała', () => {
  it('miejsca: dni bez dublowania, najczęstsze pierwsze', () => {
    const s = placeStats(pains, null);
    expect(s[0]).toMatchObject({ days: 3, last: '2026-12-20', soft: false });
    expect(s[0].pain.part).toBe('stomach');
    expect(s).toHaveLength(4);
    expect(placeStats(pains, '2026-12-03').map((x) => x.pain.id)).not.toContain('c');
  });
  it('natężenie względem najczęstszego', () => {
    expect(heat(placeStats(pains, null)).map((x) => x.level)).toEqual([5, 2, 2, 2]);
    expect(heat([])).toEqual([]);
  });
  it('skok do najbliższego zapisu', () => {
    const d = ['2026-12-01', '2026-12-20', '2026-11-05'];
    expect(nearEntry(d, '2026-12-20', -1)).toBe('2026-12-01');
    expect(nearEntry(d, '2026-11-10', 1)).toBe('2026-12-01');
    expect(nearEntry(d, '2026-12-20', 1)).toBeNull();
  });
  it('przybliżenie bierze tylko swoje bóle', () => {
    expect(pains.filter((p) => inLevel({ view: 'legL' }, 'm', p)).map((p) => p.id)).toEqual(['c']);
    expect(pains.filter((p) => inLevel({ view: 'torso', from: 'belly' }, 'm', p)).map((p) => p.id)).toEqual(['a', 'b']);
    expect(pains.filter((p) => inLevel({ view: 'body' }, 'm', p))).toHaveLength(5);
  });
});

describe('szukanie: ciało i humor', () => {
  const data: any = { ...empty, pains, wellDays: [{ id: 'w_2026-12-05', date: '2026-12-05', symptoms: ['cold', 'fever'], feel: 2 }, { id: 'w_2026-12-06', date: '2026-12-06', note: 'Po siłowni', symptoms: [] }],
    moods: [{ id: 'm1', date: '2026-12-07', mood: 1.2, energy: 2, tags: ['praca'], note: 'Długi dzień', createdAt: '' }, { id: 'm2', date: '2026-12-08', mood: 4, energy: 2, tags: [], createdAt: '' }] };
  it('pytanie po ludzku i odmiana', () => {
    expect(bodyWords('kiedy ostatnio bolał mnie brzuch')).toEqual(['brzu']);
    expect(globalSearch(data, 'kiedy ostatnio bolał mnie brzuch').body.map((h) => [h.id, h.date])).toEqual([['b', '2026-12-20'], ['a', '2026-12-02']]);
    expect(globalSearch(data, 'ból głowy').body.map((h) => h.id)).toEqual(['d']);
    expect(globalSearch(data, 'kolana').body.map((h) => h.id)).toEqual(['c']);
    expect(globalSearch(data, 'swędzi').body.map((h) => h.id)).toEqual(['e']);
    expect(globalSearch(data, 'boli').body.map((h) => h.id)).toEqual(['b', 'd', 'a', 'c']);
  });
  it('objawy, notatki, tagi i ocena', () => {
    expect(globalSearch(data, 'gorączka').body.map((h) => h.date)).toEqual(['2026-12-05']);
    expect(globalSearch(data, 'siłownia').body[0].title).toBe('Po siłowni');
    expect(globalSearch(data, 'praca').mood.map((h) => h.id)).toEqual(['m1']);
    expect(globalSearch(data, 'fatalnie').mood.map((h) => h.id)).toEqual(['m1']);
    expect(globalSearch(data, 'dobrze').mood.map((h) => h.id)).toEqual(['m2']);
  });
  it('bez danych o ciele nic się nie psuje', () => { expect(globalSearch(empty, 'brzuch').total).toBe(0); });
});
