import { diff, undo } from '@/utils/undoPatch';

const back = (b: any, a: any, cur: any = a) => { const p = diff(b, a); return undo(cur, JSON.parse(JSON.stringify(p)), 1000); };
const E = (id: string, x: object = {}) => ({ id, n: 1, updatedAt: '2026-01-01', ...x });

test('usunięty element wraca na miejsce z nowym czasem, reszta bez zmian', () => {
  const r = back([E('a'), E('b'), E('c')], [E('a'), E('c')], [E('a', { n: 5 }), E('c'), E('d')]);
  expect(r).toMatchObject({ hit: true, miss: false });
  expect((r.value as any[]).map((x) => x.id)).toEqual(['a', 'b', 'c', 'd']);
  expect((r.value as any[])[0].n).toBe(5);
  expect((r.value as any[])[1].updatedAt).toBe(new Date(1000).toISOString());
});

test('kilka usuniętych naraz i brak dubla, gdy element już wrócił', () => {
  expect((back([E('a'), E('b'), E('c'), E('d')], [E('c')]).value as any[]).map((x) => x.id)).toEqual(['a', 'b', 'c', 'd']);
  expect(back([E('a'), E('b')], [E('a')], [E('a'), E('b')])).toMatchObject({ hit: false, miss: false });
});

test('zmienione pola wracają, późniejsze poprawki zostają', () => {
  const b = [E('t', { status: 'pending', title: 'X' })], a = [E('t', { status: 'done', title: 'X', completedAt: 'dziś', updatedAt: '2' })];
  expect((back(b, a, [{ ...a[0], title: 'Nowy tytuł' }]).value as any[])[0]).toMatchObject({ status: 'pending', title: 'Nowy tytuł' });
  expect((back(b, a).value as any[])[0]).not.toHaveProperty('completedAt');
  const r = back(b, a, [{ ...a[0], status: 'deleted' }]); // status zmienił się później: zostaje, znika tylko data ukończenia
  expect(r).toMatchObject({ hit: true, miss: true });
  expect((r.value as any[])[0].status).toBe('deleted');
});

test('dodany element znika, chyba że ktoś go potem poprawił', () => {
  expect(back([E('a')], [E('a'), E('n')]).value).toEqual([E('a')]);
  expect(back([E('a')], [E('a'), E('n')], [E('a'), E('n', { n: 9 })])).toMatchObject({ hit: false, miss: true });
});

test('lista w środku elementu, tagi i sam znacznik czasu', () => {
  const v = (fuel: any[]) => [{ id: 'v', fuelLog: fuel, updatedAt: 5 }];
  expect(back(v([E('1'), E('2')]), v([E('2')]), v([E('2'), E('3')])).value).toMatchObject([{ id: 'v', fuelLog: [{ id: '1' }, { id: '2' }, { id: '3' }], updatedAt: 1000 }]);
  expect(back({ tags: ['a', 'b'] }, { tags: ['b'] }, { tags: ['b', 'c'] }).value).toEqual({ tags: ['a', 'b', 'c'] });
  expect(diff([E('a')], [E('a', { updatedAt: '9' })])).toBeNull();
});

test('zmiana kolejności to zmiana całej listy', () => {
  expect(back([E('a'), E('b')], [E('b'), E('a')]).value).toEqual([E('a'), E('b')]);
});
