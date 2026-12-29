import { findPlaces } from '../src/utils/placeSearch';

const ALL = [
  { name: 'Finanse', what: 'wydatki, saldo', kw: 'pieniądze' },
  { name: 'Pojazdy', what: 'tankowania, serwis', kw: 'auto samochód paliwo' },
  { name: 'Ustawić limit wydatków', kw: 'budżet budżety limity' },
  { name: 'Stałe opłaty', what: 'terminy', kw: 'rachunki' },
];
const names = (q: string) => findPlaces(ALL, q).map((x) => x.name);

test('szuka po słowach, których nie ma w nazwie', () => {
  expect(names('budzet')).toEqual(['Ustawić limit wydatków']);
  expect(names('budżetu')).toEqual(['Ustawić limit wydatków']);
  expect(names('samochod')).toEqual(['Pojazdy']);
});
test('nazwa przed opisem, bez środka słowa', () => {
  expect(names('wydatki')).toEqual(['Ustawić limit wydatków', 'Finanse']);
  expect(names('kowania')).toEqual([]);
});
test('jedna litera i puste nic nie dają', () => {
  expect(names('p')).toEqual([]);
  expect(names('pa')).toEqual([]); // „paliwo” dopiero po trzech
  expect(names('pal')).toEqual(['Pojazdy']);
  expect(names(' ')).toEqual([]);
});
test('działa po przetłumaczonej nazwie', () => {
  expect(findPlaces(ALL, 'bills', (s) => (s === 'Stałe opłaty' ? 'Bills' : s)).map((x) => x.name)).toEqual(['Stałe opłaty']);
});
