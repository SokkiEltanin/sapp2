import { repairList, repairOnLoad, SHAPES, type ShapeName } from '@/utils/repairEntries';

const good: Record<ShapeName, Record<string, unknown>> = {
  expense: { id: 'e', type: 'expense', amount: 12.5, date: '2026-12-01', note: 'x', tags: ['a'], source: 'manual', createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z', receiptItems: [{ name: 'chleb', price: 4, quantity: 1, unitPrice: 4 }] },
  task: { id: 't', title: 'x', status: 'done', priority: 'low', tags: [], createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z' },
  event: { id: 'v', title: 'x', date: '2026-12-01', allDay: false, startTime: '08:00' },
  subscription: { id: 's', name: 'x', amount: 10, billingCycle: 'monthly', nextBillingDate: '2027-01-01', reminderDaysBefore: 1, active: true },
  budget: { id: 'b', scope: 'food', limit: 100 },
  employer: { id: 'm', name: 'x', monthlySalary: 0, hoursPerMonth: 168 },
  replacement: { id: 'r', name: 'x', every: 3, unit: 'm', lastDate: '2026-12-01', history: [], remindDaysBefore: 0, keywords: [] },
  note: { id: 'n', kind: 'text', title: '', text: '', items: [], strokes: [], pinned: false, createdAt: '2026-12-01', updatedAt: '2026-12-01' },
  folder: { id: 'f', name: 'x', color: '#fff' },
  warranty: { id: 'w', name: 'x', bought: '2026-12-01', until: '2028-12-01' },
  good: { id: 'g', date: '2026-12-01', text: 'x' },
};

test('zdrowa lista zostaje tą samą referencją (bez zapisu i wysyłki)', () => {
  for (const n of Object.keys(SHAPES) as ShapeName[]) { const xs = [good[n]]; expect(repairList(xs, n)).toBe(xs); }
});

test('każde brakujące albo puste pole dostaje wartość, wpis nie znika', () => {
  for (const n of Object.keys(SHAPES) as ShapeName[]) for (const k of Object.keys(SHAPES[n])) for (const v of [undefined, null, {}]) {
    const [r] = repairList([{ ...good[n], [k]: v }], n);
    expect(r.id).toBe(good[n].id);
    expect(repairList([r], n)[0]).toBe(r); // po naprawie zdrowy
  }
});

test('kwota NaN zapisana jako null, data z dnia utworzenia, zły element listy wypada sam', () => {
  const [e] = repairList([{ ...good.expense, amount: null, date: undefined, createdAt: '2026-11-05T09:00:00Z', tags: ['a', null, 'b'], receiptItems: [{ name: 'chleb', price: null }, { name: 'ser', price: 9 }] }], 'expense');
  expect(e).toMatchObject({ amount: 0, date: '2026-11-05', tags: ['a', 'b'], receiptItems: [{ name: 'chleb', price: 0 }, { name: 'ser', price: 9 }] });
});

test('nieznany rodzaj z nowszej wersji zostaje, wpis bez id i śmieci odpadają', () => {
  expect(repairList([{ ...good.task, status: 'nowy' }], 'task')[0].status).toBe('nowy');
  expect(repairList([null, 5, { title: 'x' }, good.task] as never[], 'task')).toEqual([good.task]);
});

test('merge przy wczytaniu: reszta stanu bez zmian, zepsuty zapis nie wywraca', () => {
  const m = repairOnLoad({ tasks: 'task' });
  const cur = { tasks: [] as unknown[], f: 1 };
  expect(m({ tasks: [{ id: 't' }] }, cur).tasks[0]).toMatchObject({ id: 't', title: '', status: 'pending', tags: [] });
  expect(m({ tasks: 'zepsute' }, cur)).toEqual({ tasks: [], f: 1 });
  expect(m(undefined, cur)).toEqual(cur);
});
