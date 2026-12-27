import { mergeFields, fieldHashes } from '../src/utils/syncMerge';
// 2026-12-27 — dwie zmiany tego samego wpisu z dwóch urządzeń: pole po polu, klucz po kluczu.
import { deepHashes, mergeDeep, mergeItem, planInitialMerge, subBaseOf } from '@/utils/syncMerge';
import { lostParts } from '@/utils/backupSnapshot';
import { useCollectionStore } from '@/store/collectionStore';

const t = (n: number) => new Date(Date.UTC(2026, 11, 1, n)).toISOString();

test('zwykłe pola: każde z tej strony, która je zmieniła', () => {
  const base = { id: 'r1', name: 'Filtr', every: 1, unit: 'm', lastDate: '2026-11-01', history: ['2026-10-01'], updatedAt: t(1) };
  const phone = { ...base, lastDate: '2026-12-20', history: ['2026-11-01', '2026-10-01'], updatedAt: t(2) };
  const pc = { ...base, name: 'Filtr Brita', updatedAt: t(3) };
  const m = mergeItem(phone, pc, subBaseOf(base, ['*', 'history']), ['*', 'history']);
  expect(m).toMatchObject({ name: 'Filtr Brita', lastDate: '2026-12-20' });
  expect(m.history).toEqual(expect.arrayContaining(['2026-11-01', '2026-10-01']));
});

test('pola, które mają sens tylko razem (co ile + jednostka), idą z jednej strony', () => {
  const base = { id: 'r1', every: 1, unit: 'm', updatedAt: t(1) };
  const m = mergeItem({ ...base, every: 2, unit: 'w', updatedAt: t(2) }, { ...base, note: 'x', updatedAt: t(3) } as any, subBaseOf(base, ['*']), ['*']);
  expect(m).toMatchObject({ every: 2, unit: 'w', note: 'x' });
});

test('wyczyszczone pole nie wraca', () => {
  const base = { id: 'w', feel: 3, note: 'stara', updatedAt: t(1) };
  const m = mergeItem({ id: 'w', feel: 3, updatedAt: t(3) } as any, { ...base, feel: 4, updatedAt: t(2) }, subBaseOf(base, ['*']), ['*']);
  expect(m).toMatchObject({ feel: 4 });
  expect('note' in m).toBe(false);
});

test('pierwsze scalenie: ten sam dzień wpisany na obu urządzeniach zostaje w całości', () => {
  const plan = planInitialMerge([{ id: 'd', sleepQ: 2, updatedAt: t(2) } as any], [{ id: 'd', data: { feel: 4, updatedAt: t(3), _u: 1 } }], {}, false, ['*', 'symptoms']);
  expect(plan.items[0]).toMatchObject({ sleepQ: 2, feel: 4 });
  expect(plan.push).toHaveLength(1);
});

test('pamięć produktów: poprawka bez sieci zostaje, usunięty alias nie wraca', () => {
  const base = { aliases: { mlko: 'Mlko', ser: 'Ser', zly: 'Zły' }, price: { chleb: 5 } };
  const m = mergeDeep({ aliases: { mlko: 'Mleko', ser: 'Ser' }, price: { chleb: 5 } }, { aliases: { ...base.aliases, nowy: 'Nowy' }, price: { chleb: 6 } }, deepHashes(base));
  expect(m).toEqual({ aliases: { mlko: 'Mleko', ser: 'Ser', nowy: 'Nowy' }, price: { chleb: 6 } });
});

test('kopia: część, która nagle jest pusta, ma nazwę do pokazania', () => {
  expect(lostParts({ notes: 12, tasks: 3 }, { notes: 0 })).toEqual(['Notatki (z rysunkami)']);
  expect(lostParts({ notes: 12 }, { notes: 11 })).toEqual([]);
});

test('dzień z zerem kroków nie kasuje zapisanego', () => {
  const c = useCollectionStore.getState();
  c.absorbHealth({ '2026-12-01': { steps: 14000, sleepMinutes: 420 } } as any);
  c.absorbHealth({ '2026-12-01': { steps: 0, sleepMinutes: null } } as any);
  expect(useCollectionStore.getState().healthLog['2026-12-01']).toEqual([14000, 420]);
  c.absorbHealth({ '2026-12-01': { steps: 13000, sleepMinutes: 420 } } as any); // poprawka w dół działa
  expect(useCollectionStore.getState().healthLog['2026-12-01']).toEqual([13000, 420]);
});

test('ręczne rekordy z dwóch urządzeń zostają oba, usunięty nie wraca (2026-12-27)', () => {
  const rec = (value: number) => ({ value, date: '2026-12-01' });
  const st = useCollectionStore;
  st.setState({ manual: { steps: rec(43000) }, confirmed: {}, tm: 10, tk: { steps: 10 }, t: 10 });
  st.getState().merge({ manual: { sleep: rec(600) }, confirmed: {}, tm: 20, tk: { sleep: 20 }, t: 20 }); // sen wpisany później na komputerze
  expect(st.getState().manual).toEqual({ steps: rec(43000), sleep: rec(600) });
  st.getState().merge({ manual: { sleep: rec(600) }, confirmed: {}, tm: 30, tk: { sleep: 20, steps: 30 }, t: 30 }); // kroki skasowane na komputerze
  expect(st.getState().manual).toEqual({ sleep: rec(600) });
  st.getState().merge({ manual: { steps: rec(43000), sleep: rec(600) }, confirmed: {}, tm: 10, tk: { steps: 10 }, t: 10 }); // spóźniona stara wersja
  expect(st.getState().manual).toEqual({ sleep: rec(600) });
});

test('pierwsze spotkanie urządzeń: domyślne zero nie kasuje wpisanego salda', () => {
  expect(mergeFields({ balanceOffset: 0 }, { balanceOffset: 1200 }, {}, 'local')).toEqual({ balanceOffset: 1200 });
  expect(mergeFields({ balanceOffset: 1200 }, { balanceOffset: 0 }, {}, 'remote')).toEqual({ balanceOffset: 1200 });
  // ze wspólną wersją zero wpisane świadomie wygrywa jak każda zmiana
  const base = fieldHashes({ balanceOffset: 500 });
  expect(mergeFields({ balanceOffset: 0 }, { balanceOffset: 1200 }, base, 'local')).toEqual({ balanceOffset: 0 });
});
