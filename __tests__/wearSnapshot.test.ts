import { buildWearSnapshot, wearEvents } from '@/utils/wearSnapshot';

const T = (id: string, x: any = {}) => ({ id, title: id, status: 'pending', priority: 'normal', tags: [], createdAt: '2026-11-01', updatedAt: '', ...x });
const Ev = (x: any) => ({ id: Math.random().toString(), title: 'E', date: '2026-11-14', allDay: false, priority: 'normal', createdAt: '', ...x });
const NOW = new Date(2026, 10, 14, 12, 0);

describe('dane dla zegarka', () => {
  it('bez wydatków; zadania: zaległe pierwsze, zrobione pominięte, z krokami', () => {
    const s = buildWearSnapshot([T('a', { subtasks: [{ id: 's1', title: 'Wstęp', done: true }, { id: 's2', title: 'R1', done: false }] }), T('b', { deadline: '2026-11-10' }), T('c', { status: 'done' })], [], NOW);
    expect(s.tasks.map((t) => t.id)).toEqual(['b', 'a']);
    expect(s.tasks[0].overdue).toBe(true);
    expect(s.tasks[1].steps).toEqual([{ id: 's1', title: 'Wstęp', done: true }, { id: 's2', title: 'R1', done: false }]);
    expect((s as any).today).toBeUndefined();
    expect(s.day).toBe('2026-11-14');
  });
  it('wydarzenia dziś (bez minionych) i jutro, całodniowe pierwsze', () => {
    const ev = wearEvents([
      Ev({ title: '[PUR] Seminarium', startTime: '08:00', endTime: '09:30' }),
      Ev({ title: '[JD] 13:00-20:00', startTime: '13:00', endTime: '20:00', color: '#EAB308' }),
      Ev({ title: 'Urodziny', allDay: true }),
      Ev({ title: 'Jutro rano', date: '2026-11-15', startTime: '07:00' }),
      Ev({ title: 'Za 2 dni', date: '2026-11-16', startTime: '07:00' }),
    ] as any, NOW);
    expect(ev.map((e) => `${e.day} ${e.time} ${e.title}`)).toEqual([
      'dziś cały dzień Urodziny', 'dziś 13:00–20:00 [JD] 13:00-20:00', 'jutro 07:00 Jutro rano',
    ]);
  });
});

describe('zegarek: zmiany pracy i humor', () => {
  const { wearShifts, wearMoodToday } = require('@/utils/wearSnapshot');
  const emp = { id: 'e', name: 'JD', workPrefix: '[JD]', monthlySalary: 3000, hoursPerMonth: 100, createdAt: 0 };
  // stawka z wpływu: 240 zł za październik ÷ 8 h z kalendarza = 30 zł/h
  const pay = [{ id: 'p', type: 'income', amount: 240, tags: ['[jd]'], note: '', date: '2026-11-05', source: 'manual', createdAt: '', updatedAt: '' }] as any;
  it('zmiana dziś z godzin w tytule, przez północ, bez zakończonych i ukrytych pracodawców', () => {
    const ev = [
      Ev({ title: '[JD] 13:00-20:00', startTime: '09:00', endTime: '17:00' }),
      Ev({ title: '[JD] 06:00-10:00', startTime: '06:00', endTime: '10:00' }), // już minęła
      Ev({ title: '[JD] 22:00-06:00', date: '2026-11-15', startTime: '22:00', endTime: '06:00' }),
      Ev({ title: 'Kino', startTime: '18:00', endTime: '20:00' }),
      Ev({ title: '[JD] 08:00-16:00', date: '2026-10-10', startTime: '08:00', endTime: '16:00' }),
    ] as any;
    const s = wearShifts([emp], ev, pay, NOW);
    expect(s.map((x: any) => [new Date(x.s).toString().slice(16, 21), new Date(x.e).getDate(), new Date(x.e).toString().slice(16, 21), x.rate])).toEqual([
      ['13:00', 14, '20:00', 30], ['22:00', 16, '06:00', 30],
    ]);
    expect(wearShifts([{ ...emp, hidden: true }], ev, pay, NOW)).toEqual([]);
  });
  it('humor dziś: liczba wpisów i ostatni', () => {
    const m = wearMoodToday([
      { id: '1', date: '2026-11-14', mood: 2, energy: 3, tags: [], createdAt: '2026-11-14T08:00:00Z', updatedAt: '' },
      { id: '2', date: '2026-11-14', mood: 4.333, energy: 2, tags: [], createdAt: '2026-11-14T10:00:00Z', updatedAt: '' },
      { id: '3', date: '2026-11-13', mood: 1, energy: 1, tags: [], createdAt: '2026-11-13T10:00:00Z', updatedAt: '' },
    ] as any, NOW);
    expect(m).toEqual({ n: 2, mood: 4.33, energy: 2 });
    expect(wearMoodToday([], NOW)).toEqual({ n: 0, mood: null, energy: null });
  });
});

describe('zegarek: najbliższe wydarzenie', () => {
  const { wearNext } = require('@/utils/wearSnapshot');
  it('trwające i przyszłe z godziną, tag osobno, bez całodniowych i minionych', () => {
    const n = wearNext([
      Ev({ title: 'Minione', startTime: '08:00', endTime: '09:00' }),
      Ev({ title: '[PUR] Seminarium', startTime: '11:30', endTime: '13:00', color: '#38BDF8' }),
      Ev({ title: 'Urodziny', allDay: true }),
      Ev({ title: 'Jutro', date: '2026-11-15', startTime: '07:00' }),
      Ev({ title: 'Za tydzień+', date: '2026-11-25', startTime: '07:00' }),
    ] as any, NOW);
    expect(n.map((x: any) => [x.title, x.tag, new Date(x.s).getHours()])).toEqual([['Seminarium', 'PUR', 11], ['Jutro', null, 7]]);
  });
});

test('trzecia tura audytu (2026-12-27): cały dzień wydarzeń, pełne liczby zadań i kroków', () => {
  const now = new Date(2026, 11, 28, 7, 50);
  const ev = (title: string, startTime: string, endTime: string) => ({ id: title, title, date: '2026-12-28', startTime, endTime, allDay: false, priority: 'normal', createdAt: '' }) as any;
  const tasks = Array.from({ length: 14 }, (_, i) => ({ id: `t${i}`, title: `Z${i}`, status: 'pending', tags: [], createdAt: `2026-12-${10 + i}`, deadline: i < 3 ? '2026-12-20' : undefined,
    subtasks: i === 0 ? Array.from({ length: 15 }, (_x, k) => ({ id: `s${k}`, title: 'k', done: k < 10 })) : [] })) as any[];
  const s = buildWearSnapshot(tasks, [ev('Matma', '08:00', '09:30'), ev('Fizyka', '10:00', '11:30'), ev('Praca', '14:00', '20:00')], now);
  expect(s.next!.map((x) => x.title)).toEqual(['Matma', 'Fizyka', 'Praca']);
  expect([s.tasks.length, s.open, s.late]).toEqual([10, 14, 3]);
  expect(s.tasks.find((t) => t.id === 't0')!.steps).toHaveLength(15);
});
