import type { Note } from '@/types/notes';
import { drawingCrop, emptyLists, insertList, itemsIn, joinNote, listsOf, noteHas, noteRows, onlyList, removeList, shiftStrokes, splitNote } from '@/utils/noteBlocks';
import { buildNoteWidgetSnapshot } from '@/utils/widgetNote';
import { noteTitle } from '@/utils/notes';
import { mergeItem, subBaseOf } from '@/utils/syncMerge';

const N = (p: Partial<Note>): Note => ({ id: 'n', kind: 'text', title: '', text: '', items: [], strokes: [], pinned: false, createdAt: '', updatedAt: '', ...p });
const it = (id: string, l?: string, done = false) => ({ id, text: id, done, ...(l ? { l } : {}) });

test('stare notatki: lista, tekst i rysunek otwierają się bez zmian', () => {
  expect(splitNote(N({ text: 'a\nb' }))).toEqual({ parts: [{ id: '', text: 'a\nb', runs: [{ n: 3 }] }], lists: [] });
  const old = N({ kind: 'list', items: [it('mleko')] });
  expect(splitNote(old).lists).toEqual(['l0']);
  expect(itemsIn(old.items, ['l0'], 'l0')).toHaveLength(1);
  expect(onlyList(old)).toBe(true);
  expect(listsOf(N({ kind: 'drawing' }))).toEqual([]);
});

test('tekst, lista, tekst: podział i złożenie oddają to samo', () => {
  const n = N({ text: 'góra\ndół\n\nkoniec', runs: [{ n: 4, b: true }, { n: 12 }], lists: [{ id: 'a', at: 4 }, { id: 'b', at: 8 }] });
  const b = splitNote(n);
  expect(b.parts.map((p) => p.text)).toEqual(['góra', 'dół', '\nkoniec']);
  expect(b.parts[0].runs).toEqual([{ n: 4, b: true }]);
  expect(joinNote(b)).toEqual({ text: n.text, runs: [{ n: 4, b: true }, { n: 12 }], lists: n.lists });
});

test('same listy: tekst zostaje pusty, dwie listy nie mieszają pozycji', () => {
  const b = splitNote(N({ lists: [{ id: 'a', at: 0 }, { id: 'b', at: 0 }] }));
  expect(joinNote(b)).toEqual({ text: '', runs: undefined, lists: [{ id: 'a', at: 0 }, { id: 'b', at: 0 }] });
  const items = [it('1', 'a'), it('2', 'b'), it('3', 'zniknęła'), it('4')];
  expect(itemsIn(items, b.lists, 'a').map((x) => x.id)).toEqual(['1', '3', '4']);
  expect(itemsIn(items, b.lists, 'b').map((x) => x.id)).toEqual(['2']);
  expect(emptyLists(['a', 'c'], items.slice(0, 1))).toEqual(['c']);
});

test('lista wchodzi pod wiersz z kursorem, usunięta skleja tekst', () => {
  const b = splitNote(N({ text: 'jeden\ndwa\ntrzy' }));
  const mid = insertList(b, 0, 7, 'x');
  expect(mid.parts.map((p) => p.text)).toEqual(['jeden\ndwa', 'trzy']);
  expect(joinNote(removeList(mid, 'x')).text).toBe('jeden\ndwa\ntrzy');
  expect(insertList(splitNote(N({ text: 'a\n' })), 0, 2, 'x').parts.map((p) => p.text)).toEqual(['a', '']); // pusty wiersz znika
  expect(insertList(splitNote(N({})), 0, 0, 'x').parts.map((p) => p.text)).toEqual(['', '']);
  expect(insertList(splitNote(N({ text: 'a\n\nb' })), 0, 2, 'x').parts.map((p) => p.text)).toEqual(['a', 'b']);
});

test('zawartość, tytuł i wiersze w kolejności strony', () => {
  const n = N({ text: 'plan\nkoniec', lists: [{ id: 'a', at: 4 }], items: [it('blat', 'a', true), it('zlew', 'a')], strokes: [{ color: '#fff', width: 2, p: [0, 0] }] });
  expect(noteHas(n)).toEqual({ text: true, list: true, draw: true });
  expect(noteRows(n).map((r) => ('item' in r ? r.item.id : r.t))).toEqual(['plan', 'blat', 'zlew', 'koniec']);
  expect(noteTitle(N({ lists: [{ id: 'a', at: 0 }], items: [it('mleko', 'a')] }))).toBe('mleko');
  expect(noteTitle(N({ strokes: n.strokes }))).toBe('Rysunek');
  const w = buildNoteWidgetSnapshot(n);
  expect(w).toMatchObject({ kind: 'text', text: 'plan\n✓ blat\n☐ zlew\nkoniec' });
  expect(buildNoteWidgetSnapshot(N({ title: 'Z', lists: [{ id: 'a', at: 0 }], items: [it('mleko', 'a')] }))).toMatchObject({ kind: 'list', rows: [{ text: 'mleko', done: false }] });
});

test('rysunek pod tekstem zjeżdża z treścią, ten na tekście zostaje', () => {
  const s = (y: number) => ({ color: '#fff', width: 2, p: [0.1, y, 0.2, y + 0.1] });
  const out = shiftStrokes([s(0.1), s(0.5)], 0.4, 0.06);
  expect(out[0].p).toEqual([0.1, 0.1, 0.2, 0.2]);
  expect(out[1].p).toEqual([0.1, 0.56, 0.2, 0.66]);
  const same = [s(0.1)];
  expect(shiftStrokes(same, 0.4, 0.06)).toBe(same);
});

test('kadr karty pomija zabłąkane kropki', () => {
  const c = drawingCrop([{ color: '#fff', width: 2, p: [0.4, 0.4, 0.6, 0.6] }, { color: '#fff', width: 2, p: [0.95, 1.9] }])!;
  expect(c.y + c.h).toBeLessThan(0.7);
  expect(drawingCrop([{ color: '#fff', width: 2, p: [0.5, 0.5] }])).not.toBeNull();
  expect(drawingCrop([])).toBeNull();
});

test('dwa urządzenia: miejsce listy idzie razem z tekstem', () => {
  const base = N({ text: 'a\nb', lists: [{ id: 'x', at: 1 }], items: [it('1', 'x')], updatedAt: '2026-12-31T10:00:00Z' });
  const tel = { ...base, text: 'aaaa\nb', lists: [{ id: 'x', at: 4 }], updatedAt: '2026-12-31T10:01:00Z' };
  const pc = { ...base, title: 'T', items: [it('1', 'x'), it('2', 'x')], updatedAt: '2026-12-31T10:02:00Z' };
  expect(mergeItem(tel, pc, subBaseOf(base, ['*', 'items']), ['*', 'items'])).toMatchObject({ title: 'T', text: 'aaaa\nb', lists: [{ id: 'x', at: 4 }], items: [{ id: '1' }, { id: '2' }] });
});
