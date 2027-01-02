import { yearsAgo, type AgoData } from '@/utils/yearAgo';

const T = '2026-01-02T12:00:00.000Z';
const none: AgoData = { expenses: [], events: [], notes: [], tasks: [], good: [], moods: [], health: {}, employers: [] };
const exp = (id: string, amount: number, x = {}) => ({ id, type: 'expense', amount, date: '2026-01-02T18:20:00', note: '', storeName: id, tags: [], source: 'bank', createdAt: T, ...x }) as never;
const event = (id: string, title: string, x = {}) => ({ id, title, date: '2026-01-02', allDay: false, startTime: '18:00', endTime: '19:00', ...x }) as never;

test('ten sam dzień rok temu: kolejność, limit trzech, bez przelewów, stałych opłat i zmian', () => {
  const d = yearsAgo({ ...none,
    expenses: [exp('Kino', 52), exp('Piekarnia', 8.5), exp('Buty', 320), exp('Kawa', 14), exp('Na swoje', 900, { fvOverride: 'transfer' }), exp('Internet', 59, { subscriptionId: 's' }), exp('Inny dzień', 5, { date: '2026-01-03' }), exp('Wpływ', 5, { type: 'income' })],
    events: [event('a', 'Koncert'), event('b', '[ABC] 8:00-16:00'), event('hol-1', 'Święto')],
    employers: [{ id: 'w', workPrefix: '[ABC]' } as never],
    good: [{ id: 'g', date: '2026-01-02', text: 'Śnieg i sanki', createdAt: T, updatedAt: T }],
    health: { '2026-01-02': [12345, 440] },
  }, '2027-01-02');
  expect(d).toHaveLength(1);
  expect(d[0]).toMatchObject({ years: 1, date: '2026-01-02' });
  expect(d[0].items.map((i) => i.text || i.steps)).toEqual(['Śnieg i sanki', 'Koncert', 'Buty', 'Kino', 'Kawa', 12345]);
});

test('same kroki, ból i zły humor to nie wspomnienie; starsze lata po kolei', () => {
  const mood = (mood: number, date: string) => ({ id: date, date, mood, energy: 3, tags: [], createdAt: T, updatedAt: T });
  expect(yearsAgo({ ...none, health: { '2026-01-02': [9000, 400] } }, '2027-01-02')).toEqual([]);
  expect(yearsAgo({ ...none, moods: [mood(1.5, '2026-01-02')], good: [{ id: 'g', date: '2026-01-02', text: 'Bolała mnie głowa', createdAt: T, updatedAt: T }] }, '2027-01-02')).toEqual([]);
  expect(yearsAgo({ ...none, moods: [mood(4.6, '2024-01-02'), mood(4, '2026-01-02')] }, '2027-01-02').map((x) => [x.years, x.items[0].text])).toEqual([[1, 'Dobrze'], [3, 'Świetnie']]);
  expect(yearsAgo({ ...none, moods: [mood(4, '2027-02-28'), mood(4, '2027-03-01')] }, '2028-02-29')).toEqual([]);
});
