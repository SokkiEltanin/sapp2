jest.mock('expo-router', () => ({ router: {} }));
jest.mock('@/store/notesStore', () => ({ useNotesStore: {} }));
import { stackAfterPin } from '@/services/notesNav';

const r = (...names: string[]) => names.map((name, i) => ({ name, key: `${name}-${i}` }));
test('po przypięciu jedno wstecz prowadzi na kafelek', () => {
  expect(stackAfterPin(r('(tabs)', 'notes', 'note'))).toEqual([{ name: '(tabs)', key: '(tabs)-0' }, { name: 'note', key: 'note-2' }]);
  expect(stackAfterPin(r('(tabs)', 'note', 'notes', 'note'))?.map((x) => x.key)).toEqual(['(tabs)-0', 'note-3']);
  expect(stackAfterPin(r('(tabs)', 'note'))).toBeNull(); // nie ma czego sprzątać
  expect(stackAfterPin(r('(tabs)', 'search', 'note'))).toBeNull(); // z Szukaj wraca do wyników
  expect(stackAfterPin(r('(tabs)', 'settings', 'notes', 'note'))).toBeNull();
});
